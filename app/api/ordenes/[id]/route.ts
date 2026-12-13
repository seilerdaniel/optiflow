import { NextResponse } from 'next/server';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { noConformidades, ordenesTrabajo, otDespiecePiezas } from '@/lib/db/schema';
import { obtenerSesionActual } from '@/lib/auth/session';
import { tieneCapacidad } from '@/lib/auth/permisos';
import { obtenerOrdenesEnriquecidas } from '@/lib/flujo/servicio';
import { leerConfiguracionPlanta } from '@/lib/configuracion/planta';
import { registrarAuditoria } from '@/lib/configuracion/auditoria';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });

  const { id } = await params;
  const otId = Number(id);
  if (!Number.isSafeInteger(otId) || otId <= 0) {
    return NextResponse.json({ error: 'ID inválido.' }, { status: 400 });
  }

  try {
    const [orden] = await obtenerOrdenesEnriquecidas(otId);
    if (!orden) return NextResponse.json({ error: 'OT no encontrada.' }, { status: 404 });

    return NextResponse.json({ orden });
  } catch (error) {
    console.error('GET /api/ordenes/[id]', error);
    return NextResponse.json(
      { error: 'No se pudo obtener la orden de trabajo. Intentá nuevamente.' },
      { status: 500 },
    );
  }
}

/**
 * Transiciones explícitas de logística:
 * - `Lista para Despacho` → `Finalizado`: todos los bultos cargados y sin NC abiertas.
 * - `Finalizado` → `Entregado`: despacho cerrado y sin NC abiertas.
 */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });
  if (!tieneCapacidad(sesion.rol, 'gestionar_despacho')) {
    return NextResponse.json({ error: 'Sin permisos de gestión.' }, { status: 403 });
  }

  const { id } = await params;
  const otId = Number(id);
  if (!Number.isFinite(otId)) return NextResponse.json({ error: 'ID inválido.' }, { status: 400 });

  const body = (await request.json().catch(() => ({}))) as { estado?: string };
  const objetivo = body.estado;

  if (objetivo !== 'Finalizado' && objetivo !== 'Entregado') {
    return NextResponse.json(
      { error: "Estado inválido. Solo se permite 'Finalizado' o 'Entregado'." },
      { status: 400 },
    );
  }

  const [ot] = await db
    .select()
    .from(ordenesTrabajo)
    .where(eq(ordenesTrabajo.id, otId))
    .limit(1);
  if (!ot) return NextResponse.json({ error: 'OT no encontrada.' }, { status: 404 });

  if (ot.estadoGeneral === objetivo) {
    return NextResponse.json({ ok: true, orden: { id: ot.id, estado_general: objetivo } });
  }

  if (objetivo === 'Finalizado' && ot.estadoGeneral !== 'Lista para Despacho') {
    return NextResponse.json(
      { error: 'La OT todavía no está lista para despacho.' },
      { status: 409 },
    );
  }

  if (objetivo === 'Entregado' && ot.estadoGeneral !== 'Finalizado') {
    return NextResponse.json(
      { error: 'Solo se puede marcar como entregada una OT finalizada.' },
      { status: 409 },
    );
  }

  const [[bultosStats], ncAbiertas, configPlanta] = await Promise.all([
    db
      .select({
        totales: sql<number>`count(distinct ${otDespiecePiezas.numeroBulto})::int`,
        cargados: sql<number>`count(distinct case when ${otDespiecePiezas.cargadoEnFlete} then ${otDespiecePiezas.numeroBulto} end)::int`,
      })
      .from(otDespiecePiezas)
      .where(eq(otDespiecePiezas.otId, otId)),
    db
      .select({ id: noConformidades.id })
      .from(noConformidades)
      .where(
        and(
          eq(noConformidades.otId, otId),
          inArray(noConformidades.estado, ['Pendiente', 'En Reproceso']),
        ),
      ),
    leerConfiguracionPlanta(),
  ]);

  const bultosTotales = Number(bultosStats?.totales ?? 0);
  const bultosCargados = Number(bultosStats?.cargados ?? 0);
  const pendientes: string[] = [];

  const exigirControlesEntrega =
    objetivo === 'Finalizado' ||
    configPlanta.configuracion.exigir_bultos_y_nc_para_entregado;

  if (exigirControlesEntrega) {
    if (bultosTotales > 0 && bultosCargados < bultosTotales) {
      pendientes.push(`Despacho: ${bultosCargados} de ${bultosTotales} bulto/s cargados`);
    }
    if (ncAbiertas.length > 0) {
      pendientes.push(`${ncAbiertas.length} no conformidad/es abierta/s`);
    }
  }

  if (pendientes.length > 0) {
    return NextResponse.json({ error: 'La OT no puede cerrarse.', detalle: pendientes }, { status: 409 });
  }

  const ahora = new Date();
  await db
    .update(ordenesTrabajo)
    .set({ estadoGeneral: objetivo, fechaActualizacion: ahora })
    .where(eq(ordenesTrabajo.id, otId));

  await registrarAuditoria({
    usuarioId: sesion.id,
    entidad: 'orden_trabajo',
    entidadId: otId,
    accion: `estado:${objetivo}`,
    detalle: {
      estado_anterior: ot.estadoGeneral,
      estado_nuevo: objetivo,
      controles_entrega: exigirControlesEntrega,
    },
  });

  return NextResponse.json({
    ok: true,
    orden: { id: ot.id, estado_general: objetivo, fecha_actualizacion: ahora.toISOString() },
  });
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });
  if (!tieneCapacidad(sesion.rol, 'gestionar_ot')) {
    return NextResponse.json({ error: 'Sin permisos de gestión.' }, { status: 403 });
  }

  const { id } = await params;
  const otId = Number(id);
  if (!Number.isSafeInteger(otId) || otId <= 0) {
    return NextResponse.json({ error: 'ID inválido.' }, { status: 400 });
  }

  try {
    const [existente] = await db
      .select({ id: ordenesTrabajo.id })
      .from(ordenesTrabajo)
      .where(eq(ordenesTrabajo.id, otId))
      .limit(1);
    if (!existente) {
      return NextResponse.json({ error: 'OT no encontrada.' }, { status: 404 });
    }

    await db.delete(ordenesTrabajo).where(eq(ordenesTrabajo.id, otId));
    return NextResponse.json({ ok: true, id: otId });
  } catch (error) {
    console.error('DELETE /api/ordenes/[id]', error);
    return NextResponse.json(
      { error: 'No se pudo eliminar la orden de trabajo. Intentá nuevamente.' },
      { status: 500 },
    );
  }
}
