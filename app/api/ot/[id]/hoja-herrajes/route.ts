import { NextResponse } from 'next/server';
import { asc, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { ordenesTrabajo, otHerrajesLista } from '@/lib/db/schema';
import { obtenerSesionActual } from '@/lib/auth/session';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });

  const { id } = await params;
  const otId = Number(id);

  const [[ot], herrajes] = await Promise.all([
    db.select().from(ordenesTrabajo).where(eq(ordenesTrabajo.id, otId)).limit(1),
    db
      .select()
      .from(otHerrajesLista)
      .where(eq(otHerrajesLista.otId, otId))
      .orderBy(asc(otHerrajesLista.muebleNumero), asc(otHerrajesLista.id)),
  ]);

  if (!ot) return NextResponse.json({ error: 'OT no encontrada.' }, { status: 404 });

  return NextResponse.json({
    ot: { id: ot.id, numero_ot: ot.numeroOt, cliente: ot.cliente, modelo: ot.modelo },
    herrajes: herrajes.map((h) => ({
      id: h.id,
      ot_id: h.otId,
      mueble_numero: h.muebleNumero,
      herraje_nombre: h.herrajeNombre,
      codigo_sku: h.codigoSku ?? null,
      cantidad: h.cantidad,
      entregado_por_panol: h.entregadoPorPanol,
      observaciones: h.observaciones ?? null,
    })),
  });
}