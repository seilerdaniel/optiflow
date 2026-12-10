import { NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { otDespiecePiezas } from '@/lib/db/schema';
import { obtenerSesionActual } from '@/lib/auth/session';
import { tieneCapacidad } from '@/lib/auth/permisos';

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string; numero_bulto: string }> },
) {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });
  if (!tieneCapacidad(sesion.rol, 'gestionar_despacho')) {
    return NextResponse.json({ error: 'Sin permisos de gestión.' }, { status: 403 });
  }

  const { id, numero_bulto } = await params;
  const otId = Number(id);
  const bulto = Number(numero_bulto);
  const body = await request.json().catch(() => ({}));
  const cargado = Boolean(body.cargado_en_flete ?? true);

  await db
    .update(otDespiecePiezas)
    .set({
      cargadoEnFlete: cargado,
      fechaCargado: cargado ? new Date() : null,
    })
    .where(and(eq(otDespiecePiezas.otId, otId), eq(otDespiecePiezas.numeroBulto, bulto)));

  return NextResponse.json({ ok: true, numero_bulto: bulto, cargado_en_flete: cargado });
}