import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import {
  etapasSector,
  sectores,
  seguimientoPiezas,
  seguimientoPiezasHistorial,
} from '@/lib/db/schema';
import { limpiarTexto, parseIdPositivo, requerirGestion } from '@/lib/seguimiento/helpers';

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requerirGestion();
  if (auth.error || !auth.sesion) return auth.error!;

  const { id } = await params;
  const piezaId = parseIdPositivo(id);
  if (!piezaId) return NextResponse.json({ error: 'ID inválido.' }, { status: 400 });

  const [actual] = await db
    .select()
    .from(seguimientoPiezas)
    .where(eq(seguimientoPiezas.id, piezaId))
    .limit(1);
  if (!actual) return NextResponse.json({ error: 'Pieza no encontrada.' }, { status: 404 });

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 });
  }

  const updates: Partial<typeof seguimientoPiezas.$inferInsert> = {
    actualizadoEn: new Date(),
  };
  const cambios: string[] = [];

  if ('cliente_nombre' in body) {
    const v = limpiarTexto(body.cliente_nombre, 160);
    if (!v) return NextResponse.json({ error: 'Cliente inválido.' }, { status: 400 });
    updates.clienteNombre = v;
  }
  if ('numero_ot' in body) {
    const v = limpiarTexto(body.numero_ot, 60);
    if (!v) return NextResponse.json({ error: 'N° de OT inválido.' }, { status: 400 });
    updates.numeroOt = v;
  }
  if ('tipo_pieza' in body) {
    const v = limpiarTexto(body.tipo_pieza, 120);
    if (!v) return NextResponse.json({ error: 'Tipo de pieza inválido.' }, { status: 400 });
    updates.tipoPieza = v;
  }
  if ('fecha_registro' in body) {
    updates.fechaRegistro = limpiarTexto(body.fecha_registro, 20) ?? actual.fechaRegistro;
  }
  if ('fecha_entrega' in body) {
    updates.fechaEntrega = limpiarTexto(body.fecha_entrega, 20);
  }
  if ('medidas' in body) updates.medidas = limpiarTexto(body.medidas, 120);
  if ('color' in body) updates.color = limpiarTexto(body.color, 120);
  if ('notas' in body) updates.notas = limpiarTexto(body.notas, 2000);
  if ('cantidad' in body) {
    updates.cantidad = Math.max(1, Number(body.cantidad) || actual.cantidad);
  }
  if ('estado_completitud' in body) {
    const est = limpiarTexto(body.estado_completitud, 32);
    if (est) {
      updates.estadoCompletitud = est;
      if (est !== actual.estadoCompletitud) cambios.push(`Estado: ${est}`);
    }
  }
  if ('modulo_id' in body) {
    updates.moduloId = body.modulo_id ? parseIdPositivo(String(body.modulo_id)) : null;
  }
  if ('encargado_corte_id' in body) {
    updates.encargadoCorteId = body.encargado_corte_id
      ? parseIdPositivo(String(body.encargado_corte_id))
      : null;
  }
  if ('encargado_seguimiento_id' in body) {
    updates.encargadoSeguimientoId = body.encargado_seguimiento_id
      ? parseIdPositivo(String(body.encargado_seguimiento_id))
      : null;
    cambios.push('Encargado actualizado');
  }
  if ('orden_corte_enviada' in body) {
    const enviada = Boolean(body.orden_corte_enviada);
    updates.ordenCorteEnviada = enviada;
    if (enviada && !actual.ordenCorteEnviada) {
      updates.fechaOrdenCorte = new Date();
      cambios.push('Orden enviada a Encargado de Corte');
    } else if (!enviada) {
      updates.fechaOrdenCorte = null;
    }
  }

  let nuevoSectorId = actual.sectorActualId;
  if ('sector_actual_id' in body) {
    nuevoSectorId = body.sector_actual_id
      ? parseIdPositivo(String(body.sector_actual_id))
      : null;
    updates.sectorActualId = nuevoSectorId;
    if (nuevoSectorId !== actual.sectorActualId) {
      const [sec] = nuevoSectorId
        ? await db.select().from(sectores).where(eq(sectores.id, nuevoSectorId)).limit(1)
        : [];
      cambios.push(`Sector: ${sec?.nombreSector ?? 'Sin sector'}`);
    }
  }

  let nombreEtapaHist: string | null = null;
  if ('etapa_actual_id' in body) {
    const nuevaEtapaId = body.etapa_actual_id
      ? parseIdPositivo(String(body.etapa_actual_id))
      : null;
    updates.etapaActualId = nuevaEtapaId;
    if (nuevaEtapaId) {
      const [eta] = await db
        .select()
        .from(etapasSector)
        .where(eq(etapasSector.id, nuevaEtapaId))
        .limit(1);
      nombreEtapaHist = eta?.nombreEtapa ?? null;
      if (nuevaEtapaId !== actual.etapaActualId && nombreEtapaHist) {
        cambios.push(`Etapa: ${nombreEtapaHist}`);
      }
    }
  }

  const [editada] = await db
    .update(seguimientoPiezas)
    .set(updates)
    .where(eq(seguimientoPiezas.id, piezaId))
    .returning();

  if (cambios.length > 0) {
    await db.insert(seguimientoPiezasHistorial).values({
      piezaId,
      sectorAnteriorId: actual.sectorActualId,
      sectorNuevoId: nuevoSectorId,
      etapaNombre: nombreEtapaHist,
      detalleCambio: cambios.join(' · '),
      usuarioNombre: auth.sesion.nombre,
    });
  }

  return NextResponse.json({ ok: true, pieza: editada });
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requerirGestion();
  if (auth.error) return auth.error;

  const { id } = await params;
  const piezaId = parseIdPositivo(id);
  if (!piezaId) return NextResponse.json({ error: 'ID inválido.' }, { status: 400 });

  const [borrada] = await db
    .delete(seguimientoPiezas)
    .where(eq(seguimientoPiezas.id, piezaId))
    .returning({ id: seguimientoPiezas.id });

  if (!borrada) return NextResponse.json({ error: 'Pieza no encontrada.' }, { status: 404 });
  return NextResponse.json({ ok: true, id: borrada.id });
}