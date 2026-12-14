import { and, asc, desc, eq, ilike, inArray, isNull, or } from 'drizzle-orm';

import { db } from '@/lib/db';
import {
  muroEspecialesEtapas,
  muroEspecialesItems,
  muroEspecialesReprocesos,
  muroEspecialesSeguridad,
  operarios,
  ordenesTrabajo,
} from '@/lib/db/schema';
import { registrarAuditoria } from '@/lib/configuracion/auditoria';
import {
  ETAPAS_MURO_POR_CLAVE,
  etapasMuroPorDefecto,
  hoyISO,
  normalizarEnchapadoMuro,
  normalizarEstadoMuro,
  normalizarEstadoReprocesoMuro,
  normalizarLineaMuro,
  normalizarTipoLustreMuro,
  type DatosItemMuro,
  type DatosReprocesoMuro,
  type DatosSeguridadMuro,
  type EtapaMuroEntrada,
} from '@/lib/muro-especiales/dominio';
import type {
  EnchapadoOrigenMuro,
  EstadoMuro,
  EstadoReprocesoMuro,
  ItemMuroEspecial,
  LineaMuro,
  LineaOT,
  MuroEspecialesResponse,
  MuroEspecialesResumen,
  OperarioMuroResumen,
  OrdenMuroResumen,
  ReprocesoMuro,
  SeguridadMuro,
  TipoLustreMuro,
  MotivoReprocesoMuro,
} from '@/types/optiflow';

export class ErrorMuro extends Error {
  readonly status: number;

  constructor(mensaje: string, status = 400) {
    super(mensaje);
    this.name = 'ErrorMuro';
    this.status = status;
  }
}

interface SesionMuro {
  id: number;
  nombre: string;
}

export interface FiltrosMuroEspeciales {
  linea: LineaMuro | null;
  estado: EstadoMuro | null;
  llevaLustre: boolean | null;
  tipoLustre: TipoLustreMuro | null;
  llevaLed: boolean | null;
  enchapadoOrigen: EnchapadoOrigenMuro | null;
  ot: string | null;
  q: string | null;
  incluirArchivados?: boolean;
}

function textoParam(valor: string | null, max = 120): string | null {
  if (!valor) return null;
  const limpio = valor.trim();
  return limpio ? limpio.slice(0, max) : null;
}

function booleanoParam(valor: string | null): boolean | null {
  if (valor === '1' || valor === 'true') return true;
  if (valor === '0' || valor === 'false') return false;
  return null;
}

export function leerFiltrosMuro(searchParams: URLSearchParams): FiltrosMuroEspeciales {
  return {
    linea: normalizarLineaMuro(searchParams.get('linea')),
    estado: normalizarEstadoMuro(searchParams.get('estado')),
    llevaLustre: booleanoParam(searchParams.get('llevaLustre') ?? searchParams.get('lleva_lustre')),
    tipoLustre: normalizarTipoLustreMuro(
      searchParams.get('tipoLustre') ?? searchParams.get('tipo_lustre'),
    ),
    llevaLed: booleanoParam(searchParams.get('llevaLed') ?? searchParams.get('lleva_led')),
    enchapadoOrigen: normalizarEnchapadoMuro(
      searchParams.get('enchapadoOrigen') ?? searchParams.get('enchapado_origen'),
    ),
    ot: textoParam(searchParams.get('ot'), 60),
    q: textoParam(searchParams.get('q'), 120),
    incluirArchivados: searchParams.get('archivados') === '1',
  };
}

type FilaItem = typeof muroEspecialesItems.$inferSelect;
type FilaEtapa = typeof muroEspecialesEtapas.$inferSelect;

function aItemMuro(
  fila: FilaItem,
  etapas: FilaEtapa[],
  operariosPorId: Map<number, string>,
): ItemMuroEspecial {
  const etapasOrdenadas = ETAPAS_MURO_POR_CLAVE.size
    ? Array.from(ETAPAS_MURO_POR_CLAVE.keys())
        .map((clave) => etapas.find((etapa) => etapa.etapa === clave))
        .filter((etapa): etapa is FilaEtapa => Boolean(etapa))
    : etapas;
  const aplicadas = etapasOrdenadas.filter((etapa) => etapa.aplicada);
  const completadas = etapasOrdenadas.filter((etapa) => etapa.completada);

  return {
    id: fila.id,
    ot_id: fila.otId ?? null,
    numero_ot: fila.numeroOt ?? null,
    ot_cliente: fila.otCliente ?? null,
    cliente_nombre: fila.clienteNombre,
    linea: (normalizarLineaMuro(fila.linea) ?? 'Placares') as LineaMuro,
    fecha_ingreso_especiales: fila.fechaIngresoEspeciales,
    fecha_limite_entrega: fila.fechaLimiteEntrega ?? null,
    fecha_real_entrega: fila.fechaRealEntrega ?? null,
    tipo_pieza: fila.tipoPieza,
    cantidad: fila.cantidad,
    detalles: fila.detalles ?? null,
    medidas: fila.medidas ?? null,
    especificaciones: fila.especificaciones ?? null,
    lleva_lustre: fila.llevaLustre,
    tipo_lustre: (normalizarTipoLustreMuro(fila.tipoLustre) ?? 'Ninguno') as TipoLustreMuro,
    lleva_led: fila.llevaLed,
    detalle_led: fila.detalleLed ?? null,
    enchapado_origen: (normalizarEnchapadoMuro(fila.enchapadoOrigen) ??
      'Fabrica') as EnchapadoOrigenMuro,
    enchapador_nombre: fila.enchapadorNombre ?? null,
    estado_muro: (normalizarEstadoMuro(fila.estadoMuro) ?? 'Pendiente') as EstadoMuro,
    encargado_id: fila.encargadoId ?? null,
    encargado_nombre: fila.encargadoId ? (operariosPorId.get(fila.encargadoId) ?? null) : null,
    operario_responsable_id: fila.operarioResponsableId ?? null,
    operario_responsable_nombre: fila.operarioResponsableId
      ? (operariosPorId.get(fila.operarioResponsableId) ?? null)
      : null,
    activo: fila.activo,
    etapas: etapasOrdenadas.map((etapa) => ({
      id: etapa.id,
      item_id: etapa.itemId,
      etapa: etapa.etapa as ItemMuroEspecial['etapas'][number]['etapa'],
      etapa_nombre: ETAPAS_MURO_POR_CLAVE.get(
        etapa.etapa as ItemMuroEspecial['etapas'][number]['etapa'],
      )?.nombre ?? etapa.etapa,
      aplicada: etapa.aplicada,
      completada: etapa.completada,
      fecha_inicio: etapa.fechaInicio ?? null,
      fecha_fin: etapa.fechaFin ?? null,
      fecha_real: etapa.fechaReal ?? null,
      operario_id: etapa.operarioId ?? null,
      operario_nombre: etapa.operarioId
        ? (operariosPorId.get(etapa.operarioId) ?? null)
        : null,
      observacion: etapa.observacion ?? null,
    })),
    etapas_aplicadas: aplicadas.length,
    etapas_completadas: completadas.length,
    creado_en: fila.creadoEn.toISOString(),
    actualizado_en: fila.actualizadoEn.toISOString(),
  };
}

async function mapaLegibleOperarios(ids: number[]): Promise<Map<number, string>> {
  const unicos = Array.from(new Set(ids.filter((id) => Number.isSafeInteger(id) && id > 0)));
  if (unicos.length === 0) return new Map();
  const filas = await db
    .select({ id: operarios.id, nombre: operarios.nombre })
    .from(operarios)
    .where(inArray(operarios.id, unicos));
  return new Map(filas.map((fila) => [fila.id, fila.nombre]));
}

async function cargarItems(condiciones: ReturnType<typeof eq>[]): Promise<ItemMuroEspecial[]> {
  const filas = await db
    .select()
    .from(muroEspecialesItems)
    .where(condiciones.length > 0 ? and(...condiciones) : undefined)
    .orderBy(desc(muroEspecialesItems.id));

  if (filas.length === 0) return [];

  const ids = filas.map((fila) => fila.id);
  const etapas = await db
    .select()
    .from(muroEspecialesEtapas)
    .where(inArray(muroEspecialesEtapas.itemId, ids));

  const etapasPorItem = new Map<number, FilaEtapa[]>();
  for (const etapa of etapas) {
    const lista = etapasPorItem.get(etapa.itemId) ?? [];
    lista.push(etapa);
    etapasPorItem.set(etapa.itemId, lista);
  }

  const operariosPorId = await mapaLegibleOperarios([
    ...filas.map((fila) => fila.encargadoId).filter((id): id is number => id !== null),
    ...filas.map((fila) => fila.operarioResponsableId).filter((id): id is number => id !== null),
    ...etapas.map((etapa) => etapa.operarioId).filter((id): id is number => id !== null),
  ]);

  return filas.map((fila) => aItemMuro(fila, etapasPorItem.get(fila.id) ?? [], operariosPorId));
}

export async function listarItemsMuro(
  filtros: FiltrosMuroEspeciales,
): Promise<ItemMuroEspecial[]> {
  const condiciones: ReturnType<typeof eq>[] = [];
  if (!filtros.incluirArchivados) {
    condiciones.push(isNull(muroEspecialesItems.archivadoEn) as ReturnType<typeof eq>);
  }
  if (filtros.linea) {
    condiciones.push(eq(muroEspecialesItems.linea, filtros.linea));
  }
  if (filtros.estado) {
    condiciones.push(eq(muroEspecialesItems.estadoMuro, filtros.estado));
  }
  if (filtros.llevaLustre !== null) {
    condiciones.push(eq(muroEspecialesItems.llevaLustre, filtros.llevaLustre));
  }
  if (filtros.tipoLustre) {
    condiciones.push(eq(muroEspecialesItems.tipoLustre, filtros.tipoLustre));
  }
  if (filtros.llevaLed !== null) {
    condiciones.push(eq(muroEspecialesItems.llevaLed, filtros.llevaLed));
  }
  if (filtros.enchapadoOrigen) {
    condiciones.push(eq(muroEspecialesItems.enchapadoOrigen, filtros.enchapadoOrigen));
  }
  if (filtros.ot) {
    condiciones.push(
      or(
        ilike(muroEspecialesItems.numeroOt, `%${filtros.ot}%`),
        ilike(muroEspecialesItems.otCliente, `%${filtros.ot}%`),
      ) as ReturnType<typeof eq>,
    );
  }
  if (filtros.q) {
    condiciones.push(
      or(
        ilike(muroEspecialesItems.clienteNombre, `%${filtros.q}%`),
        ilike(muroEspecialesItems.numeroOt, `%${filtros.q}%`),
        ilike(muroEspecialesItems.tipoPieza, `%${filtros.q}%`),
        ilike(muroEspecialesItems.detalles, `%${filtros.q}%`),
        ilike(muroEspecialesItems.medidas, `%${filtros.q}%`),
      ) as ReturnType<typeof eq>,
    );
  }

  return cargarItems(condiciones);
}

export async function obtenerItemMuro(id: number): Promise<ItemMuroEspecial | null> {
  const items = await cargarItems([eq(muroEspecialesItems.id, id) as ReturnType<typeof eq>]);
  return items[0] ?? null;
}

function calcularResumen(
  items: ItemMuroEspecial[],
  reprocesosAbiertos: number,
): MuroEspecialesResumen {
  const hoy = hoyISO();
  return {
    total: items.length,
    pendientes: items.filter((item) => item.estado_muro === 'Pendiente').length,
    en_proceso: items.filter((item) => item.estado_muro === 'En Proceso').length,
    completados: items.filter((item) => item.estado_muro === 'Completado').length,
    con_lustre: items.filter((item) => item.lleva_lustre).length,
    con_led: items.filter((item) => item.lleva_led).length,
    vencidos: items.filter(
      (item) =>
        item.estado_muro !== 'Completado' &&
        item.fecha_limite_entrega !== null &&
        item.fecha_limite_entrega < hoy,
    ).length,
    reprocesos_abiertos: reprocesosAbiertos,
  };
}

export async function listarReprocesos(filtros?: {
  estado?: EstadoReprocesoMuro | null;
  q?: string | null;
  ot?: string | null;
}): Promise<ReprocesoMuro[]> {
  const condiciones: ReturnType<typeof eq>[] = [];
  if (filtros?.estado) {
    condiciones.push(eq(muroEspecialesReprocesos.estadoResolucion, filtros.estado));
  }
  if (filtros?.ot) {
    condiciones.push(
      or(
        ilike(muroEspecialesReprocesos.numeroOt, `%${filtros.ot}%`),
        ilike(muroEspecialesReprocesos.clienteNombre, `%${filtros.ot}%`),
      ) as ReturnType<typeof eq>,
    );
  }
  if (filtros?.q) {
    condiciones.push(
      or(
        ilike(muroEspecialesReprocesos.piezaAfectada, `%${filtros.q}%`),
        ilike(muroEspecialesReprocesos.clienteNombre, `%${filtros.q}%`),
        ilike(muroEspecialesReprocesos.numeroOt, `%${filtros.q}%`),
        ilike(muroEspecialesReprocesos.detalleMotivo, `%${filtros.q}%`),
      ) as ReturnType<typeof eq>,
    );
  }

  const filas = await db
    .select()
    .from(muroEspecialesReprocesos)
    .where(condiciones.length > 0 ? and(...condiciones) : undefined)
    .orderBy(desc(muroEspecialesReprocesos.fechaRegistro), desc(muroEspecialesReprocesos.id))
    .limit(200);

  return filas.map((fila) => ({
    id: fila.id,
    item_id: fila.itemId ?? null,
    ot_id: fila.otId ?? null,
    numero_ot: fila.numeroOt ?? null,
    cliente_nombre: fila.clienteNombre ?? null,
    pieza_afectada: fila.piezaAfectada,
    cantidad_afectada: fila.cantidadAfectada,
    motivo: fila.motivo as MotivoReprocesoMuro,
    detalle_motivo: fila.detalleMotivo ?? null,
    estado_resolucion: (normalizarEstadoReprocesoMuro(fila.estadoResolucion) ??
      'Abierto') as EstadoReprocesoMuro,
    fecha_registro: fila.fechaRegistro,
    fecha_resolucion: fila.fechaResolucion ?? null,
    creado_en: fila.creadoEn.toISOString(),
    actualizado_en: fila.actualizadoEn.toISOString(),
  }));
}

export async function obtenerSeguridad(): Promise<SeguridadMuro | null> {
  const [fila] = await db
    .select()
    .from(muroEspecialesSeguridad)
    .orderBy(asc(muroEspecialesSeguridad.id))
    .limit(1);

  if (!fila) return null;

  return {
    id: fila.id,
    sector_nombre: fila.sectorNombre,
    dias_sin_accidentes: fila.diasSinAccidentes,
    fecha_inicio_racha: fila.fechaInicioRacha ?? null,
    ultimo_incidente_fecha: fila.ultimoIncidenteFecha ?? null,
    maquinas_riesgo: fila.maquinasRiesgo ?? null,
    notas_seguridad: fila.notasSeguridad ?? null,
    actualizado_por: fila.actualizadoPor ?? null,
    fecha_actualizacion: fila.fechaActualizacion.toISOString(),
  };
}

async function listarOperariosMuro(): Promise<OperarioMuroResumen[]> {
  const filas = await db
    .select({
      id: operarios.id,
      nombre: operarios.nombre,
      esEncargado: operarios.esEncargado,
    })
    .from(operarios)
    .where(eq(operarios.activo, true))
    .orderBy(asc(operarios.nombre));

  return filas.map((fila) => ({
    id: fila.id,
    nombre: fila.nombre,
    es_encargado: fila.esEncargado,
  }));
}

async function listarOrdenesMuro(): Promise<OrdenMuroResumen[]> {
  const filas = await db
    .select({
      id: ordenesTrabajo.id,
      numeroOt: ordenesTrabajo.numeroOt,
      cliente: ordenesTrabajo.cliente,
      lineaArea: ordenesTrabajo.lineaArea,
    })
    .from(ordenesTrabajo)
    .orderBy(desc(ordenesTrabajo.id))
    .limit(300);

  return filas.map((fila) => ({
    id: fila.id,
    numero_ot: fila.numeroOt,
    cliente: fila.cliente,
    linea_area: (fila.lineaArea === 'Cocinas' ? 'Cocinas' : 'Placares') as LineaOT,
  }));
}

export async function obtenerPanelMuro(
  filtros: FiltrosMuroEspeciales,
): Promise<MuroEspecialesResponse> {
  const [items, reprocesos, seguridad, operariosMuro, ordenes] = await Promise.all([
    listarItemsMuro(filtros),
    listarReprocesos({ ot: filtros.ot, q: filtros.q }),
    obtenerSeguridad(),
    listarOperariosMuro(),
    listarOrdenesMuro(),
  ]);

  const reprocesosAbiertos = reprocesos.filter(
    (reproceso) => reproceso.estado_resolucion !== 'Resuelto',
  ).length;

  return {
    total: items.length,
    items,
    reprocesos,
    seguridad,
    resumen: calcularResumen(items, reprocesosAbiertos),
    operarios: operariosMuro,
    ordenes,
    filtros: {
      linea: filtros.linea,
      estado: filtros.estado,
      lleva_lustre: filtros.llevaLustre,
      tipo_lustre: filtros.tipoLustre,
      lleva_led: filtros.llevaLed,
      enchapado_origen: filtros.enchapadoOrigen,
      ot: filtros.ot,
      q: filtros.q,
    },
    generado_en: new Date().toISOString(),
  };
}

async function verificarOperario(id: number | null): Promise<void> {
  if (!id) return;
  const [fila] = await db
    .select({ id: operarios.id })
    .from(operarios)
    .where(eq(operarios.id, id))
    .limit(1);
  if (!fila) throw new ErrorMuro('El operario indicado no existe.');
}

async function resolverOrden(datos: {
  otId?: number | null;
  numeroOt?: string | null;
}): Promise<{
  id: number;
  numeroOt: string;
  cliente: string;
  lineaArea: string;
} | null> {
  if (datos.otId) {
    const [fila] = await db
      .select({
        id: ordenesTrabajo.id,
        numeroOt: ordenesTrabajo.numeroOt,
        cliente: ordenesTrabajo.cliente,
        lineaArea: ordenesTrabajo.lineaArea,
      })
      .from(ordenesTrabajo)
      .where(eq(ordenesTrabajo.id, datos.otId))
      .limit(1);
    if (!fila) throw new ErrorMuro('La OT indicada no existe.');
    return fila;
  }
  if (datos.numeroOt) {
    const [fila] = await db
      .select({
        id: ordenesTrabajo.id,
        numeroOt: ordenesTrabajo.numeroOt,
        cliente: ordenesTrabajo.cliente,
        lineaArea: ordenesTrabajo.lineaArea,
      })
      .from(ordenesTrabajo)
      .where(eq(ordenesTrabajo.numeroOt, datos.numeroOt))
      .limit(1);
    return fila ?? null;
  }
  return null;
}

async function guardarEtapas(
  executor: Pick<typeof db, 'insert'>,
  itemId: number,
  etapas: EtapaMuroEntrada[],
): Promise<void> {
  for (const etapa of etapas) {
    await executor
      .insert(muroEspecialesEtapas)
      .values({
        itemId,
        etapa: etapa.etapa,
        aplicada: etapa.aplicada,
        completada: etapa.completada,
        fechaInicio: etapa.fechaInicio,
        fechaFin: etapa.fechaFin,
        fechaReal: etapa.fechaReal,
        operarioId: etapa.operarioId,
        observacion: etapa.observacion,
      })
      .onConflictDoUpdate({
        target: [muroEspecialesEtapas.itemId, muroEspecialesEtapas.etapa],
        set: {
          aplicada: etapa.aplicada,
          completada: etapa.completada,
          fechaInicio: etapa.fechaInicio,
          fechaFin: etapa.fechaFin,
          fechaReal: etapa.fechaReal,
          operarioId: etapa.operarioId,
          observacion: etapa.observacion,
          actualizadoEn: new Date(),
        },
      });
  }
}

export async function crearItemMuro(
  datos: DatosItemMuro,
  sesion: SesionMuro,
): Promise<ItemMuroEspecial> {
  const orden = await resolverOrden({ otId: datos.otId, numeroOt: datos.numeroOt });
  await verificarOperario(datos.encargadoId);
  await verificarOperario(datos.operarioResponsableId);

  const clienteNombre = datos.clienteNombre.trim() || orden?.cliente || '';
  if (!clienteNombre) {
    throw new ErrorMuro('El cliente es obligatorio cuando la OT no existe en OptiFlow.');
  }

  const [creado] = await db
    .insert(muroEspecialesItems)
    .values({
      otId: orden?.id ?? null,
      numeroOt: datos.numeroOt ?? orden?.numeroOt ?? null,
      otCliente: datos.otCliente ?? orden?.cliente ?? null,
      clienteNombre,
      linea: datos.linea ?? (orden?.lineaArea === 'Cocinas' ? 'Cocinas' : 'Placares'),
      fechaIngresoEspeciales: datos.fechaIngresoEspeciales,
      fechaLimiteEntrega: datos.fechaLimiteEntrega,
      fechaRealEntrega:
        datos.fechaRealEntrega ??
        (datos.estadoMuro === 'Completado' ? datos.fechaIngresoEspeciales : null),
      tipoPieza: datos.tipoPieza,
      cantidad: datos.cantidad,
      detalles: datos.detalles,
      medidas: datos.medidas,
      especificaciones: datos.especificaciones,
      llevaLustre: datos.llevaLustre,
      tipoLustre: datos.tipoLustre,
      llevaLed: datos.llevaLed,
      detalleLed: datos.detalleLed,
      enchapadoOrigen: datos.enchapadoOrigen,
      enchapadorNombre: datos.enchapadorNombre,
      estadoMuro: datos.estadoMuro,
      encargadoId: datos.encargadoId,
      operarioResponsableId: datos.operarioResponsableId,
      creadoPorUsuarioId: sesion.id,
    })
    .returning();

  await db.transaction(async (tx) => {
    await guardarEtapas(tx, creado.id, datos.etapas ?? etapasMuroPorDefecto());
  });

  await registrarAuditoria({
    usuarioId: sesion.id,
    entidad: 'muro_especiales_items',
    entidadId: creado.id,
    accion: 'muro:item:alta',
    detalle: {
      tipo_pieza: creado.tipoPieza,
      numero_ot: creado.numeroOt,
      linea: creado.linea,
    },
  });

  return (await obtenerItemMuro(creado.id)) as ItemMuroEspecial;
}

export async function actualizarItemMuro(
  id: number,
  datos: DatosItemMuro,
  campos: string[],
  sesion: SesionMuro,
): Promise<ItemMuroEspecial> {
  const [actual] = await db
    .select()
    .from(muroEspecialesItems)
    .where(eq(muroEspecialesItems.id, id))
    .limit(1);
  if (!actual) throw new ErrorMuro('Ítem del muro no encontrado.', 404);
  if (actual.archivadoEn) throw new ErrorMuro('El ítem está archivado y no se puede editar.', 409);

  const updates: Partial<typeof muroEspecialesItems.$inferInsert> = {
    actualizadoEn: new Date(),
  };
  const cambios: string[] = [];

  if (campos.includes('cliente_nombre')) {
    if (!datos.clienteNombre.trim()) throw new ErrorMuro('El cliente no puede quedar vacío.');
    if (datos.clienteNombre !== actual.clienteNombre) {
      updates.clienteNombre = datos.clienteNombre;
      cambios.push('Cliente');
    }
  }
  if (campos.includes('tipo_pieza')) {
    if (!datos.tipoPieza.trim()) throw new ErrorMuro('La pieza no puede quedar vacía.');
    updates.tipoPieza = datos.tipoPieza;
    cambios.push('Pieza');
  }
  if (campos.includes('numero_ot')) {
    updates.numeroOt = datos.numeroOt;
    const orden = await resolverOrden({ numeroOt: datos.numeroOt });
    if (orden) {
      updates.otId = orden.id;
      if (!campos.includes('ot_cliente')) updates.otCliente = orden.cliente;
    } else {
      updates.otId = null;
    }
    cambios.push('OT');
  }
  if (campos.includes('ot_id')) {
    const orden = await resolverOrden({ otId: datos.otId });
    updates.otId = orden?.id ?? null;
    cambios.push('OT vinculada');
  }
  if (campos.includes('ot_cliente')) updates.otCliente = datos.otCliente;
  if (campos.includes('linea')) updates.linea = datos.linea;
  if (campos.includes('fecha_ingreso_especiales')) {
    updates.fechaIngresoEspeciales = datos.fechaIngresoEspeciales;
  }
  if (campos.includes('fecha_limite_entrega')) {
    updates.fechaLimiteEntrega = datos.fechaLimiteEntrega;
    cambios.push('Fecha límite');
  }
  if (campos.includes('fecha_real_entrega')) {
    updates.fechaRealEntrega = datos.fechaRealEntrega;
    cambios.push('Fecha real');
  }
  if (campos.includes('cantidad')) updates.cantidad = datos.cantidad;
  if (campos.includes('detalles')) updates.detalles = datos.detalles;
  if (campos.includes('medidas')) updates.medidas = datos.medidas;
  if (campos.includes('especificaciones')) updates.especificaciones = datos.especificaciones;
  if (campos.includes('lleva_lustre')) updates.llevaLustre = datos.llevaLustre;
  if (campos.includes('tipo_lustre')) updates.tipoLustre = datos.tipoLustre;
  if (campos.includes('lleva_lustre') || campos.includes('tipo_lustre')) {
    if (!datos.llevaLustre) updates.tipoLustre = 'Ninguno';
    cambios.push('Lustre');
  }
  if (campos.includes('lleva_led')) updates.llevaLed = datos.llevaLed;
  if (campos.includes('detalle_led')) updates.detalleLed = datos.detalleLed;
  if (campos.includes('lleva_led')) {
    if (!datos.llevaLed) updates.detalleLed = null;
    cambios.push('LED');
  }
  if (campos.includes('enchapado_origen')) updates.enchapadoOrigen = datos.enchapadoOrigen;
  if (campos.includes('enchapador_nombre')) updates.enchapadorNombre = datos.enchapadorNombre;
  if (campos.includes('encargado_id')) {
    await verificarOperario(datos.encargadoId);
    updates.encargadoId = datos.encargadoId;
    cambios.push('Encargado');
  }
  if (campos.includes('operario_responsable_id')) {
    await verificarOperario(datos.operarioResponsableId);
    updates.operarioResponsableId = datos.operarioResponsableId;
    cambios.push('Responsable');
  }
  if (campos.includes('estado_muro')) {
    updates.estadoMuro = datos.estadoMuro;
    if (datos.estadoMuro === 'Completado' && !actual.fechaRealEntrega) {
      updates.fechaRealEntrega = hoyISO();
    }
    cambios.push(`Estado: ${actual.estadoMuro} → ${datos.estadoMuro}`);
  }

  await db.transaction(async (tx) => {
    await tx
      .update(muroEspecialesItems)
      .set(updates)
      .where(eq(muroEspecialesItems.id, id));
    if (campos.includes('etapas') && datos.etapas) {
      await guardarEtapas(tx, id, datos.etapas);
    }
  });

  if (cambios.length > 0 || campos.includes('etapas')) {
    await registrarAuditoria({
      usuarioId: sesion.id,
      entidad: 'muro_especiales_items',
      entidadId: id,
      accion: 'muro:item:editar',
      detalle: {
        cambios: cambios.join(' · ') || 'Etapas de máquinas actualizadas',
      },
    });
  }

  return (await obtenerItemMuro(id)) as ItemMuroEspecial;
}

export async function archivarItemMuro(id: number, sesion: SesionMuro): Promise<void> {
  const [actual] = await db
    .select()
    .from(muroEspecialesItems)
    .where(eq(muroEspecialesItems.id, id))
    .limit(1);
  if (!actual) throw new ErrorMuro('Ítem del muro no encontrado.', 404);
  if (actual.archivadoEn) return;

  await db
    .update(muroEspecialesItems)
    .set({
      activo: false,
      archivadoEn: new Date(),
      archivadoPorUsuarioId: sesion.id,
      actualizadoEn: new Date(),
    })
    .where(eq(muroEspecialesItems.id, id));

  await registrarAuditoria({
    usuarioId: sesion.id,
    entidad: 'muro_especiales_items',
    entidadId: id,
    accion: 'muro:item:archivar',
    detalle: { tipo_pieza: actual.tipoPieza, numero_ot: actual.numeroOt },
  });
}

export async function crearReproceso(
  datos: DatosReprocesoMuro,
  sesion: SesionMuro,
): Promise<ReprocesoMuro> {
  let item: ItemMuroEspecial | null = null;
  if (datos.itemId) {
    item = await obtenerItemMuro(datos.itemId);
    if (!item) throw new ErrorMuro('El ítem del muro indicado no existe.', 404);
  }

  const orden = await resolverOrden({
    otId: datos.otId ?? item?.ot_id ?? null,
    numeroOt: datos.numeroOt ?? item?.numero_ot ?? null,
  });

  const piezaAfectada = datos.piezaAfectada.trim() || item?.tipo_pieza || '';
  if (!piezaAfectada) throw new ErrorMuro('La pieza afectada es obligatoria.');

  const [creado] = await db
    .insert(muroEspecialesReprocesos)
    .values({
      itemId: item?.id ?? null,
      otId: orden?.id ?? null,
      numeroOt: datos.numeroOt ?? item?.numero_ot ?? orden?.numeroOt ?? null,
      clienteNombre: datos.clienteNombre ?? item?.cliente_nombre ?? orden?.cliente ?? null,
      piezaAfectada,
      cantidadAfectada: datos.cantidadAfectada,
      motivo: datos.motivo,
      detalleMotivo: datos.detalleMotivo,
      estadoResolucion: datos.estadoResolucion,
      fechaRegistro: datos.fechaRegistro,
      fechaResolucion: datos.fechaResolucion,
      creadoPorUsuarioId: sesion.id,
    })
    .returning();

  await registrarAuditoria({
    usuarioId: sesion.id,
    entidad: 'muro_especiales_reprocesos',
    entidadId: creado.id,
    accion: 'muro:reproceso:alta',
    detalle: { motivo: creado.motivo, pieza: creado.piezaAfectada },
  });

  const filas = await listarReprocesos();
  return filas.find((fila) => fila.id === creado.id) as ReprocesoMuro;
}

export async function actualizarReproceso(
  id: number,
  datos: DatosReprocesoMuro,
  campos: string[],
  sesion: SesionMuro,
): Promise<ReprocesoMuro> {
  const [actual] = await db
    .select()
    .from(muroEspecialesReprocesos)
    .where(eq(muroEspecialesReprocesos.id, id))
    .limit(1);
  if (!actual) throw new ErrorMuro('Reproceso no encontrado.', 404);

  const updates: Partial<typeof muroEspecialesReprocesos.$inferInsert> = {
    actualizadoEn: new Date(),
  };

  if (campos.includes('pieza_afectada')) {
    if (!datos.piezaAfectada.trim()) throw new ErrorMuro('La pieza afectada no puede quedar vacía.');
    updates.piezaAfectada = datos.piezaAfectada;
  }
  if (campos.includes('cantidad_afectada')) updates.cantidadAfectada = datos.cantidadAfectada;
  if (campos.includes('motivo')) updates.motivo = datos.motivo;
  if (campos.includes('detalle_motivo')) updates.detalleMotivo = datos.detalleMotivo;
  if (campos.includes('numero_ot')) updates.numeroOt = datos.numeroOt;
  if (campos.includes('cliente_nombre')) updates.clienteNombre = datos.clienteNombre;
  if (campos.includes('fecha_registro')) updates.fechaRegistro = datos.fechaRegistro;
  if (campos.includes('item_id')) updates.itemId = datos.itemId;
  if (campos.includes('ot_id')) updates.otId = datos.otId;
  if (campos.includes('fecha_resolucion')) updates.fechaResolucion = datos.fechaResolucion;
  if (campos.includes('estado_resolucion')) {
    updates.estadoResolucion = datos.estadoResolucion;
    if (datos.estadoResolucion === 'Resuelto') {
      updates.fechaResolucion = datos.fechaResolucion ?? hoyISO();
    } else {
      updates.fechaResolucion = null;
    }
  }

  await db
    .update(muroEspecialesReprocesos)
    .set(updates)
    .where(eq(muroEspecialesReprocesos.id, id));

  await registrarAuditoria({
    usuarioId: sesion.id,
    entidad: 'muro_especiales_reprocesos',
    entidadId: id,
    accion: 'muro:reproceso:actualizar',
    detalle: { campos: campos.join(', ') },
  });

  const filas = await listarReprocesos();
  return filas.find((fila) => fila.id === id) as ReprocesoMuro;
}

export async function actualizarSeguridad(
  datos: DatosSeguridadMuro,
  sesion: SesionMuro,
): Promise<SeguridadMuro> {
  const [actual] = await db
    .select()
    .from(muroEspecialesSeguridad)
    .where(eq(muroEspecialesSeguridad.sectorNombre, 'Especiales'))
    .limit(1);

  const valores: Partial<typeof muroEspecialesSeguridad.$inferInsert> = {
    sectorNombre: 'Especiales',
    actualizadoPor: sesion.nombre,
    fechaActualizacion: new Date(),
  };

  if (datos.diasSinAccidentes !== undefined) valores.diasSinAccidentes = datos.diasSinAccidentes;
  if (datos.fechaInicioRacha !== undefined) valores.fechaInicioRacha = datos.fechaInicioRacha;
  if (datos.ultimoIncidenteFecha !== undefined) {
    valores.ultimoIncidenteFecha = datos.ultimoIncidenteFecha;
  }
  if (datos.maquinasRiesgo !== undefined) valores.maquinasRiesgo = datos.maquinasRiesgo;
  if (datos.notasSeguridad !== undefined) valores.notasSeguridad = datos.notasSeguridad;

  if (!actual) {
    await db.insert(muroEspecialesSeguridad).values({
      sectorNombre: 'Especiales',
      diasSinAccidentes: datos.diasSinAccidentes ?? 0,
      fechaInicioRacha: datos.fechaInicioRacha ?? null,
      ultimoIncidenteFecha: datos.ultimoIncidenteFecha ?? null,
      maquinasRiesgo: datos.maquinasRiesgo ?? null,
      notasSeguridad: datos.notasSeguridad ?? null,
      actualizadoPor: sesion.nombre,
    });
  } else {
    await db
      .update(muroEspecialesSeguridad)
      .set(valores)
      .where(eq(muroEspecialesSeguridad.id, actual.id));
  }

  await registrarAuditoria({
    usuarioId: sesion.id,
    entidad: 'muro_especiales_seguridad',
    entidadId: actual?.id ?? null,
    accion: 'muro:seguridad:actualizar',
    detalle: {
      dias_sin_accidentes: datos.diasSinAccidentes,
      ultimo_incidente: datos.ultimoIncidenteFecha,
    },
  });

  const seguridad = await obtenerSeguridad();
  if (!seguridad) throw new ErrorMuro('No se pudo guardar la Cruz de Seguridad.', 500);
  return seguridad;
}

/** Exportado para tests de integración ligeros y para el seed. */
export const MURO_SEGURIDAD_SECTOR = 'Especiales';

export function contarEtapas(etapas: ItemMuroEspecial['etapas']): {
  aplicadas: number;
  completadas: number;
} {
  return {
    aplicadas: etapas.filter((etapa) => etapa.aplicada).length,
    completadas: etapas.filter((etapa) => etapa.completada).length,
  };
}
