import { NextResponse } from 'next/server';
import { desc, eq } from 'drizzle-orm';

import { db } from '@/lib/db';
import { sectores, seguimientoPiezas, seguimientoPiezasHistorial } from '@/lib/db/schema';
import { parseIdPositivo, requerirSesion } from '@/lib/seguimiento/helpers';

export const dynamic = 'force-dynamic';

/**
 * Historial de trazabilidad de una pieza. Cualquier usuario autenticado puede
 * consultarlo; la escritura sigue restringida a `gestionar_seguimiento`.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requerirSesion();
  if (auth.error) return auth.error;

  const { id } = await params;
  const piezaId = parseIdPositivo(id);
  if (!piezaId) return NextResponse.json({ error: 'ID inválido.' }, { status: 400 });

  const [pieza] = await db
    .select({
      id: seguimientoPiezas.id,
      numeroOt: seguimientoPiezas.numeroOt,
      clienteNombre: seguimientoPiezas.clienteNombre,
      tipoPieza: seguimientoPiezas.tipoPieza,
      subproceso: seguimientoPiezas.subproceso,
      estadoCompletitud: seguimientoPiezas.estadoCompletitud,
      cantidad: seguimientoPiezas.cantidad,
      archivadoEn: seguimientoPiezas.archivadoEn,
    })
    .from(seguimientoPiezas)
    .where(eq(seguimientoPiezas.id, piezaId))
    .limit(1);

  if (!pieza) {
    return NextResponse.json({ error: 'Pieza no encontrada.' }, { status: 404 });
  }

  const [filas, listaSectores] = await Promise.all([
    db
      .select()
      .from(seguimientoPiezasHistorial)
      .where(eq(seguimientoPiezasHistorial.piezaId, piezaId))
      .orderBy(desc(seguimientoPiezasHistorial.creadoEn), desc(seguimientoPiezasHistorial.id)),
    db.select().from(sectores),
  ]);

  const secMap = new Map(listaSectores.map((s) => [s.id, s]));

  const historial = filas.map((fila) => ({
    id: Number(fila.id),
    tipo_evento: fila.tipoEvento,
    sector_anterior: fila.sectorAnteriorId
      ? (secMap.get(fila.sectorAnteriorId)?.nombreSector ?? null)
      : null,
    sector_nuevo: fila.sectorNuevoId
      ? (secMap.get(fila.sectorNuevoId)?.nombreSector ?? null)
      : null,
    etapa_nombre: fila.etapaNombre,
    detalle_cambio: fila.detalleCambio,
    usuario_nombre: fila.usuarioNombre,
    creado_en: fila.creadoEn.toISOString(),
  }));

  return NextResponse.json({
    pieza: {
      id: Number(pieza.id),
      numero_ot: pieza.numeroOt,
      cliente_nombre: pieza.clienteNombre,
      tipo_pieza: pieza.tipoPieza,
      subproceso: pieza.subproceso,
      estado_completitud: pieza.estadoCompletitud,
      cantidad: pieza.cantidad,
      archivada: pieza.archivadoEn !== null,
    },
    total: historial.length,
    historial,
  });
}
