import { NextResponse } from 'next/server';
import { and, asc, desc, eq, isNull } from 'drizzle-orm';
import { db } from '@/lib/db';
import {
  operarios,
  ordenesTrabajo,
  sectores,
  seguimientoPiezas,
  seguimientoPiezasHistorial,
} from '@/lib/db/schema';
import { limpiarTexto, parseIdPositivo, requerirGestion, requerirSesion } from '@/lib/seguimiento/helpers';
import { registrarAuditoria } from '@/lib/configuracion/auditoria';
import {
  etapasLustreConDefaults,
  normalizarAcabadoLustre,
  normalizarEstadoLustre,
  normalizarPoroLustre,
  normalizarProductoLustre,
} from '@/lib/seguimiento/lustre';
import type { LineaArea } from '@/types/optiflow';

const LINEAS_LUSTRE: readonly LineaArea[] = ['Placares', 'Cocinas'];

/** Estado de completitud general coherente con el estado del trabajo de Lustre. */
function estadoCompletitudDesdeLustre(estado: 'pendiente' | 'en proceso' | 'completado'): string {
  if (estado === 'completado') return 'Listo';
  if (estado === 'en proceso') return 'En Ruta';
  return 'Pendiente';
}

export async function GET(request: Request) {
  const auth = await requerirSesion();
  if (auth.error) return auth.error;

  const { searchParams } = new URL(request.url);
  const otParam = limpiarTexto(searchParams.get('ot'), 60);

  const condiciones = [
    isNull(seguimientoPiezas.archivadoEn),
    eq(seguimientoPiezas.subproceso, 'Lustre'),
  ];
  if (otParam) {
    condiciones.push(eq(seguimientoPiezas.numeroOt, otParam));
  }

  const [piezas, listaSectores, listaOperarios] = await Promise.all([
    db
      .select()
      .from(seguimientoPiezas)
      .where(and(...condiciones))
      .orderBy(desc(seguimientoPiezas.id)),
    db.select().from(sectores),
    db.select().from(operarios),
  ]);

  const sectorMap = new Map(listaSectores.map((s) => [s.id, s]));
  const operarioMap = new Map(listaOperarios.map((o) => [o.id, o]));

  const items = piezas.map((p) => {
    const sec = p.sectorActualId ? sectorMap.get(p.sectorActualId) : undefined;
    const resp = p.operarioResponsableId ? operarioMap.get(p.operarioResponsableId) : undefined;
    return {
      id: p.id,
      ot_id: p.otId ?? null,
      numero_ot: p.numeroOt,
      ot_cliente: p.otCliente ?? null,
      cliente_nombre: p.clienteNombre,
      linea_area: (p.lineaArea as LineaArea | null) ?? null,
      tipo_pieza: p.tipoPieza,
      detalles: p.detalles ?? null,
      medidas: p.medidas ?? null,
      especificaciones: p.especificaciones ?? null,
      operario_responsable_id: p.operarioResponsableId ?? null,
      operario_responsable_nombre: resp?.nombre ?? null,
      fecha_registro: p.fechaRegistro,
      fecha_entrega: p.fechaEntrega ?? null,
      termino: p.lustreTerminacion ?? null,
      acabado: p.lustreAcabado ?? null,
      poro: p.lustrePoro ?? null,
      producto: p.lustreProducto ?? null,
      estado_lustre: p.lustreEstado,
      fecha_inicio: p.lustreFechaInicio ?? null,
      fecha_fin: p.lustreFechaFin ?? null,
      etapas_lustre: p.lustreEtapas ?? null,
      sector_actual_id: p.sectorActualId ?? null,
      nombre_sector: sec?.nombreSector ?? null,
      nombre_corto_sector: sec?.nombreCorto ?? null,
      subproceso: p.subproceso ?? null,
      estado_completitud: p.estadoCompletitud,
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
      { error: 'Nombre de cliente, N° de OT y nombre del trabajo son obligatorios.' },
      { status: 400 },
    );
  }

  const estado = normalizarEstadoLustre(body.estado_lustre) ?? 'pendiente';

  let lineaArea: LineaArea | null = null;
  if (body.linea_area) {
    const linea = String(body.linea_area) as LineaArea;
    if (!LINEAS_LUSTRE.includes(linea)) {
      return NextResponse.json(
        { error: 'Línea inválida. Valores permitidos: Placares, Cocinas.' },
        { status: 400 },
      );
    }
    lineaArea = linea;
  }

  let otId: number | null = body.ot_id ? parseIdPositivo(String(body.ot_id)) : null;
  let otEncontrada: { id: number; lineaArea: string; cliente: string } | undefined;
  const [ot] = await db
    .select({
      id: ordenesTrabajo.id,
      lineaArea: ordenesTrabajo.lineaArea,
      cliente: ordenesTrabajo.cliente,
    })
    .from(ordenesTrabajo)
    .where(eq(ordenesTrabajo.numeroOt, numeroOt))
    .limit(1);
  if (ot) {
    otEncontrada = ot;
    if (!otId) otId = ot.id;
    if (!lineaArea && (ot.lineaArea === 'Placares' || ot.lineaArea === 'Cocinas')) {
      lineaArea = ot.lineaArea;
    }
  }

  let operarioResponsableId: number | null = body.operario_responsable_id
    ? parseIdPositivo(String(body.operario_responsable_id))
    : null;
  if (operarioResponsableId) {
    const [resp] = await db
      .select({ id: operarios.id })
      .from(operarios)
      .where(eq(operarios.id, operarioResponsableId))
      .limit(1);
    if (!resp) {
      return NextResponse.json({ error: 'Operario responsable inexistente.' }, { status: 400 });
    }
  }

  const [sectorLustre] = await db
    .select()
    .from(sectores)
    .where(eq(sectores.claveEspecial, 'lustre'))
    .orderBy(asc(sectores.ordenFlujo), asc(sectores.id))
    .limit(1);

  const sectorActualId = body.sector_actual_id
    ? parseIdPositivo(String(body.sector_actual_id))
    : (sectorLustre?.id ?? null);

  let encargadoSeguimientoId = body.encargado_seguimiento_id
    ? parseIdPositivo(String(body.encargado_seguimiento_id))
    : null;
  if (!encargadoSeguimientoId && sectorLustre) {
    const [encargado] = await db
      .select({ id: operarios.id })
      .from(operarios)
      .where(
        and(
          eq(operarios.sectorHabitualId, sectorLustre.id),
          eq(operarios.esEncargado, true),
          eq(operarios.activo, true),
        ),
      )
      .orderBy(asc(operarios.nombre))
      .limit(1);
    encargadoSeguimientoId = encargado?.id ?? null;
  }

  const fechaRegistro =
    limpiarTexto(body.fecha_registro, 20) ?? new Date().toISOString().slice(0, 10);
  const fechaEntrega = limpiarTexto(body.fecha_entrega, 20);
  const fechaInicio = limpiarTexto(body.fecha_inicio, 20);
  const fechaFin =
    limpiarTexto(body.fecha_fin, 20) ??
    (estado === 'completado' ? new Date().toISOString().slice(0, 10) : null);

  const acabado = body.acabado ? normalizarAcabadoLustre(body.acabado) : null;
  if (body.acabado && !acabado) {
    return NextResponse.json(
      { error: 'Acabado inválido. Valores permitidos: brillo, satinado, mate.' },
      { status: 400 },
    );
  }
  const poro = body.poro ? normalizarPoroLustre(body.poro) : null;
  if (body.poro && !poro) {
    return NextResponse.json(
      { error: 'Poro inválido. Valores permitidos: abierto, semiabierto, cerrado.' },
      { status: 400 },
    );
  }
  const producto = body.producto ? normalizarProductoLustre(body.producto) : null;
  if (body.producto && !producto) {
    return NextResponse.json(
      { error: 'Producto inválido. Valores permitidos: laca, poliuretano, otro.' },
      { status: 400 },
    );
  }

  const [creada] = await db
    .insert(seguimientoPiezas)
    .values({
      otId,
      numeroOt,
      clienteNombre,
      subproceso: 'Lustre',
      fechaRegistro,
      fechaEntrega,
      tipoPieza,
      medidas: limpiarTexto(body.medidas, 120),
      cantidad: Math.max(1, Number(body.cantidad ?? 1) || 1),
      estadoCompletitud: estadoCompletitudDesdeLustre(estado),
      lineaArea,
      otCliente: limpiarTexto(body.ot_cliente, 60) ?? otEncontrada?.cliente ?? null,
      detalles: limpiarTexto(body.detalles, 4000),
      especificaciones: limpiarTexto(body.especificaciones, 4000),
      operarioResponsableId,
      fechaReal: fechaFin,
      lustreTerminacion: limpiarTexto(body.termino ?? body.terminacion, 160),
      lustreAcabado: acabado,
      lustrePoro: poro,
      lustreProducto: producto,
      lustreEstado: estado,
      lustreFechaInicio: fechaInicio,
      lustreFechaFin: fechaFin,
      lustreEtapas: etapasLustreConDefaults(body.etapas_lustre),
      sectorActualId,
      encargadoSeguimientoId,
      creadoPorUsuarioId: auth.sesion.id,
    })
    .returning();

  await db.insert(seguimientoPiezasHistorial).values({
    piezaId: Number(creada.id),
    sectorAnteriorId: null,
    sectorNuevoId: sectorActualId,
    etapaNombre: null,
    tipoEvento: 'alta',
    detalleCambio: `Alta de trabajo Lustre (${creada.tipoPieza}) · OT ${numeroOt}`,
    usuarioNombre: auth.sesion.nombre,
  });

  await registrarAuditoria({
    usuarioId: auth.sesion.id,
    entidad: 'seguimiento_piezas',
    entidadId: Number(creada.id),
    accion: 'lustre:alta',
    detalle: {
      numero_ot: numeroOt,
      tipo_pieza: creada.tipoPieza,
      estado: estado,
    },
  });

  return NextResponse.json({ ok: true, pieza: creada }, { status: 201 });
}
