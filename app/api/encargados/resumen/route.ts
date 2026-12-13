import { NextResponse } from 'next/server';
import { and, desc, eq, gte, inArray, isNull, lt, sql } from 'drizzle-orm';

import { GET as getTpm } from '@/app/api/tpm/route';
import { obtenerSesionActual } from '@/lib/auth/session';
import { db } from '@/lib/db';
import {
  noConformidades,
  objetivosProduccion,
  operarios,
  ordenesTrabajo,
  modulosProduccion,
  registrosTiempos,
  sectores,
  seguimientoPiezas,
} from '@/lib/db/schema';
import { obtenerOrdenesEnriquecidas } from '@/lib/flujo/servicio';
import { calcularMetaCorte } from '@/lib/metricas/meta-corte';
import type {
  EstadoOT,
  EstadoRetrasoOrden,
  EstadisticasEncargado,
  LineaOT,
  OrdenFlujoEncargado,
  PiezaEspecial,
  PiezaLustre,
  PiezasPorOT,
  ResumenEncargadoResponse,
  SubflujoOT,
  SubprocesoResumenPiezas,
  TpmAlertaEncargado,
} from '@/types/optiflow';

export const dynamic = 'force-dynamic';

interface TpmMaquinaApi {
  id: number;
  nombre_maquina: string;
  nombre_sector: string;
  pct_uso: number;
  estado: string;
  activo: boolean;
}

const OT_ACTIVA: EstadoOT[] = ['En Cola', 'En Producción', 'Detenido', 'Lista para Despacho'];

function inicioMesUtc(hoy: Date): Date {
  return new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth(), 1));
}

function inicioMesSiguienteUtc(hoy: Date): Date {
  return new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth() + 1, 1));
}

/** Diferencia en días calendario entre hoy (local) y una fecha YYYY-MM-DD. */
function diasHasta(fecha: string | null, hoy: Date): number | null {
  if (!fecha) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(fecha);
  if (!match) return null;

  const objetivo = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const base = Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  return Math.round((objetivo - base) / 86_400_000);
}

function estadoRetraso(dias: number | null): EstadoRetrasoOrden {
  if (dias === null) return 'sin_fecha';
  if (dias < 0) return 'vencida';
  if (dias === 0) return 'hoy';
  if (dias <= 3) return 'proxima';
  return 'en_plazo';
}

/**
 * Sólo se usa si `obtenerOrdenesEnriquecidas` no entrega subflujos (caso
 * defensivo). Se devuelven los cuatro en `no_aplica` para no inventar
 * requisitos que la OT no declaró.
 */
function subflujosFallback(): SubflujoOT[] {
  const base: Array<{ clave: SubflujoOT['clave']; nombre: string }> = [
    { clave: 'vidrio', nombre: 'Vidrio' },
    { clave: 'lustre', nombre: 'Lustre' },
    { clave: 'herreria', nombre: 'Herrería' },
    { clave: 'especiales', nombre: 'Especiales' },
  ];

  return base.map(({ clave, nombre }) => ({
    clave,
    nombre,
    nombre_corto: nombre,
    sector_id: null,
    aplica: false,
    estado: 'no_aplica',
    estado_label: 'No aplica',
    motivo_bloqueo: null,
  }));
}

export async function GET() {
  const sesion = await obtenerSesionActual();
  if (!sesion) {
    return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });
  }

  const hoy = new Date();
  const periodo = hoy.toISOString().slice(0, 7);
  const desde = inicioMesUtc(hoy);
  const hasta = inicioMesSiguienteUtc(hoy);

  const [
    [objetivo],
    otsCrudas,
    ordenes,
    etapasAbiertas,
    registrosMes,
    [qms],
    tpmResponse,
    sectoresRows,
    operariosRows,
    piezasRows,
    modulosRows,
  ] = await Promise.all([
      db
        .select()
        .from(objetivosProduccion)
        .where(eq(objetivosProduccion.periodo, periodo))
        .limit(1),
      db.select().from(ordenesTrabajo),
      obtenerOrdenesEnriquecidas(),
      db
        .select({
          reg: registrosTiempos,
          umbral: sectores.umbralAlertaMinutos,
        })
        .from(registrosTiempos)
        .innerJoin(sectores, eq(registrosTiempos.sectorId, sectores.id))
        .where(inArray(registrosTiempos.estadoEtapa, ['En Proceso', 'Pausado'])),
      db
        .select({ minutos: registrosTiempos.duracionMinutos })
        .from(registrosTiempos)
        .where(
          and(
            gte(registrosTiempos.fechaHoraInicio, desde),
            lt(registrosTiempos.fechaHoraInicio, hasta),
          ),
        ),
      db
        .select({ abiertas: sql<number>`count(*)::int` })
        .from(noConformidades)
        .where(inArray(noConformidades.estado, ['Pendiente', 'En Reproceso'])),
      getTpm(),
      db.select().from(sectores),
      db.select().from(operarios).where(eq(operarios.activo, true)),
      db
        .select()
        .from(seguimientoPiezas)
        .where(isNull(seguimientoPiezas.archivadoEn))
        .orderBy(desc(seguimientoPiezas.id)),
      db.select().from(modulosProduccion),
    ]);

  const ahoraMs = Date.now();
  let etapasExcedidas = 0;
  for (const { reg, umbral } of etapasAbiertas) {
    let segundosPausados = reg.segundosPausados ?? 0;
    if (reg.pausaInicio) {
      segundosPausados += (ahoraMs - reg.pausaInicio.getTime()) / 1000;
    }
    const minutosTranscurridos = Math.max(
      0,
      (ahoraMs - reg.fechaHoraInicio.getTime()) / 60_000 - segundosPausados / 60,
    );
    if (minutosTranscurridos > umbral) etapasExcedidas += 1;
  }

  const minutosMes = registrosMes.reduce((acc, r) => acc + (r.minutos ?? 0), 0);
  const horasHombreMes = Math.round((minutosMes / 60) * 100) / 100;

  const otsPorEstado: EstadisticasEncargado['ots_por_estado'] = {
    'En Cola': 0,
    'En Producción': 0,
    Detenido: 0,
    'Lista para Despacho': 0,
  };
  const estadoPorOt = new Map<number, EstadoOT>();
  for (const ot of otsCrudas) {
    estadoPorOt.set(ot.id, ot.estadoGeneral);
    const clave = ot.estadoGeneral as keyof typeof otsPorEstado;
    if (clave in otsPorEstado) otsPorEstado[clave] += 1;
  }

  let maquinasTpm: TpmMaquinaApi[] = [];
  if (tpmResponse.ok) {
    const data = (await tpmResponse.json()) as { maquinas?: TpmMaquinaApi[] };
    maquinasTpm = data.maquinas ?? [];
  }
  const maquinasAlerta: TpmAlertaEncargado[] = maquinasTpm
    .filter(
      (m) =>
        m.activo &&
        (m.estado === 'advertencia' || m.estado === 'critico'),
    )
    .map((m) => ({
      id: m.id,
      nombre_maquina: m.nombre_maquina,
      nombre_sector: m.nombre_sector,
      pct_uso: m.pct_uso,
      estado: m.estado as TpmAlertaEncargado['estado'],
    }))
    .sort((a, b) => b.pct_uso - a.pct_uso);

  const ordenesFlujo: OrdenFlujoEncargado[] = ordenes
    .filter((ot) => {
      const estado = estadoPorOt.get(ot.id) ?? ot.estado_general;
      return OT_ACTIVA.includes(estado);
    })
    .map((ot) => {
      const estadoGeneral = estadoPorOt.get(ot.id) ?? ot.estado_general;
      const progreso = ot.progreso ?? {
        sectores_requeridos: 0,
        sectores_finalizados: 0,
        porcentaje: 0,
        finalizados_ids: [],
      };
      const progresoTroncal = ot.progreso_troncal ?? {
        sectores_requeridos: progreso.sectores_requeridos,
        sectores_finalizados: progreso.sectores_finalizados,
        porcentaje: progreso.porcentaje,
      };
      const dias = diasHasta(ot.fecha_prometida, hoy);
      const bultosTotales = ot.bultos_totales ?? 0;
      const bultosCargados = ot.bultos_cargados ?? 0;

      const bloqueos = Object.values(ot.sectores_bloqueados ?? {});
      if (estadoGeneral === 'Detenido' && (ot.alertas_abiertas ?? 0) > 0) {
        bloqueos.unshift('OT detenida por no conformidad QMS abierta');
      }
      if (ot.herrajes_pendientes_panol ?? 0) {
        bloqueos.push(`Pañol: ${ot.herrajes_pendientes_panol} ítem/s sin entregar`);
      }

      return {
        id: ot.id,
        numero_ot: ot.numero_ot,
        cliente: ot.cliente,
        modelo: ot.modelo,
        linea_area: ot.linea_area,
        metros_lineales: ot.metros_lineales,
        estado_general: estadoGeneral,
        fecha_prometida: ot.fecha_prometida,
        progreso,
        progreso_troncal: progresoTroncal,
        sector_actual: ot.sector_actual ?? null,
        operario_activo: ot.etapa_activa?.operario_nombre ?? null,
        minutos_acumulados: ot.minutos_acumulados ?? 0,
        etapas_completadas: ot.total_etapas_completadas ?? 0,
        alertas_qms: ot.alertas_abiertas ?? 0,
        panol_pendientes: ot.herrajes_pendientes_panol ?? 0,
        bultos_totales: bultosTotales,
        bultos_cargados: bultosCargados,
        bultos_pendientes: Math.max(0, bultosTotales - bultosCargados),
        subflujos: ot.subflujos ?? subflujosFallback(),
        retraso: {
          estado: estadoRetraso(dias),
          vencida: dias !== null && dias < 0,
          dias_restantes: dias,
        },
        bloqueos,
      };
    })
    .sort((a, b) => {
      if (a.retraso.vencida !== b.retraso.vencida) return a.retraso.vencida ? -1 : 1;
      if (a.alertas_qms !== b.alertas_qms) return b.alertas_qms - a.alertas_qms;
      return a.numero_ot.localeCompare(b.numero_ot, 'es', { numeric: true });
    });

  const metaCorte = calcularMetaCorte(objetivo, otsCrudas, periodo, hoy);

  const estadisticas: EstadisticasEncargado = {
    etapas_abiertas: etapasAbiertas.length,
    etapas_excedidas: etapasExcedidas,
    ots_por_estado: otsPorEstado,
    horas_hombre_mes: horasHombreMes,
    qms_abiertas: Number(qms?.abiertas ?? 0),
    tpm: {
      advertencias: maquinasAlerta.filter((m) => m.estado === 'advertencia').length,
      criticas: maquinasAlerta.filter((m) => m.estado === 'critico').length,
      maquinas: maquinasAlerta,
    },
  };

  const sectorMap = new Map(sectoresRows.map((s) => [s.id, s]));
  const operarioMap = new Map(operariosRows.map((o) => [o.id, o]));
  const moduloMap = new Map(modulosRows.map((m) => [m.id, m.nombre]));
  const sectorEspeciales = sectoresRows
    .filter((s) => s.claveEspecial === 'especiales')
    .sort((a, b) => a.ordenFlujo - b.ordenFlujo || a.id - b.id)[0];
  const sectorLustre = sectoresRows
    .filter((s) => s.claveEspecial === 'lustre')
    .sort((a, b) => a.ordenFlujo - b.ordenFlujo || a.id - b.id)[0];

  const especiales: PiezaEspecial[] = piezasRows
    .filter((p) => p.subproceso === 'Especiales')
    .map((p) => {
      const sec = p.sectorActualId ? sectorMap.get(p.sectorActualId) : undefined;
      const resp = p.operarioResponsableId ? operarioMap.get(p.operarioResponsableId) : undefined;
      return {
        id: Number(p.id),
        ot_id: p.otId ?? null,
        numero_ot: p.numeroOt,
        ot_cliente: p.otCliente ?? null,
        cliente_nombre: p.clienteNombre,
        linea_area: (p.lineaArea as LineaOT | null) ?? null,
        tipo_pieza: p.tipoPieza,
        detalles: p.detalles ?? null,
        medidas: p.medidas ?? null,
        especificaciones: p.especificaciones ?? null,
        operario_responsable_id: p.operarioResponsableId ?? null,
        operario_responsable_nombre: resp?.nombre ?? null,
        fecha_registro: p.fechaRegistro,
        fecha_entrega: p.fechaEntrega ?? null,
        fecha_real: p.fechaReal ?? null,
        estado_especial: (p.estadoEspecial as PiezaEspecial['estado_especial']) ?? 'pendiente',
        etapas_especiales:
          (p.etapasEspeciales as PiezaEspecial['etapas_especiales']) ?? null,
        sector_actual_id: p.sectorActualId ?? null,
        nombre_sector: sec?.nombreSector ?? null,
        nombre_corto_sector: sec?.nombreCorto ?? null,
        subproceso: p.subproceso ?? null,
        estado_completitud: p.estadoCompletitud,
      };
    });

  const lustres: PiezaLustre[] = piezasRows
    .filter((p) => p.subproceso === 'Lustre')
    .map((p) => {
      const sec = p.sectorActualId ? sectorMap.get(p.sectorActualId) : undefined;
      const resp = p.operarioResponsableId ? operarioMap.get(p.operarioResponsableId) : undefined;
      return {
        id: Number(p.id),
        ot_id: p.otId ?? null,
        numero_ot: p.numeroOt,
        ot_cliente: p.otCliente ?? null,
        cliente_nombre: p.clienteNombre,
        linea_area: (p.lineaArea as LineaOT | null) ?? null,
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
        estado_lustre: (p.lustreEstado as PiezaLustre['estado_lustre']) ?? 'pendiente',
        fecha_inicio: p.lustreFechaInicio ?? null,
        fecha_fin: p.lustreFechaFin ?? null,
        etapas_lustre: (p.lustreEtapas as PiezaLustre['etapas_lustre']) ?? null,
        sector_actual_id: p.sectorActualId ?? null,
        nombre_sector: sec?.nombreSector ?? null,
        nombre_corto_sector: sec?.nombreCorto ?? null,
        subproceso: p.subproceso ?? null,
        estado_completitud: p.estadoCompletitud,
      };
    });

  const otPorNumero = new Map(otsCrudas.map((ot) => [ot.numeroOt, ot]));
  const agrupadas = new Map<
    string,
    {
      otId: number;
      numeroOt: string;
      cliente: string;
      lineaArea: LineaOT;
      total: number;
      listas: number;
      pendientes: number;
      especiales: number;
      especialesCompletadas: number;
      subprocesos: Map<string, SubprocesoResumenPiezas>;
      modulos: Map<string, { modulo: string; total: number; listas: number }>;
      piezas: PiezasPorOT['piezas'];
    }
  >();

  for (const p of piezasRows) {
    const ot = otPorNumero.get(p.numeroOt);
    const clave = p.numeroOt;
    const actual = agrupadas.get(clave) ?? {
      otId: ot?.id ?? p.otId ?? 0,
      numeroOt: p.numeroOt,
      cliente: ot?.cliente ?? p.clienteNombre,
      lineaArea: (ot?.lineaArea as LineaOT | undefined) ?? 'Placares',
      total: 0,
      listas: 0,
      pendientes: 0,
      especiales: 0,
      especialesCompletadas: 0,
      subprocesos: new Map<string, SubprocesoResumenPiezas>(),
      modulos: new Map<string, { modulo: string; total: number; listas: number }>(),
      piezas: [],
    };

    const subproceso = p.subproceso ?? 'Troncal';
    const sub = actual.subprocesos.get(subproceso) ?? {
      subproceso,
      total: 0,
      listas: 0,
      pendientes: 0,
    };
    sub.total += 1;
    if (p.estadoCompletitud === 'Listo') sub.listas += 1;
    else sub.pendientes += 1;
    actual.subprocesos.set(subproceso, sub);

    const moduloNombre = (p.moduloId ? moduloMap.get(p.moduloId) : null) ?? 'Sin módulo';
    const modulo = actual.modulos.get(moduloNombre) ?? {
      modulo: moduloNombre,
      total: 0,
      listas: 0,
    };
    modulo.total += 1;
    if (p.estadoCompletitud === 'Listo') modulo.listas += 1;
    actual.modulos.set(moduloNombre, modulo);

    actual.total += 1;
    if (p.estadoCompletitud === 'Listo') actual.listas += 1;
    else actual.pendientes += 1;

    if (p.subproceso === 'Especiales') {
      actual.especiales += 1;
      if (p.estadoCompletitud === 'Listo') actual.especialesCompletadas += 1;
    }

    const sec = p.sectorActualId ? sectorMap.get(p.sectorActualId) : undefined;
    actual.piezas.push({
      id: Number(p.id),
      tipo_pieza: p.tipoPieza,
      subproceso: p.subproceso ?? null,
      estado_completitud: p.estadoCompletitud,
      estado_especial: p.estadoEspecial ?? null,
      estado_lustre: p.lustreEstado ?? null,
      nombre_sector: sec?.nombreSector ?? null,
      modulo_nombre: p.moduloId ? (moduloMap.get(p.moduloId) ?? null) : null,
      fecha_entrega: p.fechaEntrega ?? null,
    });

    agrupadas.set(clave, actual);
  }

  const piezasPorOt: PiezasPorOT[] = Array.from(agrupadas.values())
    .map((g) => ({
      ot_id: g.otId,
      numero_ot: g.numeroOt,
      cliente: g.cliente,
      linea_area: g.lineaArea,
      total: g.total,
      listas: g.listas,
      pendientes: g.pendientes,
      especiales: g.especiales,
      especiales_completadas: g.especialesCompletadas,
      por_subproceso: Array.from(g.subprocesos.values()),
      por_modulo: Array.from(g.modulos.values()),
      piezas: g.piezas,
    }))
    .sort((a, b) => a.numero_ot.localeCompare(b.numero_ot, 'es', { numeric: true }));

  const delSectorEspeciales = sectorEspeciales
    ? operariosRows.filter((o) => o.sectorHabitualId === sectorEspeciales.id)
    : [];
  const operariosEspeciales: ResumenEncargadoResponse['operarios_especiales'] = (
    delSectorEspeciales.length > 0 ? delSectorEspeciales : operariosRows
  ).map((o) => ({
    id: o.id,
    nombre: o.nombre,
    activo: o.activo,
    fecha_creacion: o.fechaCreacion.toISOString(),
    sector_habitual_id: o.sectorHabitualId ?? null,
    es_encargado: o.esEncargado,
  }));

  const delSectorLustre = sectorLustre
    ? operariosRows.filter((o) => o.sectorHabitualId === sectorLustre.id)
    : [];
  const operariosLustre: ResumenEncargadoResponse['operarios_lustre'] = (
    delSectorLustre.length > 0 ? delSectorLustre : operariosRows
  ).map((o) => ({
    id: o.id,
    nombre: o.nombre,
    activo: o.activo,
    fecha_creacion: o.fechaCreacion.toISOString(),
    sector_habitual_id: o.sectorHabitualId ?? null,
    es_encargado: o.esEncargado,
  }));

  const respuesta: ResumenEncargadoResponse = {
    usuario: sesion,
    generado_en: hoy.toISOString(),
    meta_corte: metaCorte,
    ordenes_flujo: ordenesFlujo,
    estadisticas,
    especiales,
    lustres,
    piezas_por_ot: piezasPorOt,
    operarios_especiales: operariosEspeciales,
    operarios_lustre: operariosLustre,
  };

  return NextResponse.json(respuesta);
}
