import {
  pgTable,
  pgEnum,
  bigserial as pgBigserial,
  bigint,
  integer,
  smallint,
  text,
  varchar,
  numeric,
  doublePrecision,
  boolean,
  timestamp,
  index,
  date,
  jsonb,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { sql, relations } from 'drizzle-orm';

/* ------------------------------------------------------------------ */
/* Enums de dominio                                                   */
/* ------------------------------------------------------------------ */

export const rolUsuarioEnum = pgEnum('rol_usuario', [
  'admin',
  'oficina_tecnica',
  'encargado',
  'calidad',
  'operario',
]);

export const lineaAreaEnum = pgEnum('linea_area', [
  'Placares',
  'Cocinas',
  'Compartido',
  'General',
]);

export const estadoOtEnum = pgEnum('estado_ot', [
  'En Cola',
  'En Producción',
  'Detenido',
  'Lista para Despacho',
  'Entregado',
  'Finalizado',
]);

export const estadoEtapaEnum = pgEnum('estado_etapa', [
  'En Proceso',
  'Pausado',
  'Finalizado',
]);

export const estadoQmsEnum = pgEnum('estado_qms', [
  'Pendiente',
  'En Reproceso',
  'Resuelto',
  'Descartado',
]);

/* ------------------------------------------------------------------ */
/* 1. Seguridad, Usuarios, Sesiones y Auditoría                        */
/* ------------------------------------------------------------------ */

export const usuarios = pgTable('usuarios', {
  id: bigint('id', { mode: 'number' }).primaryKey().generatedByDefaultAsIdentity(),
  usuario: varchar('usuario', { length: 60 }).notNull().unique(),
  nombre: varchar('nombre', { length: 120 }).notNull(),
  nombreNorm: varchar('nombre_norm', { length: 120 }).notNull().unique(),
  email: varchar('email', { length: 160 }),
  telefonoWhatsapp: varchar('telefono_whatsapp', { length: 30 }),
  passwordHash: text('password_hash').notNull(),
  passwordSalt: text('password_salt').notNull(),
  rol: rolUsuarioEnum('rol').notNull().default('operario'),
  activo: boolean('activo').notNull().default(true),
  intentosFallidos: integer('intentos_fallidos').notNull().default(0),
  bloqueadoHasta: timestamp('bloqueado_hasta', { withTimezone: true }),
  ultimoAcceso: timestamp('ultimo_acceso', { withTimezone: true }),
  fechaCreacion: timestamp('fecha_creacion', { withTimezone: true }).notNull().defaultNow(),
  fechaActualizacion: timestamp('fecha_actualizacion', { withTimezone: true }).notNull().defaultNow(),
});

export const sesiones = pgTable(
  'sesiones',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedByDefaultAsIdentity(),
    usuarioId: bigint('usuario_id', { mode: 'number' })
      .notNull()
      .references(() => usuarios.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    ip: varchar('ip', { length: 64 }),
    userAgent: text('user_agent'),
    creadaEn: timestamp('creada_en', { withTimezone: true }).notNull().defaultNow(),
    expiraEn: timestamp('expira_en', { withTimezone: true }).notNull(),
    cerradaEn: timestamp('cerrada_en', { withTimezone: true }),
    fechaCreacion: timestamp('fecha_creacion', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('idx_sesiones_usuario').on(t.usuarioId, t.cerradaEn),
    index('idx_sesiones_expira').on(t.expiraEn),
  ]
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedByDefaultAsIdentity(),
    usuarioId: bigint('usuario_id', { mode: 'number' }).references(() => usuarios.id, {
      onDelete: 'set null',
    }),
    entidad: varchar('entidad', { length: 50 }).notNull(),
    entidadId: bigint('entidad_id', { mode: 'number' }),
    accion: varchar('accion', { length: 50 }).notNull(),
    detalleJson: text('detalle_json'),
    creadoEn: timestamp('creado_en', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_audit_entidad').on(t.entidad, t.entidadId, t.creadoEn)]
);

/* ------------------------------------------------------------------ */
/* 2. Maestros de Planta: Operarios y Sectores                         */
/* ------------------------------------------------------------------ */

export const operarios = pgTable('operarios', {
  id: bigint('id', { mode: 'number' }).primaryKey().generatedByDefaultAsIdentity(),
  nombre: varchar('nombre', { length: 120 }).notNull(),
  nombreNorm: varchar('nombre_norm', { length: 120 }).notNull().unique(),
  sectorHabitualId: bigint('sector_habitual_id', { mode: 'number' }),
  // Marca al operario como encargado de su sector habitual (ej. Pablo en Especiales).
  esEncargado: boolean('es_encargado').notNull().default(false),
  activo: boolean('activo').notNull().default(true),
  fechaCreacion: timestamp('fecha_creacion', { withTimezone: true }).notNull().defaultNow(),
});

export const sectores = pgTable(
  'sectores',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedByDefaultAsIdentity(),
    nombreSector: varchar('nombre_sector', { length: 120 }).notNull().unique(),
    nombreCorto: varchar('nombre_corto', { length: 60 }).notNull(),
    lineaArea: lineaAreaEnum('linea_area').notNull().default('General'),
    ordenFlujo: integer('orden_flujo').notNull().default(0),
    esCompartido: boolean('es_compartido').notNull().default(false),
    claveEspecial: varchar('clave_especial', { length: 30 }),
    umbralAlertaMinutos: integer('umbral_alerta_minutos').notNull().default(240),
    operariosSugeridos: text('operarios_sugeridos'),
    activo: boolean('activo').notNull().default(true),
  },
  (t) => [index('idx_sectores_linea_orden').on(t.lineaArea, t.ordenFlujo)]
);

/**
 * Configuración operativa de la planta. Una sola fila (`id = 1`) evita
 * multiplicar parámetros por entorno; la migración crea la fila por defecto.
 */
export const configuracionPlanta = pgTable('configuracion_planta', {
  id: smallint('id').primaryKey().default(1),
  nombrePlanta: varchar('nombre_planta', { length: 120 }).notNull().default('De Otro Tiempo'),
  zonaHoraria: varchar('zona_horaria', { length: 60 })
    .notNull()
    .default('America/Argentina/Buenos_Aires'),
  leyendaHojaRuta: text('leyenda_hoja_ruta')
    .notNull()
    .default('Hoja de ruta generada por OptiFlow · De Otro Tiempo · Uso interno de planta.'),
  destinoQr: varchar('destino_qr', { length: 60 }).notNull().default('/terminal'),
  umbralAlertaDefaultMinutos: integer('umbral_alerta_default_minutos').notNull().default(240),
  politicaEtapaConcurrente: varchar('politica_etapa_concurrente', { length: 30 })
    .notNull()
    .default('permitir_con_aviso'),
  autocerrarOt: boolean('autocerrar_ot').notNull().default(true),
  accionNcQms: varchar('accion_nc_qms', { length: 30 }).notNull().default('alertar'),
  tpmUmbralAdvertenciaPct: integer('tpm_umbral_advertencia_pct').notNull().default(85),
  /* Tanda 3 · Despiece, pañol y logística */
  placaAnchoEstandarMm: integer('placa_ancho_estandar_mm').notNull().default(2440),
  placaAltoEstandarMm: integer('placa_alto_estandar_mm').notNull().default(1830),
  desperdicioPlacaPct: integer('desperdicio_placa_pct').notNull().default(8),
  exigirPanolAntesHerrajes: boolean('exigir_panol_antes_herrajes').notNull().default(true),
  exigirBultosYNcParaEntregado: boolean('exigir_bultos_y_nc_para_entregado')
    .notNull()
    .default(true),
  /* Tanda 3 · Apariencia, terminal e impresión */
  densidadTactil: varchar('densidad_tactil', { length: 20 }).notNull().default('comoda'),
  autoRefrescoSegundos: integer('auto_refresco_segundos').notNull().default(30),
  etiquetaAnchoMm: integer('etiqueta_ancho_mm').notNull().default(100),
  etiquetaAltoMm: integer('etiqueta_alto_mm').notNull().default(60),
  copiasHojaRuta: integer('copias_hoja_ruta').notNull().default(1),
  actualizadoPor: varchar('actualizado_por', { length: 120 }),
  fechaActualizacion: timestamp('fecha_actualizacion', { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Catálogos operativos editables desde Configuración. No usa enums para que
 * el alta/baja de motivos y tipos de falla no requiera migraciones de esquema.
 */
export const catalogosOperativos = pgTable(
  'catalogos_operativos',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedByDefaultAsIdentity(),
    tipo: varchar('tipo', { length: 30 }).notNull(),
    nombre: varchar('nombre', { length: 120 }).notNull(),
    activo: boolean('activo').notNull().default(true),
    /** Sólo aplica a `motivo_pausa`: el motivo cuenta como reproceso/FTT. */
    aplicaReproceso: boolean('aplica_reproceso').notNull().default(false),
    orden: integer('orden').notNull().default(0),
    fechaCreacion: timestamp('fecha_creacion', { withTimezone: true }).notNull().defaultNow(),
    fechaActualizacion: timestamp('fecha_actualizacion', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('uq_catalogo_tipo_nombre').on(t.tipo, sql`lower(${t.nombre})`),
    index('idx_catalogo_tipo_activo').on(t.tipo, t.activo, t.orden),
  ]
);

/* ------------------------------------------------------------------ */
/* 3. Órdenes de Trabajo, Tiempos y Pausas                             */
/* ------------------------------------------------------------------ */

export const ordenesTrabajo = pgTable(
  'ordenes_trabajo',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedByDefaultAsIdentity(),
    numeroOt: varchar('numero_ot', { length: 40 }).notNull().unique(),
    cliente: varchar('cliente', { length: 160 }).notNull(),
    modelo: varchar('modelo', { length: 120 }).notNull(),
    lineaArea: lineaAreaEnum('linea_area').notNull().default('Placares'),
    metrosLineales: numeric('metros_lineales', { precision: 10, scale: 2 }).notNull().default('0.00'),
    fechaPrometida: varchar('fecha_prometida', { length: 10 }),
    prioridad: smallint('prioridad').notNull().default(2),
    requiereVidrio: boolean('requiere_vidrio').notNull().default(false),
    requiereLustre: boolean('requiere_lustre').notNull().default(false),
    requiereHerreria: boolean('requiere_herreria').notNull().default(false),
    requiereEspeciales: boolean('requiere_especiales').notNull().default(false),
    estadoGeneral: estadoOtEnum('estado_general').notNull().default('En Cola'),
    observacionesGenerales: text('observaciones_generales'),
    fechaCreacion: timestamp('fecha_creacion', { withTimezone: true }).notNull().defaultNow(),
    fechaActualizacion: timestamp('fecha_actualizacion', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('idx_ot_estado').on(t.estadoGeneral),
    index('idx_ot_linea').on(t.lineaArea),
    index('idx_ot_prometida').on(t.fechaPrometida),
  ]
);

export const registrosTiempos = pgTable(
  'registros_tiempos',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedByDefaultAsIdentity(),
    otId: bigint('ot_id', { mode: 'number' })
      .notNull()
      .references(() => ordenesTrabajo.id, { onDelete: 'cascade' }),
    sectorId: bigint('sector_id', { mode: 'number' })
      .notNull()
      .references(() => sectores.id),
    operarioId: bigint('operario_id', { mode: 'number' }).references(() => operarios.id, {
      onDelete: 'set null',
    }),
    operarioNombre: varchar('operario_nombre', { length: 120 }).notNull(),
    fechaHoraInicio: timestamp('fecha_hora_inicio', { withTimezone: true }).notNull().defaultNow(),
    fechaHoraFin: timestamp('fecha_hora_fin', { withTimezone: true }),
    duracionMinutos: doublePrecision('duracion_minutos'),
    estadoEtapa: estadoEtapaEnum('estado_etapa').notNull().default('En Proceso'),
    motivoPausa: varchar('motivo_pausa', { length: 80 }),
    observacion: text('observacion'),
    pausaInicio: timestamp('pausa_inicio', { withTimezone: true }),
    segundosPausados: doublePrecision('segundos_pausados').notNull().default(0),
    fechaCreacion: timestamp('fecha_creacion', { withTimezone: true }).notNull().defaultNow(),
    fechaActualizacion: timestamp('fecha_actualizacion', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('idx_reg_ot_sector').on(t.otId, t.sectorId),
    index('idx_reg_estado').on(t.estadoEtapa),
    index('idx_reg_inicio').on(t.fechaHoraInicio),
    uniqueIndex('uq_reg_ot_sector_abierta')
      .on(t.otId, t.sectorId)
      .where(sql`${t.estadoEtapa} IN ('En Proceso'::estado_etapa, 'Pausado'::estado_etapa)`),
    uniqueIndex('uq_reg_operario_abierto')
      .on(sql`lower(${t.operarioNombre})`)
      .where(sql`${t.estadoEtapa} IN ('En Proceso'::estado_etapa, 'Pausado'::estado_etapa)`),
  ]
);

export const eventosPausa = pgTable(
  'eventos_pausa',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedByDefaultAsIdentity(),
    registroId: bigint('registro_id', { mode: 'number' })
      .notNull()
      .references(() => registrosTiempos.id, { onDelete: 'cascade' }),
    motivoPausa: varchar('motivo_pausa', { length: 80 }).notNull(),
    observacion: text('observacion'),
    inicioPausa: timestamp('inicio_pausa', { withTimezone: true }).notNull().defaultNow(),
    finPausa: timestamp('fin_pausa', { withTimezone: true }),
    segundos: doublePrecision('segundos').notNull().default(0),
    fechaCreacion: timestamp('fecha_creacion', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_pausas_registro').on(t.registroId)]
);

/* ------------------------------------------------------------------ */
/* 4. Oficina Técnica: Despiece, Piezas/Bultos, Materiales y Pañol     */
/* ------------------------------------------------------------------ */

export const otMateriales = pgTable(
  'ot_materiales',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedByDefaultAsIdentity(),
    otId: bigint('ot_id', { mode: 'number' })
      .notNull()
      .references(() => ordenesTrabajo.id, { onDelete: 'cascade' }),
    materialNombre: varchar('material_nombre', { length: 160 }).notNull(),
    cantidadPlacas: numeric('cantidad_placas', { precision: 10, scale: 2 }).notNull().default('0'),
    cantidadConsumida: numeric('cantidad_consumida', { precision: 10, scale: 2 }).notNull().default('0'),
    observaciones: text('observaciones'),
    fechaCreacion: timestamp('fecha_creacion', { withTimezone: true }).notNull().defaultNow(),
    fechaActualizacion: timestamp('fecha_actualizacion', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_ot_materiales_ot').on(t.otId)]
);

export const otDespieceModulos = pgTable(
  'ot_despiece_modulos',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedByDefaultAsIdentity(),
    otId: bigint('ot_id', { mode: 'number' })
      .notNull()
      .references(() => ordenesTrabajo.id, { onDelete: 'cascade' }),
    muebleNumero: integer('mueble_numero').notNull().default(1),
    moduloNumero: integer('modulo_numero').notNull().default(1),
    nombreModulo: varchar('nombre_modulo', { length: 150 }).notNull(),
    metrosLineales: numeric('metros_lineales', { precision: 8, scale: 2 }).notNull().default('0.00'),
    poseePuertasVidrioRometal: boolean('posee_puertas_vidrio_rometal').notNull().default(false),
    cantidadCajoneras: integer('cantidad_cajoneras').notNull().default(0),
    observaciones: text('observaciones'),
    creadoEl: timestamp('creado_el', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_despiece_modulos_ot').on(t.otId, t.muebleNumero, t.moduloNumero)]
);

export const otDespiecePiezas = pgTable(
  'ot_despiece_piezas',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedByDefaultAsIdentity(),
    moduloId: bigint('modulo_id', { mode: 'number' })
      .notNull()
      .references(() => otDespieceModulos.id, { onDelete: 'cascade' }),
    otId: bigint('ot_id', { mode: 'number' })
      .notNull()
      .references(() => ordenesTrabajo.id, { onDelete: 'cascade' }),
    numeroBulto: integer('numero_bulto').notNull(),
    tipoPieza: varchar('tipo_pieza', { length: 50 }).notNull(),
    nombrePieza: varchar('nombre_pieza', { length: 100 }).notNull(),
    cantidad: integer('cantidad').notNull().default(1),
    anchoMm: numeric('ancho_mm', { precision: 8, scale: 2 }).notNull(),
    profundidadMm: numeric('profundidad_mm', { precision: 8, scale: 2 }).notNull(),
    espesorMm: numeric('espesor_mm', { precision: 5, scale: 2 }).notNull(),
    tipoPlaca: varchar('tipo_placa', { length: 100 }).notNull(),
    colorCodigo: varchar('color_codigo', { length: 100 }).notNull(),
    esLaqueado: boolean('es_laqueado').notNull().default(false),
    esEnchapado: boolean('es_enchapado').notNull().default(false),
    filosCantidad: integer('filos_cantidad').notNull().default(0),
    filosDetalle: varchar('filos_detalle', { length: 100 }),
    observacion: text('observacion'),
    cargadoEnFlete: boolean('cargado_en_flete').notNull().default(false),
    fechaCargado: timestamp('fecha_cargado', { withTimezone: true }),
    creadoEl: timestamp('creado_el', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('idx_despiece_piezas_ot').on(t.otId, t.numeroBulto),
    index('idx_despiece_piezas_modulo').on(t.moduloId),
  ]
);

export const otHerrajesLista = pgTable(
  'ot_herrajes_lista',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedByDefaultAsIdentity(),
    otId: bigint('ot_id', { mode: 'number' })
      .notNull()
      .references(() => ordenesTrabajo.id, { onDelete: 'cascade' }),
    muebleNumero: integer('mueble_numero').notNull().default(1),
    herrajeNombre: varchar('herraje_nombre', { length: 150 }).notNull(),
    codigoSku: varchar('codigo_sku', { length: 50 }),
    cantidad: integer('cantidad').notNull(),
    entregadoPorPanol: boolean('entregado_por_panol').notNull().default(false),
    entregadoPorNombre: varchar('entregado_por_nombre', { length: 120 }),
    fechaEntregaPanol: timestamp('fecha_entrega_panol', { withTimezone: true }),
    observaciones: text('observaciones'),
    creadoEl: timestamp('creado_el', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_herrajes_ot').on(t.otId, t.muebleNumero)]
);

/* ------------------------------------------------------------------ */
/* 5. Logística y Despacho Final                                       */
/* ------------------------------------------------------------------ */

export const despachosFlete = pgTable(
  'despachos_flete',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedByDefaultAsIdentity(),
    otId: bigint('ot_id', { mode: 'number' })
      .notNull()
      .references(() => ordenesTrabajo.id, { onDelete: 'cascade' }),
    numeroRemito: varchar('numero_remito', { length: 60 }),
    choferNombre: varchar('chofer_nombre', { length: 120 }),
    patenteVehiculo: varchar('patente_vehiculo', { length: 30 }),
    bultosTotales: integer('bultos_totales').notNull().default(0),
    bultosCargados: integer('bultos_cargados').notNull().default(0),
    despachadoPor: varchar('despachado_por', { length: 120 }),
    fechaDespacho: timestamp('fecha_despacho', { withTimezone: true }),
    observaciones: text('observaciones'),
    creadoEn: timestamp('creado_en', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_despachos_ot').on(t.otId)]
);

/* ------------------------------------------------------------------ */
/* 6. Control de Calidad (QMS)                                         */
/* ------------------------------------------------------------------ */

export const noConformidades = pgTable(
  'no_conformidades',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedByDefaultAsIdentity(),
    otId: bigint('ot_id', { mode: 'number' })
      .notNull()
      .references(() => ordenesTrabajo.id, { onDelete: 'cascade' }),
    sectorId: bigint('sector_id', { mode: 'number' })
      .notNull()
      .references(() => sectores.id),
    operarioResponsable: varchar('operario_responsable', { length: 120 }),
    encargadoReporta: varchar('encargado_reporta', { length: 120 }).notNull(),
    tipoFalla: varchar('tipo_falla', { length: 80 }).notNull(),
    observacion: text('observacion'),
    fotoUrl: text('foto_url'),
    estado: estadoQmsEnum('estado').notNull().default('Pendiente'),
    accionCorrectiva: text('accion_correctiva'),
    resueltoPor: varchar('resuelto_por', { length: 120 }),
    fechaResolucion: timestamp('fecha_resolucion', { withTimezone: true }),
    fechaRegistro: timestamp('fecha_registro', { withTimezone: true }).notNull().defaultNow(),
    fechaActualizacion: timestamp('fecha_actualizacion', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('idx_nc_ot').on(t.otId, t.fechaRegistro),
    index('idx_nc_sector').on(t.sectorId, t.fechaRegistro),
    index('idx_nc_estado').on(t.estado, t.fechaRegistro),
  ]
);

/* ------------------------------------------------------------------ */
/* 7. Mantenimiento Preventivo (TPM)                                   */
/* ------------------------------------------------------------------ */

export const maquinasTpm = pgTable(
  'maquinas_tpm',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedByDefaultAsIdentity(),
    sectorId: bigint('sector_id', { mode: 'number' })
      .notNull()
      .references(() => sectores.id, { onDelete: 'cascade' }),
    nombreMaquina: varchar('nombre_maquina', { length: 120 }).notNull(),
    tareaMantenimiento: text('tarea_mantenimiento').notNull(),
    intervaloHorasTarget: doublePrecision('intervalo_horas_target').notNull().default(100),
    horasUltimoMantenimiento: doublePrecision('horas_ultimo_mantenimiento').notNull().default(0),
    activo: boolean('activo').notNull().default(true),
    fechaCreacion: timestamp('fecha_creacion', { withTimezone: true }).notNull().defaultNow(),
    fechaActualizacion: timestamp('fecha_actualizacion', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('uq_tpm_sector_maquina').on(t.sectorId, sql`lower(${t.nombreMaquina})`),
    index('idx_tpm_sector').on(t.sectorId),
  ]
);

export const historialMantenimiento = pgTable(
  'historial_mantenimiento',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedByDefaultAsIdentity(),
    maquinaTpmId: bigint('maquina_tpm_id', { mode: 'number' })
      .notNull()
      .references(() => maquinasTpm.id, { onDelete: 'cascade' }),
    tecnicoOperario: varchar('tecnico_operario', { length: 120 }).notNull(),
    fechaHora: timestamp('fecha_hora', { withTimezone: true }).notNull().defaultNow(),
    horasAcumuladasAlService: doublePrecision('horas_acumuladas_al_service').notNull().default(0),
    observaciones: text('observaciones'),
    fechaCreacion: timestamp('fecha_creacion', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_hist_tpm_maquina').on(t.maquinaTpmId, t.fechaHora)]
);

/* ------------------------------------------------------------------ */
/* 8. Objetivos Mensuales de Producción                                */
/* ------------------------------------------------------------------ */

export const objetivosProduccion = pgTable('objetivos_produccion', {
  id: bigint('id', { mode: 'number' }).primaryKey().generatedByDefaultAsIdentity(),
  periodo: varchar('periodo', { length: 7 }).notNull().unique(),
  metaMetrosTotales: numeric('meta_metros_totales', { precision: 10, scale: 2 })
    .notNull()
    .default('1200.00'),
  metaMetrosPlacares: numeric('meta_metros_placares', { precision: 10, scale: 2 })
    .notNull()
    .default('800.00'),
  metaMetrosCocinas: numeric('meta_metros_cocinas', { precision: 10, scale: 2 })
    .notNull()
    .default('400.00'),
  metaUnidadesTotales: numeric('meta_unidades_totales', { precision: 12, scale: 2 }),
  metaMontoTotal: numeric('meta_monto_total', { precision: 14, scale: 2 }),
  categoriaOArea: varchar('categoria_o_area', { length: 40 }),
  creadoEl: timestamp('creado_el', { withTimezone: true }).notNull().defaultNow(),
});

/* ------------------------------------------------------------------ */
/* Relaciones Drizzle (para consultas tipadas con `db.query.*`)        */
/* ------------------------------------------------------------------ */

export const ordenesTrabajoRelations = relations(ordenesTrabajo, ({ many }) => ({
  registros: many(registrosTiempos),
  materiales: many(otMateriales),
  modulos: many(otDespieceModulos),
  piezas: many(otDespiecePiezas),
  herrajes: many(otHerrajesLista),
  noConformidades: many(noConformidades),
  despachos: many(despachosFlete),
}));

export const registrosTiemposRelations = relations(registrosTiempos, ({ one, many }) => ({
  ot: one(ordenesTrabajo, { fields: [registrosTiempos.otId], references: [ordenesTrabajo.id] }),
  sector: one(sectores, { fields: [registrosTiempos.sectorId], references: [sectores.id] }),
  pausas: many(eventosPausa),
}));

// --- Módulos / Líneas configurables ---
export const modulosProduccion = pgTable('modulos_produccion', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  nombre: varchar('nombre', { length: 120 }).notNull().unique(),
  descripcion: text('descripcion'),
  activo: boolean('activo').notNull().default(true),
  creadoEn: timestamp('creado_en', { withTimezone: true }).notNull().defaultNow(),
});

// --- Etapas por Sector (dinámicas y editables) ---
export const etapasSector = pgTable(
  'etapas_sector',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    sectorId: bigint('sector_id', { mode: 'number' })
      .notNull()
      .references(() => sectores.id, { onDelete: 'cascade' }),
    nombreEtapa: varchar('nombre_etapa', { length: 120 }).notNull(),
    orden: integer('orden').notNull().default(1),
    colorBadge: varchar('color_badge', { length: 32 }).notNull().default('slate'),
    esTerminal: boolean('es_terminal').notNull().default(false),
    activo: boolean('activo').notNull().default(true),
  },
  (t) => [index('idx_etapas_sector').on(t.sectorId, t.orden)],
);

// --- Seguimiento de Piezas por OT ---
export const seguimientoPiezas = pgTable(
  'seguimiento_piezas',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    otId: bigint('ot_id', { mode: 'number' }).references(() => ordenesTrabajo.id, {
      onDelete: 'set null',
    }),
    numeroOt: varchar('numero_ot', { length: 60 }).notNull(),
    clienteNombre: varchar('cliente_nombre', { length: 160 }).notNull(),
    moduloId: bigint('modulo_id', { mode: 'number' }).references(() => modulosProduccion.id, {
      onDelete: 'set null',
    }),
    // Subproceso al que pertenece la pieza dentro del flujo de la OT.
    // Permite distinguir piezas troncales de las que pasan por Vidrio, Lustre,
    // Herrería, Especiales o Mecanizado aunque compartan módulo y OT.
    subproceso: varchar('subproceso', { length: 40 }),
    fechaRegistro: date('fecha_registro').notNull(),
    fechaEntrega: date('fecha_entrega'),
    tipoPieza: varchar('tipo_pieza', { length: 120 }).notNull(),
    medidas: varchar('medidas', { length: 120 }),
    color: varchar('color', { length: 120 }),
    cantidad: integer('cantidad').notNull().default(1),
    notas: text('notas'),
    // Orden al Encargado de Corte
    ordenCorteEnviada: boolean('orden_corte_enviada').notNull().default(false),
    fechaOrdenCorte: timestamp('fecha_orden_corte', { withTimezone: true }),
    encargadoCorteId: bigint('encargado_corte_id', { mode: 'number' }).references(
      () => operarios.id,
      { onDelete: 'set null' },
    ),
    // Sector, Etapa y Responsable de seguimiento
    sectorActualId: bigint('sector_actual_id', { mode: 'number' }).references(() => sectores.id, {
      onDelete: 'set null',
    }),
    etapaActualId: bigint('etapa_actual_id', { mode: 'number' }).references(() => etapasSector.id, {
      onDelete: 'set null',
    }),
    encargadoSeguimientoId: bigint('encargado_seguimiento_id', { mode: 'number' }).references(
      () => operarios.id,
      { onDelete: 'set null' },
    ),
    estadoCompletitud: varchar('estado_completitud', { length: 32 })
      .notNull()
      .default('Pendiente'), // 'Pendiente' | 'En Ruta' | 'Listo' | 'Reproceso'
    // --- Módulo Especiales (piezas a medida, etapas no secuenciales) ---
    lineaArea: lineaAreaEnum('linea_area'),
    otCliente: varchar('ot_cliente', { length: 60 }),
    detalles: text('detalles'),
    especificaciones: text('especificaciones'),
    operarioResponsableId: bigint('operario_responsable_id', { mode: 'number' }).references(
      () => operarios.id,
      { onDelete: 'set null' },
    ),
    estadoEspecial: varchar('estado_especial', { length: 20 }).notNull().default('pendiente'),
    fechaReal: date('fecha_real'),
    // { [claveEtapa]: { hecho, fecha } } con las máquinas del sector Especiales.
    etapasEspeciales: jsonb('etapas_especiales').$type<
      Record<string, { hecho: boolean; fecha: string | null }>
    >(),
    // --- Módulo Lustre (seguimiento granular de piezas a laquear) ---
    lustreTerminacion: varchar('lustre_terminacion', { length: 160 }),
    lustreAcabado: varchar('lustre_acabado', { length: 40 }),
    lustrePoro: varchar('lustre_poro', { length: 40 }),
    lustreProducto: varchar('lustre_producto', { length: 60 }),
    lustreEstado: varchar('lustre_estado', { length: 20 }).notNull().default('pendiente'),
    lustreFechaInicio: date('lustre_fecha_inicio'),
    lustreFechaFin: date('lustre_fecha_fin'),
    // { [claveProceso]: { hecho, fecha } } con los procesos flexibles de Lustre.
    lustreEtapas: jsonb('lustre_etapas').$type<
      Record<string, { hecho: boolean; fecha: string | null }>
    >(),
    creadoPorUsuarioId: bigint('creado_por_usuario_id', { mode: 'number' }).references(
      () => usuarios.id,
      { onDelete: 'set null' },
    ),
    creadoEn: timestamp('creado_en', { withTimezone: true }).notNull().defaultNow(),
    actualizadoEn: timestamp('actualizado_en', { withTimezone: true }).notNull().defaultNow(),
    // Archivo lógico: reemplaza el borrado físico destructivo de piezas.
    archivadoEn: timestamp('archivado_en', { withTimezone: true }),
    archivadoPorUsuarioId: bigint('archivado_por_usuario_id', { mode: 'number' }).references(
      () => usuarios.id,
      { onDelete: 'set null' },
    ),
  },
  (t) => [
    index('idx_seg_piezas_ot').on(t.numeroOt),
    index('idx_seg_piezas_sector').on(t.sectorActualId),
    index('idx_seg_piezas_entrega').on(t.fechaEntrega),
    index('idx_seg_piezas_archivado').on(t.archivadoEn),
    index('idx_seg_piezas_especial').on(t.subproceso, t.estadoEspecial),
    index('idx_seg_piezas_lustre').on(t.subproceso, t.lustreEstado),
  ],
);

// --- Historial / Trazabilidad de movimientos de cada pieza ---
export const seguimientoPiezasHistorial = pgTable(
  'seguimiento_piezas_historial',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    piezaId: bigint('pieza_id', { mode: 'number' })
      .notNull()
      .references(() => seguimientoPiezas.id, { onDelete: 'cascade' }),
    sectorAnteriorId: bigint('sector_anterior_id', { mode: 'number' }).references(
      () => sectores.id,
      { onDelete: 'set null' },
    ),
    sectorNuevoId: bigint('sector_nuevo_id', { mode: 'number' }).references(() => sectores.id, {
      onDelete: 'set null',
    }),
    etapaNombre: varchar('etapa_nombre', { length: 120 }),
    detalleCambio: text('detalle_cambio').notNull(),
    tipoEvento: varchar('tipo_evento', { length: 40 }),
    usuarioNombre: varchar('usuario_nombre', { length: 120 }).notNull(),
    creadoEn: timestamp('creado_en', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_seg_hist_pieza').on(t.piezaId, t.creadoEn)],
);

/* ------------------------------------------------------------------ */
/* 9. Muro y Control de Calidad · Especiales                           */
/* ------------------------------------------------------------------ */

/**
 * Ítem del Muro de Especiales. Es la unidad que el encargado ve en el tablero:
 * una pieza o conjunto a medida, con su OT opcional, lustre, LED y enchapado.
 * Las etapas de máquinas viven en `muro_especiales_etapas` porque no son
 * secuenciales: cada pieza sólo aplica las que necesita.
 */
export const muroEspecialesItems = pgTable(
  'muro_especiales_items',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    otId: bigint('ot_id', { mode: 'number' }).references(() => ordenesTrabajo.id, {
      onDelete: 'set null',
    }),
    numeroOt: varchar('numero_ot', { length: 60 }),
    otCliente: varchar('ot_cliente', { length: 60 }),
    clienteNombre: varchar('cliente_nombre', { length: 160 }).notNull(),
    linea: varchar('linea', { length: 20 }).notNull().default('Placares'),
    fechaIngresoEspeciales: date('fecha_ingreso_especiales').notNull().default(sql`CURRENT_DATE`),
    fechaLimiteEntrega: date('fecha_limite_entrega'),
    fechaRealEntrega: date('fecha_real_entrega'),
    tipoPieza: varchar('tipo_pieza', { length: 160 }).notNull(),
    cantidad: integer('cantidad').notNull().default(1),
    detalles: text('detalles'),
    medidas: varchar('medidas', { length: 160 }),
    especificaciones: text('especificaciones'),
    llevaLustre: boolean('lleva_lustre').notNull().default(false),
    tipoLustre: varchar('tipo_lustre', { length: 20 }).notNull().default('Ninguno'),
    llevaLed: boolean('lleva_led').notNull().default(false),
    detalleLed: varchar('detalle_led', { length: 200 }),
    enchapadoOrigen: varchar('enchapado_origen', { length: 20 })
      .notNull()
      .default('Fabrica'),
    enchapadorNombre: varchar('enchapador_nombre', { length: 120 }),
    estadoMuro: varchar('estado_muro', { length: 20 }).notNull().default('Pendiente'),
    encargadoId: bigint('encargado_id', { mode: 'number' }).references(() => operarios.id, {
      onDelete: 'set null',
    }),
    operarioResponsableId: bigint('operario_responsable_id', { mode: 'number' }).references(
      () => operarios.id,
      { onDelete: 'set null' },
    ),
    activo: boolean('activo').notNull().default(true),
    creadoPorUsuarioId: bigint('creado_por_usuario_id', { mode: 'number' }).references(
      () => usuarios.id,
      { onDelete: 'set null' },
    ),
    archivadoPorUsuarioId: bigint('archivado_por_usuario_id', { mode: 'number' }).references(
      () => usuarios.id,
      { onDelete: 'set null' },
    ),
    creadoEn: timestamp('creado_en', { withTimezone: true }).notNull().defaultNow(),
    actualizadoEn: timestamp('actualizado_en', { withTimezone: true }).notNull().defaultNow(),
    archivadoEn: timestamp('archivado_en', { withTimezone: true }),
  },
  (t) => [
    index('idx_muro_items_linea_estado').on(t.linea, t.estadoMuro),
    index('idx_muro_items_ot').on(t.numeroOt),
    index('idx_muro_items_activo').on(t.activo, t.archivadoEn),
    index('idx_muro_items_entrega').on(t.fechaLimiteEntrega),
  ],
);

export const muroEspecialesEtapas = pgTable(
  'muro_especiales_etapas',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    itemId: bigint('item_id', { mode: 'number' })
      .notNull()
      .references(() => muroEspecialesItems.id, { onDelete: 'cascade' }),
    /** Clave estable de la máquina: sierra_garlopa, cepillo, tupi, etc. */
    etapa: varchar('etapa', { length: 40 }).notNull(),
    aplicada: boolean('aplicada').notNull().default(false),
    completada: boolean('completada').notNull().default(false),
    fechaInicio: date('fecha_inicio'),
    fechaFin: date('fecha_fin'),
    fechaReal: date('fecha_real'),
    operarioId: bigint('operario_id', { mode: 'number' }).references(() => operarios.id, {
      onDelete: 'set null',
    }),
    observacion: text('observacion'),
    creadoEn: timestamp('creado_en', { withTimezone: true }).notNull().defaultNow(),
    actualizadoEn: timestamp('actualizado_en', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('uq_muro_item_etapa').on(t.itemId, t.etapa),
    index('idx_muro_etapas_item').on(t.itemId),
  ],
);

export const muroEspecialesReprocesos = pgTable(
  'muro_especiales_reprocesos',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    itemId: bigint('item_id', { mode: 'number' }).references(() => muroEspecialesItems.id, {
      onDelete: 'set null',
    }),
    otId: bigint('ot_id', { mode: 'number' }).references(() => ordenesTrabajo.id, {
      onDelete: 'set null',
    }),
    numeroOt: varchar('numero_ot', { length: 60 }),
    clienteNombre: varchar('cliente_nombre', { length: 160 }),
    piezaAfectada: varchar('pieza_afectada', { length: 160 }).notNull(),
    cantidadAfectada: integer('cantidad_afectada').notNull().default(1),
    motivo: varchar('motivo', { length: 40 }).notNull(),
    detalleMotivo: text('detalle_motivo'),
    estadoResolucion: varchar('estado_resolucion', { length: 20 })
      .notNull()
      .default('Abierto'),
    fechaRegistro: date('fecha_registro').notNull().default(sql`CURRENT_DATE`),
    fechaResolucion: date('fecha_resolucion'),
    creadoPorUsuarioId: bigint('creado_por_usuario_id', { mode: 'number' }).references(
      () => usuarios.id,
      { onDelete: 'set null' },
    ),
    creadoEn: timestamp('creado_en', { withTimezone: true }).notNull().defaultNow(),
    actualizadoEn: timestamp('actualizado_en', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('idx_muro_reprocesos_estado').on(t.estadoResolucion, t.fechaRegistro),
    index('idx_muro_reprocesos_item').on(t.itemId),
  ],
);

export const muroEspecialesSeguridad = pgTable(
  'muro_especiales_seguridad',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    sectorNombre: varchar('sector_nombre', { length: 60 }).notNull().unique(),
    diasSinAccidentes: integer('dias_sin_accidentes').notNull().default(0),
    fechaInicioRacha: date('fecha_inicio_racha'),
    ultimoIncidenteFecha: date('ultimo_incidente_fecha'),
    /** Máquinas críticas separadas por coma. */
    maquinasRiesgo: text('maquinas_riesgo'),
    notasSeguridad: text('notas_seguridad'),
    actualizadoPor: varchar('actualizado_por', { length: 120 }),
    fechaActualizacion: timestamp('fecha_actualizacion', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [uniqueIndex('uq_muro_seguridad_sector').on(t.sectorNombre)],
);

export const muroEspecialesItemsRelations = relations(muroEspecialesItems, ({ one, many }) => ({
  ot: one(ordenesTrabajo, {
    fields: [muroEspecialesItems.otId],
    references: [ordenesTrabajo.id],
  }),
  encargado: one(operarios, {
    fields: [muroEspecialesItems.encargadoId],
    references: [operarios.id],
  }),
  operarioResponsable: one(operarios, {
    fields: [muroEspecialesItems.operarioResponsableId],
    references: [operarios.id],
  }),
  etapas: many(muroEspecialesEtapas),
  reprocesos: many(muroEspecialesReprocesos),
}));

export const muroEspecialesEtapasRelations = relations(muroEspecialesEtapas, ({ one }) => ({
  item: one(muroEspecialesItems, {
    fields: [muroEspecialesEtapas.itemId],
    references: [muroEspecialesItems.id],
  }),
  operario: one(operarios, {
    fields: [muroEspecialesEtapas.operarioId],
    references: [operarios.id],
  }),
}));

function bigserial<TMode extends 'number' | 'bigint'>(arg0: string, arg1: { mode: TMode }) {
  return pgBigserial(arg0, arg1);
}
