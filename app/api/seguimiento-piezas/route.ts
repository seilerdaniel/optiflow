import { NextResponse } from 'next/server';
import { and, desc, eq, ilike, isNull, or } from 'drizzle-orm';
import { db } from '@/lib/db';
import {
  etapasSector,
  modulosProduccion,
  operarios,
  ordenesTrabajo,
  sectores,
  seguimientoPiezas,
  seguimientoPiezasHistorial,
} from '@/lib/db/schema';
import { limpiarTexto, parseIdPositivo, requerirGestion, requerirSesion } from '@/lib/seguimiento/helpers';
import {
  esEstadoCompletitudValido,
  esSubprocesoValido,
  normalizarSubproceso,
} from '@/lib/seguimiento/estados';

export async function GET(request: Request) {
  const auth = await requerirSesion();
  if (auth.error) return auth.error;

  const { searchParams } = new URL(request.url);
  const otParam = limpiarTexto(searchParams.get('ot'), 60);
  const buscar = limpiarTexto(searchParams.get('q'), 120);
  const sectorId = searchParams.get('sectorId') ? parseIdPositivo(searchParams.get('sectorId')!) : null;
  const encargadoId = searchParams.get('encargadoId')
    ? parseIdPositivo(searchParams.get('encargadoId')!)
    : null;
  const corteParam = searchParams.get('ordenCorte');
  const subprocesoParam = searchParams.get('subproceso');
  const incluirArchivadas = searchParams.get('archivadas') === '1';

  const condiciones = [];
  if (!incluirArchivadas) condiciones.push(isNull(seguimientoPiezas.archivadoEn));
  if (otParam) condiciones.push(ilike(seguimientoPiezas.numeroOt, `%${otParam}%`));
  if (sectorId) condiciones.push(eq(seguimientoPiezas.sectorActualId, sectorId));
  if (encargadoId) condiciones.push(eq(seguimientoPiezas.encargadoSeguimientoId, encargadoId));
  if (corteParam === 'true') condiciones.push(eq(seguimientoPiezas.ordenCorteEnviada, true));
  if (corteParam === 'false') condiciones.push(eq(seguimientoPiezas.ordenCorteEnviada, false));
  if (subprocesoParam && esSubprocesoValido(subprocesoParam)) {
    condiciones.push(eq(seguimientoPiezas.subproceso, subprocesoParam));
  }
  if (buscar) {
    condiciones.push(
      or(
        ilike(seguimientoPiezas.clienteNombre, `%${buscar}%`),
        ilike(seguimientoPiezas.numeroOt, `%${buscar}%`),
        ilike(seguimientoPiezas.tipoPieza, `%${buscar}%`),
        ilike(seguimientoPiezas.color, `%${buscar}%`),
      ),
    );
  }

  const [piezas, listaSectores, listaEtapas, listaOperarios, listaModulos] = await Promise.all([
    condiciones.length > 0
      ? db
          .select()
          .from(seguimientoPiezas)
          .where(and(...condiciones))
          .orderBy(desc(seguimientoPiezas.id))
      : db.select().from(seguimientoPiezas).orderBy(desc(seguimientoPiezas.id)),
    db.select().from(sectores),
    db.select().from(etapasSector),
    db.select().from(operarios),
    db.select().from(modulosProduccion),
  ]);

  const secMap = new Map(listaSectores.map((s) => [s.id, s]));
  const etaMap = new Map(listaEtapas.map((e) => [e.id, e]));
  const opeMap = new Map(listaOperarios.map((o) => [o.id, o]));
  const modMap = new Map(listaModulos.map((m) => [m.id, m]));

  const items = piezas.map((p) => {
    const sec = p.sectorActualId ? secMap.get(p.sectorActualId) : undefined;
    const eta = p.etapaActualId ? etaMap.get(p.etapaActualId) : undefined;
    const enc = p.encargadoSeguimientoId ? opeMap.get(p.encargadoSeguimientoId) : undefined;
    const corteEnc = p.encargadoCorteId ? opeMap.get(p.encargadoCorteId) : undefined;
    const resp = p.operarioResponsableId ? opeMap.get(p.operarioResponsableId) : undefined;
    const mod = p.moduloId ? modMap.get(p.moduloId) : undefined;

    return {
      ...p,
      nombre_sector: sec?.nombreSector ?? null,
      nombre_corto_sector: sec?.nombreCorto ?? null,
      nombre_etapa: eta?.nombreEtapa ?? null,
      color_etapa: eta?.colorBadge ?? null,
      encargado_nombre: enc?.nombre ?? null,
      encargado_corte_nombre: corteEnc?.nombre ?? null,
      operario_responsable_nombre: resp?.nombre ?? null,
      modulo_nombre: mod?.nombre ?? null,
    };
  });

  return NextResponse.json({ total: items.length, piezas: items });
}

export async function POST(request: Request) {
  const auth = await requerirGestion();
  if (auth.error || !auth.sesion) return auth.error!;

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 });
  }

  const clienteNombre = limpiarTexto(body.cliente_nombre, 160);
  const numeroOt = limpiarTexto(body.numero_ot, 60);
  const tipoPieza = limpiarTexto(body.tipo_pieza, 120);

  if (!clienteNombre || !numeroOt || !tipoPieza) {
    return NextResponse.json(
      { error: 'Nombre de cliente, N° de OT y tipo de pieza son obligatorios.' },
      { status: 400 },
    );
  }

  const cantidad = Math.max(1, Number(body.cantidad ?? 1) || 1);
  const fechaRegistro =
    limpiarTexto(body.fecha_registro, 20) ?? new Date().toISOString().slice(0, 10);
  const fechaEntrega = limpiarTexto(body.fecha_entrega, 20);
  const ordenCorteEnviada = Boolean(body.orden_corte_enviada);

  const estadoCompletitud = limpiarTexto(body.estado_completitud, 32) ?? 'Pendiente';
  if (!esEstadoCompletitudValido(estadoCompletitud)) {
    return NextResponse.json(
      {
        error: 'Estado de completitud inválido. Valores permitidos: Pendiente, En Ruta, Listo, Reproceso.',
      },
      { status: 400 },
    );
  }

  let subproceso = null as ReturnType<typeof normalizarSubproceso>;
  if (body.subproceso !== undefined && body.subproceso !== null && body.subproceso !== '') {
    subproceso = normalizarSubproceso(body.subproceso);
    if (!subproceso) {
      return NextResponse.json(
        {
          error:
            'Subproceso inválido. Valores permitidos: Troncal, Vidrio, Lustre, Herrería, Especiales, Mecanizado.',
        },
        { status: 400 },
      );
    }
  }

  let otId: number | null = body.ot_id ? parseIdPositivo(String(body.ot_id)) : null;
  if (!otId) {
    const [otEncontrada] = await db
      .select({ id: ordenesTrabajo.id })
      .from(ordenesTrabajo)
      .where(eq(ordenesTrabajo.numeroOt, numeroOt))
      .limit(1);
    if (otEncontrada) otId = otEncontrada.id;
  }

  const sectorActualId = body.sector_actual_id
    ? parseIdPositivo(String(body.sector_actual_id))
    : null;
  const etapaActualId = body.etapa_actual_id
    ? parseIdPositivo(String(body.etapa_actual_id))
    : null;
  const encargadoSeguimientoId = body.encargado_seguimiento_id
    ? parseIdPositivo(String(body.encargado_seguimiento_id))
    : null;
  const encargadoCorteId = body.encargado_corte_id
    ? parseIdPositivo(String(body.encargado_corte_id))
    : null;
  const moduloId = body.modulo_id ? parseIdPositivo(String(body.modulo_id)) : null;

  const [creada] = await db
    .insert(seguimientoPiezas)
    .values({
      otId,
      numeroOt,
      clienteNombre,
      moduloId,
      subproceso,
      fechaRegistro,
      fechaEntrega,
      tipoPieza,
      medidas: limpiarTexto(body.medidas, 120),
      color: limpiarTexto(body.color, 120),
      cantidad,
      notas: limpiarTexto(body.notas, 2000),
      ordenCorteEnviada,
      fechaOrdenCorte: ordenCorteEnviada ? new Date() : null,
      encargadoCorteId,
      sectorActualId,
      etapaActualId,
      encargadoSeguimientoId,
      estadoCompletitud,
      creadoPorUsuarioId: auth.sesion.id,
    })
    .returning();

  await db.insert(seguimientoPiezasHistorial).values({
    piezaId: Number(creada.id),
    sectorAnteriorId: null,
    sectorNuevoId: sectorActualId,
    etapaNombre: null,
    tipoEvento: 'alta',
    detalleCambio: `Alta de pieza (${cantidad}x ${tipoPieza})${subproceso ? ` · Subproceso ${subproceso}` : ''}${ordenCorteEnviada ? ' · Orden de corte enviada' : ''}`,
    usuarioNombre: auth.sesion.nombre,
  });

  return NextResponse.json({ ok: true, pieza: creada }, { status: 201 });
}