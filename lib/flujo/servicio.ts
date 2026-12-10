import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import {
  noConformidades,
  ordenesTrabajo,
  otDespiecePiezas,
  otHerrajesLista,
  otMateriales,
  registrosTiempos,
  sectores,
} from '@/lib/db/schema';
import {
  evaluarHojaDeRuta,
  type OrdenFlujoContexto,
  type SectorFlujo,
} from '@/core/flujo/reglas';
import type {
  LineaArea,
  LineaOT,
  OrdenTrabajo,
  RegistroTiempo,
  Sector,
} from '@/types/optiflow';

export function mapearSectorFlujo(row: typeof sectores.$inferSelect): SectorFlujo {
  return {
    id: row.id,
    nombreSector: row.nombreSector,
    nombreCorto: row.nombreCorto,
    lineaArea: row.lineaArea as LineaArea,
    ordenFlujo: row.ordenFlujo,
    esCompartido: row.esCompartido,
    claveEspecial: (row.claveEspecial as SectorFlujo['claveEspecial']) ?? null,
    umbralAlertaMinutos: row.umbralAlertaMinutos,
    activo: row.activo,
  };
}

export function mapearSectorAPI(
  row: typeof sectores.$inferSelect,
  abiertasPorSector?: Map<number, string[]>,
): Sector {
  const ots = abiertasPorSector?.get(row.id) ?? [];
  return {
    id: row.id,
    nombre_sector: row.nombreSector,
    nombre_corto: row.nombreCorto,
    es_compartido: row.esCompartido,
    clave_especial: (row.claveEspecial as Sector['clave_especial']) ?? null,
    linea_area: row.lineaArea as LineaArea,
    orden_flujo: row.ordenFlujo,
    operarios_sugeridos: row.operariosSugeridos ?? null,
    activo: row.activo,
    etapas_abiertas: ots.length,
    ordenes_activas: ots,
  };
}

export function mapearRegistroAPI(
  r: typeof registrosTiempos.$inferSelect,
  extra?: {
    numero_ot?: string;
    cliente?: string;
    modelo?: string;
    nombre_sector?: string;
    nombre_corto?: string;
  },
): RegistroTiempo {
  const duracion = r.duracionMinutos ?? null;
  return {
    id: r.id,
    ot_id: r.otId,
    sector_id: r.sectorId,
    operario_nombre: r.operarioNombre,
    fecha_hora_inicio: r.fechaHoraInicio.toISOString(),
    fecha_hora_fin: r.fechaHoraFin ? r.fechaHoraFin.toISOString() : null,
    duracion_minutos: duracion,
    horas_hombre: duracion === null ? null : Math.round((duracion / 60) * 10000) / 10000,
    estado_etapa: r.estadoEtapa,
    motivo_pausa: (r.motivoPausa as RegistroTiempo['motivo_pausa']) ?? null,
    observacion: r.observacion ?? null,
    pausa_inicio: r.pausaInicio ? r.pausaInicio.toISOString() : null,
    segundos_pausados: r.segundosPausados ?? 0,
    ...extra,
  };
}

/** Construye la lista enriquecida de OTs evaluando su hoja de ruta real. */
export async function obtenerOrdenesEnriquecidas(filtroOtId?: number): Promise<OrdenTrabajo[]> {
  const [listaOts, listaSectores, todosRegistros, listaMateriales, alertasAbiertas, herrajesPend, bultosStats] =
    await Promise.all([
      filtroOtId
        ? db.select().from(ordenesTrabajo).where(eq(ordenesTrabajo.id, filtroOtId))
        : db.select().from(ordenesTrabajo).orderBy(asc(ordenesTrabajo.prioridad), desc(ordenesTrabajo.id)),
      db.select().from(sectores).orderBy(asc(sectores.ordenFlujo), asc(sectores.id)),
      filtroOtId
        ? db
            .select()
            .from(registrosTiempos)
            .where(eq(registrosTiempos.otId, filtroOtId))
            .orderBy(desc(registrosTiempos.fechaHoraInicio))
        : db.select().from(registrosTiempos).orderBy(desc(registrosTiempos.fechaHoraInicio)),
      db.select().from(otMateriales),
      db
        .select()
        .from(noConformidades)
        .where(inArray(noConformidades.estado, ['Pendiente', 'En Reproceso'])),
      db
        .select({
          otId: otHerrajesLista.otId,
          pendientes: sql<number>`count(*)::int`,
        })
        .from(otHerrajesLista)
        .where(eq(otHerrajesLista.entregadoPorPanol, false))
        .groupBy(otHerrajesLista.otId),
      db
        .select({
          otId: otDespiecePiezas.otId,
          totales: sql<number>`count(distinct ${otDespiecePiezas.numeroBulto})::int`,
          cargados: sql<number>`count(distinct case when ${otDespiecePiezas.cargadoEnFlete} then ${otDespiecePiezas.numeroBulto} end)::int`,
        })
        .from(otDespiecePiezas)
        .groupBy(otDespiecePiezas.otId),
    ]);

  const sectoresMap = new Map(listaSectores.map((s) => [s.id, s]));
  const sectoresFlujo = listaSectores.map(mapearSectorFlujo);
  const herrajesMap = new Map(herrajesPend.map((h) => [h.otId, Number(h.pendientes)]));
  const bultosMap = new Map(
    bultosStats.map((b) => [b.otId, { totales: Number(b.totales), cargados: Number(b.cargados) }]),
  );

  return listaOts.map((ot) => {
    const regsOt = todosRegistros.filter((r) => r.otId === ot.id);
    const finalizadosIds = new Set(
      regsOt.filter((r) => r.estadoEtapa === 'Finalizado').map((r) => r.sectorId),
    );
const abiertosMap = new Map<number, 'En Proceso' | 'Pausado'>();    let registroActivo: typeof registrosTiempos.$inferSelect | null = null;

    for (const r of regsOt) {
      if (r.estadoEtapa === 'En Proceso' || r.estadoEtapa === 'Pausado') {
        abiertosMap.set(r.sectorId, r.estadoEtapa);
        if (!registroActivo) registroActivo = r;
      }
    }

    const linea = (ot.lineaArea === 'Cocinas' ? 'Cocinas' : 'Placares') as LineaOT;
    const bultos = bultosMap.get(ot.id) ?? { totales: 0, cargados: 0 };

    const contexto: OrdenFlujoContexto = {
      id: ot.id,
      lineaArea: linea,
      estadoGeneral: ot.estadoGeneral,
      requiereVidrio: ot.requiereVidrio,
      requiereLustre: ot.requiereLustre,
      requiereHerreria: ot.requiereHerreria,
      requiereEspeciales: ot.requiereEspeciales,
      herrajesPendientesPanol: herrajesMap.get(ot.id) ?? 0,
      bultosTotales: bultos.totales,
      bultosCargados: bultos.cargados,
    };

    const hoja = evaluarHojaDeRuta(contexto, sectoresFlujo, finalizadosIds, abiertosMap);
    const requeridos = hoja.map((h) => h.sector.id);
    const completados = hoja.filter((h) => h.estado === 'Finalizado').map((h) => h.sector.id);
    const bloqueados: Record<string, string> = {};
    for (const item of hoja) {
      if (item.estado === 'Bloqueado' && item.motivosBloqueo.length > 0) {
        bloqueados[String(item.sector.id)] = item.motivosBloqueo.join(' · ');
      }
    }

    const minutosAcumulados = Math.round(
      regsOt.reduce((acc, r) => acc + (r.duracionMinutos ?? 0), 0) * 100,
    ) / 100;

    const matsOt = listaMateriales
      .filter((m) => m.otId === ot.id)
      .map((m) => {
        const req = Number(m.cantidadPlacas);
        const cons = Number(m.cantidadConsumida);
        return {
          id: m.id,
          ot_id: m.otId,
          material_nombre: m.materialNombre,
          cantidad_placas: req,
          cantidad_consumida: cons,
          placas_restantes: Math.max(0, Math.round((req - cons) * 100) / 100),
          observaciones: m.observaciones ?? null,
          fecha_actualizacion: m.fechaActualizacion.toISOString(),
        };
      });

    const reqTotal = matsOt.reduce((a, m) => a + m.cantidad_placas, 0);
    const consTotal = matsOt.reduce((a, m) => a + m.cantidad_consumida, 0);
    const secActivo = registroActivo ? sectoresMap.get(registroActivo.sectorId) : undefined;

    const porcentaje =
      requeridos.length > 0 ? Math.round((completados.length / requeridos.length) * 100) : 0;

    const estadoCompat =
      ot.estadoGeneral === 'Lista para Despacho' || ot.estadoGeneral === 'Entregado'
        ? 'Finalizado'
        : (ot.estadoGeneral as OrdenTrabajo['estado_general']);

    return {
      id: ot.id,
      numero_ot: ot.numeroOt,
      cliente: ot.cliente,
      modelo: ot.modelo,
      linea_area: linea,
      metros_lineales: Number(ot.metrosLineales),
      fecha_prometida: ot.fechaPrometida ?? null,
      requiere_vidrio: ot.requiereVidrio,
      requiere_lustre: ot.requiereLustre,
      requiere_herreria: ot.requiereHerreria,
      requiere_especiales: ot.requiereEspeciales,
      estado_general: estadoCompat,
      fecha_creacion: ot.fechaCreacion.toISOString(),
      fecha_actualizacion: ot.fechaActualizacion.toISOString(),
      sectores_requeridos: requeridos,
      progreso: {
        sectores_requeridos: requeridos.length,
        sectores_finalizados: completados.length,
        porcentaje,
        finalizados_ids: completados,
      },
      minutos_acumulados: minutosAcumulados,
      etapa_activa: registroActivo
        ? mapearRegistroAPI(registroActivo, {
            numero_ot: ot.numeroOt,
            cliente: ot.cliente,
            modelo: ot.modelo,
            nombre_sector: secActivo?.nombreSector,
            nombre_corto: secActivo?.nombreCorto,
          })
        : null,
      sectores_bloqueados: bloqueados,
      sector_actual: registroActivo
        ? {
            id: registroActivo.id,
            sector_id: registroActivo.sectorId,
            nombre_sector: secActivo?.nombreSector ?? null,
            nombre_corto: secActivo?.nombreCorto ?? null,
            estado_etapa: registroActivo.estadoEtapa,
            fecha_hora_inicio: registroActivo.fechaHoraInicio.toISOString(),
          }
        : null,
      etapas_completadas: completados,
      total_etapas_completadas: completados.length,
      materiales: matsOt,
      resumen_materiales: {
        lineas: matsOt.length,
        placas_requeridas: reqTotal,
        placas_consumidas: consTotal,
        placas_restantes: Math.max(0, reqTotal - consTotal),
        porcentaje_consumo: reqTotal > 0 ? Math.round((consTotal / reqTotal) * 100) : 0,
      },
      alertas_abiertas: alertasAbiertas.filter((a) => a.otId === ot.id).length,
      ...(filtroOtId
        ? {
            registros: regsOt.map((r) => {
              const s = sectoresMap.get(r.sectorId);
              return mapearRegistroAPI(r, {
                numero_ot: ot.numeroOt,
                cliente: ot.cliente,
                modelo: ot.modelo,
                nombre_sector: s?.nombreSector,
                nombre_corto: s?.nombreCorto,
              });
            }),
          }
        : {}),
    };
  });
}