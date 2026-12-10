import { NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { otHerrajesLista } from '@/lib/db/schema';
import { obtenerSesionActual } from '@/lib/auth/session';
import { tieneCapacidad } from '@/lib/auth/permisos';

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string; hid: string }> },
) {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });
  if (!tieneCapacidad(sesion.rol, 'gestionar_panol')) {
    return NextResponse.json({ error: 'Sin permisos de gestión.' }, { status: 403 });
  }

  const { id, hid } = await params;
  const body = await request.json().catch(() => ({}));
  const entregado = Boolean(body.entregado_por_panol ?? true);

  await db
    .update(otHerrajesLista)
    .set({
      entregadoPorPanol: entregado,
      entregadoPorNombre: entregado ? sesion.nombre : null,
      fechaEntregaPanol: entregado ? new Date() : null,
    })
    .where(and(eq(otHerrajesLista.otId, Number(id)), eq(otHerrajesLista.id, Number(hid))));

  return NextResponse.json({ ok: true, entregado_por_panol: entregado });
}