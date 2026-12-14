/**
 * Contratos de dominio de OptiFlow.
 *
 * Estos tipos describen EXACTAMENTE lo que expone el API Node/PostgreSQL
 * existente. No redefinen reglas de negocio: la fuente de verdad sigue siendo
 * `server/` (R1-R22, horas-hombre netas, 409 de sesión activa, auto-cierre de
 * OTs y cómputo de metas).
 */

/* ------------------------------------------------------------------ */
/* Catálogos base                                                      */
/* ------------------------------------------------------------------ */

/** Línea de una OT. Define qué flujo de sectores debe recorrer. */
export type LineaOT = 'Placares' | 'Cocinas';

/** Línea/área de un sector. `Compartido` y `General` aplican a ambas líneas. */
export type LineaArea = LineaOT | 'Compartido' | 'General';

export type EstadoOT =
  | 'En Cola'
  | 'En Producción'
  | 'Detenido'
  | 'Lista para Despacho'
  | 'Entregado'
  | 'Finalizado';

export type EstadoEtapa = 'En Proceso' | 'Pausado' | 'Finalizado';

export type ClaveEspecial = 'vidrio' | 'lustre' | 'herreria' | 'especiales';

export type MotivoPausa =
  | 'Falta de herrajes'
  | 'Error de plano'
  | 'Ajuste de herramienta'
  | 'Rotura de placa'
  | 'Otro';

export type TipoFalla =
  | 'Rotura de placa / Astillado'
  | 'Error de veta'
  | 'Defecto de laca / Lustre'
  | 'Falla de mecanizado / Cota'
  | 'Error de plano'
  | 'Otro';

export type EstadoNoConformidad = 'Pendiente' | 'En Reproceso' | 'Resuelto' | 'Descartado';

export type EstadoTPM = 'ok' | 'advertencia' | 'critico';

/** Estado operativo de un subflujo especial dentro de una OT. */
export type EstadoSubflujo =
  | 'no_aplica'
  | 'pendiente'
  | 'en_proceso'
  | 'pausado'
  | 'finalizado';

export type EstadoRetrasoOrden = 'vencida' | 'hoy' | 'proxima' | 'en_plazo' | 'sin_fecha';

/* ------------------------------------------------------------------ */
/* Sectores                                                            */
/* ------------------------------------------------------------------ */

export interface Sector {
  id: number;
  nombre_sector: string;
  nombre_corto: string;
  es_compartido: boolean;
  clave_especial: ClaveEspecial | null;
  linea_area: LineaArea;
  orden_flujo: number;
  /** Texto libre del maestro: "José" o "Joel, Tiago"; null si no hay sugeridos. */
  operarios_sugeridos: string | null;
  activo: boolean;
  /** Minutos de etapa abierta antes de marcar alerta en el Centro de Encargados. */
  umbral_alerta_minutos?: number;
  /** Operario marcado como encargado del sector (derivado del maestro). */
  encargado_id?: number | null;
  encargado_nombre?: string | null;
  /** Enriquecimiento de `GET /api/sectores`: etapas abiertas ahora mismo. */
  etapas_abiertas?: number;
  /** Enriquecimiento de `GET /api/sectores`: OTs con etapas abiertas. */
  ordenes_activas?: string[];
}

/* ------------------------------------------------------------------ */
/* Operarios                                                           */
/* ------------------------------------------------------------------ */

export interface Operario {
  id: number;
  nombre: string;
  activo: boolean;
  fecha_creacion: string;
  /** Sector habitual asignado en el maestro (opcional). */
  sector_habitual_id?: number | null;
  sector_habitual_nombre?: string | null;
  /** Marca de encargado del sector habitual (ej. Pablo en Especiales). */
  es_encargado?: boolean;
  /** Enriquecimiento de `GET /api/operarios?todos=1`. */
  etapas?: number;
  etapas_abiertas?: number;
  ultima_actividad?: string | null;
}

/* ------------------------------------------------------------------ */
/* Materiales                                                          */
/* ------------------------------------------------------------------ */

export interface MaterialOT {
  id: number;
  ot_id: number;
  material_nombre: string;
  cantidad_placas: number;
  cantidad_consumida: number;
  placas_restantes: number;
  observaciones: string | null;
  fecha_actualizacion: string;
}

export interface ResumenMateriales {
  lineas: number;
  placas_requeridas: number;
  placas_consumidas: number;
  placas_restantes: number;
  porcentaje_consumo: number;
}

export interface MaterialCatalogoItem {
  material_nombre: string;
  familia: string;
  espesor_mm: number | null;
  placas_requeridas: number;
  placas_consumidas: number;
  placas_restantes: number;
  pct_consumo: number;
  ots_usan: number;
  ultima_fecha: string | null;
}

export interface ResumenFamiliaMaterial {
  familia: string;
  materiales: number;
  requeridas: number;
  consumidas: number;
}

export interface MaterialCatalogoResponse {
  total: number;
  espesores_disponibles: number[];
  resumen_familias: ResumenFamiliaMaterial[];
  catalogo: MaterialCatalogoItem[];
  nota: string;
}

/* ------------------------------------------------------------------ */
/* Registros de tiempo (fichaje)                                       */
/* ------------------------------------------------------------------ */

export interface RegistroTiempo {
  id: number;
  ot_id: number;
  sector_id: number;
  operario_nombre: string;
  fecha_hora_inicio: string;
  fecha_hora_fin: string | null;
  duracion_minutos: number | null;
  /** Horas-hombre netas: (minutos netos / 60), sin contar pausas. */
  horas_hombre: number | null;
  estado_etapa: EstadoEtapa;
  motivo_pausa: MotivoPausa | null;
  observacion: string | null;
  pausa_inicio: string | null;
  segundos_pausados: number;
  fecha_hora_inicio_local?: string | null;
  fecha_hora_fin_local?: string | null;
  pausa_inicio_local?: string | null;
  numero_ot?: string;
  cliente?: string;
  modelo?: string;
  nombre_sector?: string;
  nombre_corto?: string;
  /** Derivado por `GET /api/estado` para etapas abiertas. */
  minutos_transcurridos?: number | null;
}

export interface ActividadSector {
  sector_id: number;
  nombre_sector: string;
  abiertas: number;
  ordenes_activas: string[];
}

export interface EstadoPlanta {
  ahora: string;
  etapas_abiertas: RegistroTiempo[];
  actividad_sectores: ActividadSector[];
}

/* ------------------------------------------------------------------ */
/* Órdenes de trabajo                                                  */
/* ------------------------------------------------------------------ */

export interface ProgresoOT {
  /** Sectores troncales únicos requeridos (excluye subflujos especiales paralelos). */
  sectores_requeridos: number;
  sectores_finalizados: number;
  porcentaje: number;
  finalizados_ids: number[];
}

/** Avance de cada subflujo especial (Vidrio, Lustre, Herrería, Especiales). */
export interface SubflujoOT {
  clave: ClaveEspecial;
  nombre: string;
  nombre_corto: string;
  sector_id: number | null;
  aplica: boolean;
  estado: EstadoSubflujo;
  estado_label: 'No aplica' | 'Pendiente' | 'En Proceso' | 'Pausado' | 'Finalizado';
  motivo_bloqueo: string | null;
}

export interface SectorActualOT {
  id: number;
  sector_id: number;
  nombre_sector: string | null;
  nombre_corto: string | null;
  estado_etapa: EstadoEtapa;
  fecha_hora_inicio: string;
}

export interface OrdenTrabajo {
  id: number;
  numero_ot: string;
  cliente: string;
  modelo: string | null;
  linea_area: LineaOT;
  metros_lineales: number;
  /** Fecha de compromiso en formato YYYY-MM-DD. */
  fecha_prometida: string | null;
  requiere_vidrio: boolean;
  requiere_lustre: boolean;
  requiere_herreria: boolean;
  requiere_especiales: boolean;
  estado_general: EstadoOT;
  fecha_creacion: string;
  fecha_actualizacion: string;

  /* Enriquecimiento de `GET /api/ordenes` y `GET /api/ordenes/:id`. */
  sectores_requeridos?: number[];
  progreso?: ProgresoOT;
  /** Avance sólo del flujo troncal, sin los subflujos especiales paralelos. */
  progreso_troncal?: {
    sectores_requeridos: number;
    sectores_finalizados: number;
    porcentaje: number;
  };
  subflujos?: SubflujoOT[];
  minutos_acumulados?: number;
  etapa_activa?: RegistroTiempo | null;
  sectores_bloqueados?: Record<string, string>;
  sector_actual?: SectorActualOT | null;
  etapas_completadas?: number[];
  total_etapas_completadas?: number;
  materiales?: MaterialOT[];
  resumen_materiales?: ResumenMateriales;
  alertas?: NoConformidad[];
  alertas_abiertas?: number;
  herrajes_pendientes_panol?: number;
  bultos_totales?: number;
  bultos_cargados?: number;
  /** Sólo presente en `GET /api/ordenes/:id`. */
  registros?: RegistroTiempo[];
}

export interface OrdenesResponse {
  total: number;
  ordenes: OrdenTrabajo[];
}

/** Body de `POST /api/ordenes` (alta desde Oficina Técnica). */
export interface CrearOTPayload {
  numero_ot: string;
  cliente: string;
  modelo?: string | null;
  linea_area: LineaOT;
  metros_lineales: number;
  fecha_prometida?: string | null;
  requiere_vidrio?: boolean;
  requiere_lustre?: boolean;
  requiere_herreria?: boolean;
  requiere_especiales?: boolean;
}

export type RolUsuario = 'admin' | 'oficina_tecnica' | 'encargado' | 'calidad' | 'operario';

export interface UsuarioSesion {
  id: number;
  usuario: string;
  nombre: string;
  rol: RolUsuario;
}

/** Respuesta de `GET /api/auth/usuario` (200 siempre; `usuario` puede ser null). */
export interface UsuarioActualResponse {
  ok: boolean;
  usuario: UsuarioSesion | null;
}

/** Cabecera reducida que devuelve `GET /api/ot/:id/despiece`. */
export type OrdenTrabajoDespiece = Pick<
  OrdenTrabajo,
  | 'id'
  | 'numero_ot'
  | 'cliente'
  | 'modelo'
  | 'linea_area'
  | 'metros_lineales'
  | 'estado_general'
  | 'fecha_prometida'
  | 'requiere_lustre'
>;

/* ------------------------------------------------------------------ */
/* Oficina Técnica: despiece, bultos y pañol                           */
/* ------------------------------------------------------------------ */

export interface DespiecePieza {
  id: number;
  modulo_id: number;
  mueble_numero: number;
  modulo_numero: number;
  nombre_modulo: string;
  numero_bulto: number;
  tipo_pieza: string;
  nombre_pieza: string;
  cantidad: number;
  ancho_mm: number;
  profundidad_mm: number;
  espesor_mm: number;
  tipo_placa: string;
  color_codigo: string;
  es_laqueado: boolean;
  es_enchapado: boolean;
  filos_cantidad: number;
  filos_detalle: string | null;
  /** Observación libre de la pieza: "Con Led", "Veta horizontal", etc. */
  observacion?: string | null;
  cargado_en_flete: boolean;
  fecha_cargado: string | null;
}

export interface DespieceModulo {
  id: number;
  mueble_numero: number;
  modulo_numero: number;
  nombre_modulo: string;
  metros_lineales: number;
  posee_puertas_vidrio_rometal: boolean;
  cantidad_cajoneras: number;
  observaciones: string | null;
  /** Anidado por `GET /api/ot/:id/despiece`. */
  piezas: DespiecePieza[];
}

export interface HerrajeItem {
  id: number;
  ot_id: number;
  mueble_numero: number;
  herraje_nombre: string;
  codigo_sku: string | null;
  cantidad: number;
  entregado_por_panol: boolean;
  observaciones: string | null;
}

export interface ResumenPlaca {
  tipo_placa: string;
  espesor_mm: number;
  color_codigo: string;
  filas: number;
  piezas: number;
  laqueadas: number;
  m2: number;
  /** Superficie con el desperdicio configurado aplicado. */
  m2_con_desperdicio: number;
  /** Placas estándar estimadas según medida y desperdicio configurados. */
  placas_estimadas: number;
}

/**
 * Bulto del control de despacho. `numero_bulto` es secuencial por OT y lo
 * asigna el servidor; el cliente nunca lo impone.
 */
export interface BultoDespacho {
  numero_bulto: number;
  /** Módulos que componen el bulto, ej. "M1 · Mód. 2 (Vestidor)". */
  descripcion: string;
  cantidad_piezas: number;
  cargado_en_flete: boolean;
}

export interface ResumenBulto extends BultoDespacho {
  filas: number;
  unidades: number;
  m2: number;
  /** Alias histórico de `cargado_en_flete`. */
  cargado: boolean;
  fecha_cargado: string | null;
  modulos: string[];
}

export interface ResumenDespiece {
  modulos: number;
  filas_piezas: number;
  piezas: number;
  bultos: number;
  m2: number;
  laqueadas: number;
  herrajes: number;
  unidades_herrajes: number;
}

export interface DespieceOT {
  ot: OrdenTrabajoDespiece;
  modulos: DespieceModulo[];
  piezas: DespiecePieza[];
  herrajes: HerrajeItem[];
  resumen_placas: ResumenPlaca[];
  bultos: ResumenBulto[];
  resumen: ResumenDespiece;
  /** Parámetros usados para estimar placas y desperdicio. */
  parametros_placas?: {
    ancho_mm: number;
    alto_mm: number;
    desperdicio_pct: number;
  };
}

/* ------------------------------------------------------------------ */
/* Calidad (QMS)                                                       */
/* ------------------------------------------------------------------ */

export interface NoConformidad {
  id: number;
  ot_id: number;
  numero_ot: string | null;
  cliente: string | null;
  linea_area: LineaArea | null;
  sector_id: number;
  nombre_sector: string | null;
  operario_responsable: string | null;
  encargado_reporta: string;
  tipo_falla: TipoFalla;
  observacion: string | null;
  /** El listado no expone la foto; sólo indica si existe evidencia. */
  tiene_foto: boolean;
  estado: EstadoNoConformidad;
  accion_correctiva: string | null;
  resuelto_por: string | null;
  fecha_resolucion: string | null;
  fecha_resolucion_local: string | null;
  fecha_registro: string;
  fecha_registro_local: string | null;
}

export interface QMSResumen {
  periodo: string;
  desde: string;
  hasta: string;
  total_mes: number;
  pendientes: number;
  en_reproceso: number;
  resueltas_mes: number;
  descartadas_mes: number;
  abiertas: number;
  por_tipo: Array<{ tipo_falla: TipoFalla; cantidad: number }>;
  tipo_mas_recurrente: { tipo_falla: TipoFalla; cantidad: number } | null;
  ftt: {
    evaluadas: number;
    conformes: number;
    porcentaje: number | null;
  };
}

export interface QMSFiltros {
  ot_id: string | null;
  sector_id: string | null;
  estado: EstadoNoConformidad | null;
  tipo_falla: TipoFalla | null;
  desde: string | null;
  hasta: string | null;
  limite: number;
}

export interface QMSResponse {
  no_conformidades: NoConformidad[];
  resumen: QMSResumen;
  filtros: QMSFiltros;
}

/* ------------------------------------------------------------------ */
/* Mantenimiento preventivo (TPM)                                      */
/* ------------------------------------------------------------------ */

export interface MaquinaTPM {
  id: number;
  sector_id: number;
  nombre_sector: string | null;
  linea_area: LineaArea | null;
  nombre_maquina: string;
  tarea_mantenimiento: string;
  intervalo_horas_target: number;
  horas_acumuladas_sector: number;
  horas_ultimo_mantenimiento: number;
  horas_desde_ultimo_mantenimiento: number;
  horas_restantes: number;
  pct_uso: number;
  estado: EstadoTPM;
  activo: boolean;
}

export interface HistorialMantenimiento {
  id: number;
  maquina_tpm_id: number;
  nombre_maquina: string | null;
  tarea_mantenimiento: string | null;
  nombre_sector: string | null;
  tecnico_operario: string;
  fecha_hora: string;
  horas_acumuladas_al_service: number;
  observaciones: string | null;
}

export interface TPMResumen {
  total: number;
  ok: number;
  advertencia: number;
  critico: number;
  inactivas: number;
}

export interface TPMResponse {
  maquinas: MaquinaTPM[];
  historial: HistorialMantenimiento[];
  resumen: TPMResumen;
}

export interface TPMEstadoResponse {
  maquinas: MaquinaTPM[];
  criticas: MaquinaTPM[];
  advertencias: MaquinaTPM[];
}

/* ------------------------------------------------------------------ */
/* Metas de corte                                                      */
/* ------------------------------------------------------------------ */

export interface MetaCorte {
  totales: number;
  placares: number;
  cocinas: number;
  unidades: number | null;
  monto: number | null;
}

export interface SerieMeta {
  fecha: string;
  metros: number;
  acumulado: number;
  ideal: number | null;
  ideal_acumulado: number | null;
}

export interface MetaPorLinea {
  linea: LineaOT;
  meta: number;
  cortados: number;
  porcentaje: number | null;
}

/**
 * Respuesta de `GET /api/metricas/objetivo-corte`.
 *
 * `porcentaje`, `diferencia_proyeccion` e `ideal*` llegan en `null` cuando el
 * período no tiene meta configurada. No inventar ceros en la UI.
 */
export interface MetricasObjetivo {
  periodo: string;
  es_mes_en_curso: boolean;
  meta_configurada: boolean;
  meta: MetaCorte;
  categoria_o_area: string | null;
  cortados: number;
  porcentaje: number | null;
  dias: {
    transcurridos: number;
    totales: number;
    restantes: number;
  };
  ritmo_diario: number;
  ritmo_necesario: number;
  proyeccion_cierre: number;
  diferencia_proyeccion: number | null;
  por_linea: MetaPorLinea[];
  serie: SerieMeta[];
  ots_contadas: number;
  generado_en: string;
}

/* ------------------------------------------------------------------ */
/* Módulo Especiales                                                    */
/* ------------------------------------------------------------------ */

export type EstadoEspecial = 'pendiente' | 'en proceso' | 'completado';

export interface EtapaEspecialRegistro {
  hecho: boolean;
  /** Fecha YYYY-MM-DD o null. */
  fecha: string | null;
}

/** Mapa de etapas por pieza: las máquinas no exigen orden fijo. */
export type EtapasEspeciales = Record<string, EtapaEspecialRegistro>;

/** Pieza del sector Especiales tal como la expone el API. */
export interface PiezaEspecial {
  id: number;
  ot_id: number | null;
  numero_ot: string;
  ot_cliente: string | null;
  cliente_nombre: string;
  linea_area: LineaArea | null;
  tipo_pieza: string;
  detalles: string | null;
  medidas: string | null;
  especificaciones: string | null;
  operario_responsable_id: number | null;
  operario_responsable_nombre: string | null;
  fecha_registro: string;
  fecha_entrega: string | null;
  fecha_real: string | null;
  estado_especial: EstadoEspecial;
  etapas_especiales: EtapasEspeciales | null;
  sector_actual_id: number | null;
  nombre_sector: string | null;
  nombre_corto_sector?: string | null;
  subproceso?: string | null;
  estado_completitud?: string;
}

/* ------------------------------------------------------------------ */
/* Módulo Lustre                                                       */
/* ------------------------------------------------------------------ */

export type EstadoLustre = 'pendiente' | 'en proceso' | 'completado';

export interface EtapaLustreRegistro {
  hecho: boolean;
  /** Fecha YYYY-MM-DD o null. */
  fecha: string | null;
}

/** Mapa de procesos por pieza: Lustre no exige una secuencia rígida. */
export type EtapasLustre = Record<string, EtapaLustreRegistro>;

/** Pieza del sector Lustre tal como la expone el API. */
export interface PiezaLustre {
  id: number;
  ot_id: number | null;
  numero_ot: string;
  ot_cliente: string | null;
  cliente_nombre: string;
  linea_area: LineaArea | null;
  tipo_pieza: string;
  detalles: string | null;
  medidas: string | null;
  especificaciones: string | null;
  operario_responsable_id: number | null;
  operario_responsable_nombre: string | null;
  fecha_registro: string;
  fecha_entrega: string | null;
  termino: string | null;
  acabado: string | null;
  poro: string | null;
  producto: string | null;
  estado_lustre: EstadoLustre;
  fecha_inicio: string | null;
  fecha_fin: string | null;
  etapas_lustre: EtapasLustre | null;
  sector_actual_id: number | null;
  nombre_sector: string | null;
  nombre_corto_sector?: string | null;
  subproceso?: string | null;
  estado_completitud?: string;
}

export interface SubprocesoResumenPiezas {
  subproceso: string;
  total: number;
  listas: number;
  pendientes: number;
}

/** Desglose de piezas/módulos por OT para la vista del encargado. */
export interface PiezasPorOT {
  ot_id: number;
  numero_ot: string;
  cliente: string;
  linea_area: LineaOT;
  total: number;
  listas: number;
  pendientes: number;
  especiales: number;
  especiales_completadas: number;
  por_subproceso: SubprocesoResumenPiezas[];
  por_modulo: Array<{ modulo: string; total: number; listas: number }>;
  piezas: Array<{
    id: number;
    tipo_pieza: string;
    subproceso: string | null;
    estado_completitud: string;
    estado_especial: string | null;
    estado_lustre: string | null;
    nombre_sector: string | null;
    modulo_nombre: string | null;
    fecha_entrega: string | null;
  }>;
}

/* ------------------------------------------------------------------ */
/* Centro de Encargados                                                */
/* ------------------------------------------------------------------ */

export interface OrdenFlujoEncargado {
  id: number;
  numero_ot: string;
  cliente: string;
  modelo: string | null;
  linea_area: LineaOT;
  metros_lineales: number;
  estado_general: EstadoOT;
  fecha_prometida: string | null;
  progreso: ProgresoOT;
  progreso_troncal: {
    sectores_requeridos: number;
    sectores_finalizados: number;
    porcentaje: number;
  };
  sector_actual: SectorActualOT | null;
  operario_activo: string | null;
  minutos_acumulados: number;
  etapas_completadas: number;
  alertas_qms: number;
  panol_pendientes: number;
  bultos_totales: number;
  bultos_cargados: number;
  bultos_pendientes: number;
  subflujos: SubflujoOT[];
  retraso: {
    estado: EstadoRetrasoOrden;
    vencida: boolean;
    dias_restantes: number | null;
  };
  bloqueos: string[];
}

export interface TpmAlertaEncargado {
  id: number;
  nombre_maquina: string;
  nombre_sector: string;
  pct_uso: number;
  estado: Extract<EstadoTPM, 'advertencia' | 'critico'>;
}

export interface EstadisticasEncargado {
  etapas_abiertas: number;
  etapas_excedidas: number;
  ots_por_estado: {
    'En Cola': number;
    'En Producción': number;
    Detenido: number;
    'Lista para Despacho': number;
  };
  horas_hombre_mes: number;
  qms_abiertas: number;
  tpm: {
    advertencias: number;
    criticas: number;
    maquinas: TpmAlertaEncargado[];
  };
}

export interface ResumenEncargadoResponse {
  usuario: UsuarioSesion;
  generado_en: string;
  meta_corte: MetricasObjetivo;
  ordenes_flujo: OrdenFlujoEncargado[];
  estadisticas: EstadisticasEncargado;
  /** Piezas del subproceso Especiales (no archivadas). */
  especiales: PiezaEspecial[];
  /** Piezas del subproceso Lustre (no archivadas). */
  lustres: PiezaLustre[];
  /** Desglose de piezas por OT activa: subprocesos, listas y pendientes. */
  piezas_por_ot: PiezasPorOT[];
  /** Operarios del sector Especiales para asignar responsable. */
  operarios_especiales: Operario[];
  /** Operarios del sector Lustre para asignar responsable. */
  operarios_lustre: Operario[];
}

/* ------------------------------------------------------------------ */
/* Respuestas de catálogos                                             */
/* ------------------------------------------------------------------ */

export interface SectoresResponse {
  total: number;
  incluye_inactivos: boolean;
  sectores: Sector[];
}

export interface OperariosResponse {
  total: number;
  operarios: Operario[];
}

/* ------------------------------------------------------------------ */
/* Fichaje (terminal)                                                  */
/* ------------------------------------------------------------------ */

export interface IniciarEtapaPayload {
  ot_id: number;
  sector_id: number;
  operario_nombre: string;
}

export interface IniciarEtapaResponse {
  registro: RegistroTiempo;
}

/* ------------------------------------------------------------------ */
/* Configuración de planta                                             */
/* ------------------------------------------------------------------ */

/** Destino del escaneo QR impreso en la hoja de ruta. */
export type DestinoQR = '/terminal' | '/admin/oficina-tecnica/despiece';

/** Qué hacer cuando dos etapas de la misma OT quedan abiertas a la vez. */
export type PoliticaEtapaConcurrente = 'permitir_con_aviso' | 'bloquear';

/** Acción automática cuando QMS registra una no conformidad. */
export type AccionNCQms = 'alertar' | 'pausar_y_detener';

/** Densidad de objetivos táctiles usada por la terminal de planta. */
export type DensidadTactil = 'compacta' | 'comoda' | 'amplia';

export interface ConfiguracionPlanta {
  nombre_planta: string;
  zona_horaria: string;
  leyenda_hoja_ruta: string;
  destino_qr: DestinoQR;
  umbral_alerta_default_minutos: number;
  politica_etapa_concurrente: PoliticaEtapaConcurrente;
  autocerrar_ot: boolean;
  accion_nc_qms: AccionNCQms;
  /** Porcentaje de uso del intervalo TPM a partir del cual se advierte. */
  tpm_umbral_advertencia_pct: number;
  /* Tanda 3 · Despiece, pañol y logística */
  placa_ancho_estandar_mm: number;
  placa_alto_estandar_mm: number;
  desperdicio_placa_pct: number;
  /** Bloquea Colocación de Herrajes hasta que el pañol entregue todo. */
  exigir_panol_antes_herrajes: boolean;
  /** Exige bultos cargados y sin NC abiertas para marcar la OT Entregada. */
  exigir_bultos_y_nc_para_entregado: boolean;
  /* Tanda 3 · Apariencia, terminal e impresión */
  densidad_tactil: DensidadTactil;
  auto_refresco_segundos: number;
  etiqueta_ancho_mm: number;
  etiqueta_alto_mm: number;
  copias_hoja_ruta: number;
  actualizado_por: string | null;
  fecha_actualizacion: string | null;
}

export interface PermisosConfiguracion {
  /** Administrador: identidad de planta y parámetros operativos. */
  planta: boolean;
  /** Administrador o encargado: flujo, terminal y QMS. */
  flujo: boolean;
  /** Administrador: alta/edición de usuarios. */
  usuarios: boolean;
  /** Administrador: sesiones activas y cierre remoto. */
  sesiones: boolean;
  /** Administrador o encargado: catálogos operativos y umbral TPM. */
  catalogos: boolean;
  /** Administrador: auditoría, diagnóstico y exportación. */
  auditoria: boolean;
}

export interface ConfiguracionResponse {
  configuracion: ConfiguracionPlanta;
  /** `false` si la migración todavía no creó la fila por defecto. */
  persistido: boolean;
  permisos: PermisosConfiguracion;
}

/* ------------------------------------------------------------------ */
/* Tanda 2 · Catálogos operativos                                     */
/* ------------------------------------------------------------------ */

export type TipoCatalogoOperativo = 'motivo_pausa' | 'tipo_falla_qms';

export interface CatalogoOperativo {
  id: number;
  tipo: TipoCatalogoOperativo;
  nombre: string;
  activo: boolean;
  /** Sólo para motivos de pausa: cuenta como reproceso/FTT. */
  aplica_reproceso: boolean;
  orden: number;
  fecha_creacion: string | null;
  fecha_actualizacion: string | null;
}

export interface CatalogosResponse {
  catalogos: CatalogoOperativo[];
  persistido: boolean;
}

/* ------------------------------------------------------------------ */
/* Tanda 2 · Usuarios y sesiones                                      */
/* ------------------------------------------------------------------ */

export interface UsuarioAdmin {
  id: number;
  usuario: string;
  nombre: string;
  email: string | null;
  telefono_whatsapp: string | null;
  rol: RolUsuario;
  activo: boolean;
  ultimo_acceso: string | null;
  bloqueado_hasta: string | null;
  fecha_creacion: string;
}

export interface UsuariosAdminResponse {
  usuarios: UsuarioAdmin[];
  total: number;
}

export interface SesionAdmin {
  id: number;
  usuario_id: number;
  usuario: string;
  nombre: string;
  rol: RolUsuario;
  ip: string | null;
  user_agent: string | null;
  creada_en: string;
  expira_en: string;
  cerrada_en: string | null;
  vigente: boolean;
}

export interface SesionesAdminResponse {
  sesiones: SesionAdmin[];
  resumen: {
    activas: number;
    expiradas: number;
    cerradas: number;
  };
}

/* ------------------------------------------------------------------ */
/* Tanda 3 · Apariencia, auditoría y estado del sistema               */
/* ------------------------------------------------------------------ */

export interface AparienciaPlanta {
  densidad_tactil: DensidadTactil;
  auto_refresco_segundos: number;
}

export interface EventoAuditoria {
  id: number;
  usuario_id: number | null;
  usuario: string | null;
  entidad: string;
  entidad_id: number | null;
  accion: string;
  detalle: Record<string, unknown> | null;
  creado_en: string;
}

export interface EstadoBaseDatos {
  conectada: boolean;
  latencia_ms: number | null;
  error: string | null;
}

export interface EstadoSistema {
  base_datos: EstadoBaseDatos;
  entorno: {
    node: string;
    entorno: string;
    region: string;
    uptime_segundos: number;
    fecha_servidor: string;
  };
  tablas: {
    ordenes_trabajo: number | null;
    no_conformidades: number | null;
    usuarios: number | null;
    sesiones: number | null;
    audit_logs: number | null;
  };
  exportacion: {
    formatos: string[];
    ruta: string;
    eventos_disponibles: number;
  };
}

export interface AuditoriaResponse {
  eventos: EventoAuditoria[];
  persistido: boolean;
  sistema: EstadoSistema;
}

/* ------------------------------------------------------------------ */
/* Muro y Control de Calidad · Especiales                              */
/* ------------------------------------------------------------------ */

export type LineaMuro = 'Cocinas' | 'Placares';

export type EstadoMuro = 'Pendiente' | 'En Proceso' | 'Completado';

export type TipoLustreMuro = 'Ninguno' | 'Laqueado' | 'Enchapado';

export type EnchapadoOrigenMuro = 'Fabrica' | 'Tercerizado';

export type MotivoReprocesoMuro =
  | 'No se corto'
  | 'Se uso para otro cliente'
  | 'Danada'
  | 'Error medida'
  | 'Tercerizado';

export type EstadoReprocesoMuro = 'Abierto' | 'En Reposicion' | 'Resuelto';

/** Claves estables de las máquinas del sector Especiales. */
export type ClaveEtapaMuro =
  | 'sierra_garlopa'
  | 'cepillo'
  | 'escuadradora'
  | 'tupi'
  | 'pantografo'
  | 'lijado'
  | 'armado'
  | 'pegado';

export interface EtapaMuro {
  id: number;
  item_id: number;
  etapa: ClaveEtapaMuro;
  etapa_nombre: string;
  aplicada: boolean;
  completada: boolean;
  fecha_inicio: string | null;
  fecha_fin: string | null;
  fecha_real: string | null;
  operario_id: number | null;
  operario_nombre: string | null;
  observacion: string | null;
}

export interface ItemMuroEspecial {
  id: number;
  ot_id: number | null;
  numero_ot: string | null;
  ot_cliente: string | null;
  cliente_nombre: string;
  linea: LineaMuro;
  /** Fecha YYYY-MM-DD. */
  fecha_ingreso_especiales: string;
  fecha_limite_entrega: string | null;
  fecha_real_entrega: string | null;
  tipo_pieza: string;
  cantidad: number;
  detalles: string | null;
  medidas: string | null;
  especificaciones: string | null;
  lleva_lustre: boolean;
  tipo_lustre: TipoLustreMuro;
  lleva_led: boolean;
  detalle_led: string | null;
  enchapado_origen: EnchapadoOrigenMuro;
  enchapador_nombre: string | null;
  estado_muro: EstadoMuro;
  encargado_id: number | null;
  encargado_nombre: string | null;
  operario_responsable_id: number | null;
  operario_responsable_nombre: string | null;
  activo: boolean;
  etapas: EtapaMuro[];
  etapas_aplicadas: number;
  etapas_completadas: number;
  creado_en: string;
  actualizado_en: string;
}

export interface ReprocesoMuro {
  id: number;
  item_id: number | null;
  ot_id: number | null;
  numero_ot: string | null;
  cliente_nombre: string | null;
  pieza_afectada: string;
  cantidad_afectada: number;
  motivo: MotivoReprocesoMuro;
  detalle_motivo: string | null;
  estado_resolucion: EstadoReprocesoMuro;
  fecha_registro: string;
  fecha_resolucion: string | null;
  creado_en: string;
  actualizado_en: string;
}

export interface SeguridadMuro {
  id: number;
  sector_nombre: string;
  dias_sin_accidentes: number;
  fecha_inicio_racha: string | null;
  ultimo_incidente_fecha: string | null;
  maquinas_riesgo: string | null;
  notas_seguridad: string | null;
  actualizado_por: string | null;
  fecha_actualizacion: string;
}

export interface MuroEspecialesResumen {
  total: number;
  pendientes: number;
  en_proceso: number;
  completados: number;
  con_lustre: number;
  con_led: number;
  vencidos: number;
  reprocesos_abiertos: number;
}

export interface OperarioMuroResumen {
  id: number;
  nombre: string;
  es_encargado: boolean;
}

export interface OrdenMuroResumen {
  id: number;
  numero_ot: string;
  cliente: string;
  linea_area: LineaOT;
}

export interface MuroEspecialesResponse {
  total: number;
  items: ItemMuroEspecial[];
  reprocesos: ReprocesoMuro[];
  seguridad: SeguridadMuro | null;
  resumen: MuroEspecialesResumen;
  operarios: OperarioMuroResumen[];
  ordenes: OrdenMuroResumen[];
  filtros: {
    linea: LineaMuro | null;
    estado: EstadoMuro | null;
    lleva_lustre: boolean | null;
    tipo_lustre: TipoLustreMuro | null;
    lleva_led: boolean | null;
    enchapado_origen: EnchapadoOrigenMuro | null;
    ot: string | null;
    q: string | null;
  };
  generado_en: string;
}
