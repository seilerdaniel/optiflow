/**
 * Dominio puro del Muro de Especiales.
 *
 * No toca base de datos ni Next.js: normaliza y valida los payloads de la API
 * para que las rutas y la UI compartan exactamente las mismas reglas.
 */

import type {
  ClaveEtapaMuro,
  EnchapadoOrigenMuro,
  EstadoMuro,
  EstadoReprocesoMuro,
  LineaMuro,
  MotivoReprocesoMuro,
  TipoLustreMuro,
} from '@/types/optiflow';

export const LINEAS_MURO: readonly LineaMuro[] = ['Cocinas', 'Placares'];

export const ESTADOS_MURO: readonly EstadoMuro[] = ['Pendiente', 'En Proceso', 'Completado'];

export const TIPOS_LUSTRE_MURO: readonly TipoLustreMuro[] = ['Ninguno', 'Laqueado', 'Enchapado'];

export const ORIGENES_ENCHAPADO_MURO: readonly EnchapadoOrigenMuro[] = [
  'Fabrica',
  'Tercerizado',
];

export const MOTIVOS_REPROCESO_MURO: readonly MotivoReprocesoMuro[] = [
  'No se corto',
  'Se uso para otro cliente',
  'Danada',
  'Error medida',
  'Tercerizado',
];

export const ESTADOS_REPROCESO_MURO: readonly EstadoReprocesoMuro[] = [
  'Abierto',
  'En Reposicion',
  'Resuelto',
];

export interface DefinicionEtapaMuro {
  clave: ClaveEtapaMuro;
  nombre: string;
}

export const ETAPAS_MURO: readonly DefinicionEtapaMuro[] = [
  { clave: 'sierra_garlopa', nombre: 'Sierra Garlopa' },
  { clave: 'cepillo', nombre: 'Cepillo' },
  { clave: 'escuadradora', nombre: 'Escuadradora' },
  { clave: 'tupi', nombre: 'Tupí' },
  { clave: 'pantografo', nombre: 'Pantógrafo' },
  { clave: 'lijado', nombre: 'Lijado' },
  { clave: 'armado', nombre: 'Armado' },
  { clave: 'pegado', nombre: 'Pegado' },
];

export const ETAPAS_MURO_POR_CLAVE = new Map(ETAPAS_MURO.map((etapa) => [etapa.clave, etapa]));

const FORMATO_FECHA = /^\d{4}-\d{2}-\d{2}$/;
const CAMPOS_ITEM = new Set([
  'ot_id',
  'numero_ot',
  'ot_cliente',
  'cliente_nombre',
  'linea',
  'fecha_ingreso_especiales',
  'fecha_limite_entrega',
  'fecha_real_entrega',
  'tipo_pieza',
  'cantidad',
  'detalles',
  'medidas',
  'especificaciones',
  'lleva_lustre',
  'tipo_lustre',
  'lleva_led',
  'detalle_led',
  'enchapado_origen',
  'enchapador_nombre',
  'estado_muro',
  'encargado_id',
  'operario_responsable_id',
  'etapas',
]);
const CAMPOS_REPROCESO = new Set([
  'item_id',
  'ot_id',
  'numero_ot',
  'cliente_nombre',
  'pieza_afectada',
  'cantidad_afectada',
  'motivo',
  'detalle_motivo',
  'estado_resolucion',
  'fecha_registro',
  'fecha_resolucion',
]);
const CAMPOS_SEGURIDAD = new Set([
  'dias_sin_accidentes',
  'fecha_inicio_racha',
  'ultimo_incidente_fecha',
  'maquinas_riesgo',
  'notas_seguridad',
]);

export interface EtapaMuroEntrada {
  etapa: ClaveEtapaMuro;
  aplicada: boolean;
  completada: boolean;
  fechaInicio: string | null;
  fechaFin: string | null;
  fechaReal: string | null;
  operarioId: number | null;
  observacion: string | null;
}

export interface DatosItemMuro {
  otId: number | null;
  numeroOt: string | null;
  otCliente: string | null;
  clienteNombre: string;
  linea: LineaMuro;
  fechaIngresoEspeciales: string;
  fechaLimiteEntrega: string | null;
  fechaRealEntrega: string | null;
  tipoPieza: string;
  cantidad: number;
  detalles: string | null;
  medidas: string | null;
  especificaciones: string | null;
  llevaLustre: boolean;
  tipoLustre: TipoLustreMuro;
  llevaLed: boolean;
  detalleLed: string | null;
  enchapadoOrigen: EnchapadoOrigenMuro;
  enchapadorNombre: string | null;
  estadoMuro: EstadoMuro;
  encargadoId: number | null;
  operarioResponsableId: number | null;
  etapas?: EtapaMuroEntrada[];
}

export interface DatosReprocesoMuro {
  itemId: number | null;
  otId: number | null;
  numeroOt: string | null;
  clienteNombre: string | null;
  piezaAfectada: string;
  cantidadAfectada: number;
  motivo: MotivoReprocesoMuro;
  detalleMotivo: string | null;
  estadoResolucion: EstadoReprocesoMuro;
  fechaRegistro: string;
  fechaResolucion: string | null;
}

export interface DatosSeguridadMuro {
  diasSinAccidentes?: number;
  fechaInicioRacha?: string | null;
  ultimoIncidenteFecha?: string | null;
  maquinasRiesgo?: string | null;
  notasSeguridad?: string | null;
}

export type ResultadoValidacion<T> =
  | { ok: true; datos: T; campos: string[] }
  | { ok: false; error: string };

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function normalizarComparable(valor: string): string {
  return valor
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ');
}

/**
 * Normaliza contra un catálogo cerrado. Acepta mayúsculas, acentos y guiones:
 * "en_proceso" → "En Proceso", "dañada" → "Danada".
 */
export function normalizarOpcion<T extends string>(
  valor: unknown,
  opciones: readonly T[],
): T | null {
  if (typeof valor !== 'string') return null;
  const buscado = normalizarComparable(valor);
  if (!buscado) return null;
  return opciones.find((opcion) => normalizarComparable(opcion) === buscado) ?? null;
}

export function normalizarLineaMuro(valor: unknown): LineaMuro | null {
  return normalizarOpcion(valor, LINEAS_MURO);
}

export function normalizarEstadoMuro(valor: unknown): EstadoMuro | null {
  return normalizarOpcion(valor, ESTADOS_MURO);
}

export function normalizarTipoLustreMuro(valor: unknown): TipoLustreMuro | null {
  return normalizarOpcion(valor, TIPOS_LUSTRE_MURO);
}

export function normalizarEnchapadoMuro(valor: unknown): EnchapadoOrigenMuro | null {
  return normalizarOpcion(valor, ORIGENES_ENCHAPADO_MURO);
}

export function normalizarMotivoReprocesoMuro(valor: unknown): MotivoReprocesoMuro | null {
  return normalizarOpcion(valor, MOTIVOS_REPROCESO_MURO);
}

export function normalizarEstadoReprocesoMuro(valor: unknown): EstadoReprocesoMuro | null {
  return normalizarOpcion(valor, ESTADOS_REPROCESO_MURO);
}

/** Acepta la clave técnica o el nombre visible de la máquina. */
export function normalizarEtapaMuro(valor: unknown): ClaveEtapaMuro | null {
  if (typeof valor !== 'string') return null;
  const buscado = normalizarComparable(valor).replace(/\s+/g, '_');
  if (ETAPAS_MURO_POR_CLAVE.has(buscado as ClaveEtapaMuro)) {
    return buscado as ClaveEtapaMuro;
  }
  const visible = ETAPAS_MURO.find(
    (etapa) => normalizarComparable(etapa.nombre) === normalizarComparable(valor),
  );
  return visible?.clave ?? null;
}

export function esFechaISOValida(valor: unknown): valor is string {
  if (typeof valor !== 'string') return false;
  const texto = valor.trim();
  if (!FORMATO_FECHA.test(texto)) return false;
  const [anio, mes, dia] = texto.split('-').map(Number);
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  return (
    fecha.getUTCFullYear() === anio &&
    fecha.getUTCMonth() === mes - 1 &&
    fecha.getUTCDate() === dia
  );
}

/** Devuelve la fecha normalizada; `null` si viene vacía y `undefined` si es inválida. */
export function leerFecha(valor: unknown): string | null | undefined {
  if (valor === null || valor === undefined) return null;
  if (typeof valor !== 'string') return undefined;
  const texto = valor.trim();
  if (!texto) return null;
  return esFechaISOValida(texto) ? texto : undefined;
}

function leerTexto(valor: unknown, max: number): string | null {
  if (typeof valor !== 'string') return null;
  const texto = valor.trim();
  if (!texto) return null;
  return texto.slice(0, max);
}

function leerBooleano(valor: unknown): boolean | undefined {
  if (typeof valor === 'boolean') return valor;
  if (valor === 'true') return true;
  if (valor === 'false') return false;
  return undefined;
}

function leerId(valor: unknown): number | null | undefined {
  if (valor === null || valor === undefined || valor === '') return null;
  if (typeof valor === 'number') {
    return Number.isSafeInteger(valor) && valor > 0 ? valor : undefined;
  }
  if (typeof valor === 'string' && /^\d+$/.test(valor.trim())) {
    const numero = Number(valor.trim());
    return Number.isSafeInteger(numero) && numero > 0 ? numero : undefined;
  }
  return undefined;
}

function leerEntero(valor: unknown, minimo: number, maximo: number): number | undefined {
  if (typeof valor !== 'number' && typeof valor !== 'string') return undefined;
  if (typeof valor === 'string' && !/^-?\d+$/.test(valor.trim())) return undefined;
  const numero = Number(valor);
  if (!Number.isSafeInteger(numero)) return undefined;
  if (numero < minimo || numero > maximo) return undefined;
  return numero;
}

/** `true` para una cadena de fecha de hoy, útil como valor por defecto. */
export function hoyISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export function calcularDiasSinAccidentes(
  fecha: string | null | undefined,
  hoy: Date = new Date(),
): number {
  if (!fecha || !esFechaISOValida(fecha)) return 0;
  const [anio, mes, dia] = fecha.split('-').map(Number);
  const incidente = Date.UTC(anio, mes - 1, dia);
  const base = Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  return Math.max(0, Math.round((base - incidente) / 86_400_000));
}

export function etapasMuroPorDefecto(): EtapaMuroEntrada[] {
  return ETAPAS_MURO.map((etapa) => ({
    etapa: etapa.clave,
    aplicada: false,
    completada: false,
    fechaInicio: null,
    fechaFin: null,
    fechaReal: null,
    operarioId: null,
    observacion: null,
  }));
}

/**
 * Sanitiza el array de etapas. Descarta claves desconocidas, deduplica por
 * máquina y nunca lanza.
 */
export function normalizarEtapasMuro(input: unknown): EtapaMuroEntrada[] {
  if (!Array.isArray(input)) return [];

  const resultado = new Map<ClaveEtapaMuro, EtapaMuroEntrada>();
  for (const raw of input) {
    if (!esObjeto(raw)) continue;
    const etapa = normalizarEtapaMuro(raw.etapa ?? raw.clave);
    if (!etapa) continue;

    const completada = leerBooleano(raw.completada) ?? false;
    const aplicada = leerBooleano(raw.aplicada) ?? completada;
    const fechaInicio = leerFecha(raw.fecha_inicio ?? raw.fechaInicio ?? raw.inicio);
    const fechaFin = leerFecha(raw.fecha_fin ?? raw.fechaFin ?? raw.fin);
    const fechaReal = leerFecha(raw.fecha_real ?? raw.fechaReal);
    const operarioId = leerId(raw.operario_id ?? raw.operarioId);
    const observacion = leerTexto(raw.observacion, 2000);

    if (
      fechaInicio === undefined ||
      fechaFin === undefined ||
      fechaReal === undefined ||
      operarioId === undefined
    ) {
      continue;
    }

    const previo = resultado.get(etapa);
    if (previo) {
      // Varias filas de la misma máquina se fusionan en lugar de pisarse: una
      // fila parcial posterior nunca debe borrar una fecha o un "completada".
      resultado.set(etapa, {
        etapa,
        aplicada: previo.aplicada || aplicada || completada,
        completada: previo.completada || completada,
        fechaInicio: fechaInicio ?? previo.fechaInicio,
        fechaFin: fechaFin ?? previo.fechaFin,
        fechaReal: fechaReal ?? previo.fechaReal,
        operarioId: operarioId ?? previo.operarioId,
        observacion: observacion ?? previo.observacion,
      });
    } else {
      resultado.set(etapa, {
        etapa,
        aplicada: aplicada || completada,
        completada,
        fechaInicio,
        fechaFin,
        fechaReal,
        operarioId,
        observacion,
      });
    }
  }

  return Array.from(resultado.values());
}

export function validarItemMuro(
  body: unknown,
  modo: 'crear' | 'editar',
): ResultadoValidacion<DatosItemMuro> {
  if (!esObjeto(body)) {
    return { ok: false, error: 'JSON inválido.' };
  }

  const campos = Object.keys(body).filter((campo) => CAMPOS_ITEM.has(campo));
  if (modo === 'editar' && campos.length === 0) {
    return { ok: false, error: 'No se envió ningún campo editable del ítem.' };
  }

  const datos: DatosItemMuro = {
    otId: null,
    numeroOt: null,
    otCliente: null,
    clienteNombre: '',
    linea: 'Placares',
    fechaIngresoEspeciales: hoyISO(),
    fechaLimiteEntrega: null,
    fechaRealEntrega: null,
    tipoPieza: '',
    cantidad: 1,
    detalles: null,
    medidas: null,
    especificaciones: null,
    llevaLustre: false,
    tipoLustre: 'Ninguno',
    llevaLed: false,
    detalleLed: null,
    enchapadoOrigen: 'Fabrica',
    enchapadorNombre: null,
    estadoMuro: 'Pendiente',
    encargadoId: null,
    operarioResponsableId: null,
  };

  for (const campo of campos) {
    const valor = body[campo];

    switch (campo) {
      case 'ot_id': {
        const id = leerId(valor);
        if (id === undefined) return { ok: false, error: 'OT inválida.' };
        datos.otId = id;
        break;
      }
      case 'numero_ot':
        datos.numeroOt = leerTexto(valor, 60);
        break;
      case 'ot_cliente':
        datos.otCliente = leerTexto(valor, 60);
        break;
      case 'cliente_nombre':
        datos.clienteNombre = leerTexto(valor, 160) ?? '';
        break;
      case 'linea': {
        if (valor === null || valor === '') {
          datos.linea = 'Placares';
          break;
        }
        const linea = normalizarLineaMuro(valor);
        if (!linea) return { ok: false, error: 'Línea inválida. Usá Cocinas o Placares.' };
        datos.linea = linea;
        break;
      }
      case 'fecha_ingreso_especiales': {
        const fecha = leerFecha(valor);
        if (fecha === undefined) return { ok: false, error: 'Fecha de ingreso inválida.' };
        datos.fechaIngresoEspeciales = fecha ?? hoyISO();
        break;
      }
      case 'fecha_limite_entrega': {
        const fecha = leerFecha(valor);
        if (fecha === undefined) return { ok: false, error: 'Fecha límite inválida.' };
        datos.fechaLimiteEntrega = fecha;
        break;
      }
      case 'fecha_real_entrega': {
        const fecha = leerFecha(valor);
        if (fecha === undefined) return { ok: false, error: 'Fecha real de entrega inválida.' };
        datos.fechaRealEntrega = fecha;
        break;
      }
      case 'tipo_pieza':
        datos.tipoPieza = leerTexto(valor, 160) ?? '';
        break;
      case 'cantidad': {
        const cantidad = leerEntero(valor, 1, 100_000);
        if (cantidad === undefined) {
          return { ok: false, error: 'Cantidad inválida: debe ser un entero mayor a cero.' };
        }
        datos.cantidad = cantidad;
        break;
      }
      case 'detalles':
        datos.detalles = leerTexto(valor, 4000);
        break;
      case 'medidas':
        datos.medidas = leerTexto(valor, 160);
        break;
      case 'especificaciones':
        datos.especificaciones = leerTexto(valor, 4000);
        break;
      case 'lleva_lustre': {
        const lleva = leerBooleano(valor);
        if (lleva === undefined) return { ok: false, error: 'Valor de lustre inválido.' };
        datos.llevaLustre = lleva;
        break;
      }
      case 'tipo_lustre': {
        if (valor === null || valor === '') {
          datos.tipoLustre = 'Ninguno';
          break;
        }
        const tipo = normalizarTipoLustreMuro(valor);
        if (!tipo) {
          return {
            ok: false,
            error: 'Tipo de lustre inválido. Usá Ninguno, Laqueado o Enchapado.',
          };
        }
        datos.tipoLustre = tipo;
        break;
      }
      case 'lleva_led': {
        const lleva = leerBooleano(valor);
        if (lleva === undefined) return { ok: false, error: 'Valor de LED inválido.' };
        datos.llevaLed = lleva;
        break;
      }
      case 'detalle_led':
        datos.detalleLed = leerTexto(valor, 200);
        break;
      case 'enchapado_origen': {
        if (valor === null || valor === '') {
          datos.enchapadoOrigen = 'Fabrica';
          break;
        }
        const origen = normalizarEnchapadoMuro(valor);
        if (!origen) {
          return { ok: false, error: 'Origen de enchapado inválido. Usá Fabrica o Tercerizado.' };
        }
        datos.enchapadoOrigen = origen;
        break;
      }
      case 'enchapador_nombre':
        datos.enchapadorNombre = leerTexto(valor, 120);
        break;
      case 'estado_muro': {
        const estado = normalizarEstadoMuro(valor);
        if (!estado) {
          return {
            ok: false,
            error: 'Estado inválido. Usá Pendiente, En Proceso o Completado.',
          };
        }
        datos.estadoMuro = estado;
        break;
      }
      case 'encargado_id': {
        const id = leerId(valor);
        if (id === undefined) return { ok: false, error: 'Encargado inválido.' };
        datos.encargadoId = id;
        break;
      }
      case 'operario_responsable_id': {
        const id = leerId(valor);
        if (id === undefined) return { ok: false, error: 'Operario responsable inválido.' };
        datos.operarioResponsableId = id;
        break;
      }
      case 'etapas':
        datos.etapas = normalizarEtapasMuro(valor);
        break;
      default:
        break;
    }
  }

  if (modo === 'crear') {
    const tieneCliente = datos.clienteNombre.trim().length > 0;
    const tieneOt = datos.numeroOt !== null || datos.otId !== null;
    if (!tieneCliente && !tieneOt) {
      return { ok: false, error: 'El cliente o el N° de OT son obligatorios.' };
    }
    if (!datos.tipoPieza.trim()) {
      return { ok: false, error: 'El tipo/nombre de la pieza es obligatorio.' };
    }
  }

  // Coherencia Lustre: un tipo no-Ninguno implica que lleva lustre; sin lustre
  // explícito, el tipo vuelve a Ninguno.
  const tipoExplicitoNoNinguno =
    campos.includes('tipo_lustre') && datos.tipoLustre !== 'Ninguno';
  if (tipoExplicitoNoNinguno) {
    datos.llevaLustre = true;
  } else if (campos.includes('lleva_lustre') && !datos.llevaLustre) {
    datos.tipoLustre = 'Ninguno';
  }

  // LED sin detalle no conserva un detalle viejo.
  if (campos.includes('lleva_led') && !datos.llevaLed) {
    datos.detalleLed = null;
  }

  return { ok: true, datos, campos };
}

export function validarReprocesoMuro(
  body: unknown,
  modo: 'crear' | 'editar',
): ResultadoValidacion<DatosReprocesoMuro> {
  if (!esObjeto(body)) {
    return { ok: false, error: 'JSON inválido.' };
  }

  const campos = Object.keys(body).filter((campo) => CAMPOS_REPROCESO.has(campo));
  if (modo === 'editar' && campos.length === 0) {
    return { ok: false, error: 'No se envió ningún campo editable del reproceso.' };
  }

  const datos: DatosReprocesoMuro = {
    itemId: null,
    otId: null,
    numeroOt: null,
    clienteNombre: null,
    piezaAfectada: '',
    cantidadAfectada: 1,
    motivo: 'No se corto',
    detalleMotivo: null,
    estadoResolucion: 'Abierto',
    fechaRegistro: hoyISO(),
    fechaResolucion: null,
  };

  let motivoPresente = false;

  for (const campo of campos) {
    const valor = body[campo];

    switch (campo) {
      case 'item_id': {
        const id = leerId(valor);
        if (id === undefined) return { ok: false, error: 'Ítem del muro inválido.' };
        datos.itemId = id;
        break;
      }
      case 'ot_id': {
        const id = leerId(valor);
        if (id === undefined) return { ok: false, error: 'OT inválida.' };
        datos.otId = id;
        break;
      }
      case 'numero_ot':
        datos.numeroOt = leerTexto(valor, 60);
        break;
      case 'cliente_nombre':
        datos.clienteNombre = leerTexto(valor, 160);
        break;
      case 'pieza_afectada':
        datos.piezaAfectada = leerTexto(valor, 160) ?? '';
        break;
      case 'cantidad_afectada': {
        const cantidad = leerEntero(valor, 1, 100_000);
        if (cantidad === undefined) {
          return { ok: false, error: 'Cantidad afectada inválida.' };
        }
        datos.cantidadAfectada = cantidad;
        break;
      }
      case 'motivo': {
        const motivo = normalizarMotivoReprocesoMuro(valor);
        if (!motivo) {
          return {
            ok: false,
            error:
              'Motivo inválido. Usá: No se corto, Se uso para otro cliente, Danada, Error medida o Tercerizado.',
          };
        }
        datos.motivo = motivo;
        motivoPresente = true;
        break;
      }
      case 'detalle_motivo':
        datos.detalleMotivo = leerTexto(valor, 2000);
        break;
      case 'estado_resolucion': {
        const estado = normalizarEstadoReprocesoMuro(valor);
        if (!estado) {
          return {
            ok: false,
            error: 'Estado inválido. Usá Abierto, En Reposicion o Resuelto.',
          };
        }
        datos.estadoResolucion = estado;
        break;
      }
      case 'fecha_registro': {
        const fecha = leerFecha(valor);
        if (fecha === undefined) return { ok: false, error: 'Fecha de registro inválida.' };
        datos.fechaRegistro = fecha ?? hoyISO();
        break;
      }
      case 'fecha_resolucion': {
        const fecha = leerFecha(valor);
        if (fecha === undefined) return { ok: false, error: 'Fecha de resolución inválida.' };
        datos.fechaResolucion = fecha;
        break;
      }
      default:
        break;
    }
  }

  if (modo === 'crear') {
    if (!datos.piezaAfectada.trim() && datos.itemId === null) {
      return { ok: false, error: 'La pieza afectada es obligatoria.' };
    }
    if (!motivoPresente) {
      return { ok: false, error: 'El motivo del reproceso es obligatorio.' };
    }
    if (datos.estadoResolucion === 'Resuelto' && !datos.fechaResolucion) {
      datos.fechaResolucion = hoyISO();
    }
  }

  if (datos.estadoResolucion === 'Resuelto' && !datos.fechaResolucion && !campos.includes('fecha_resolucion')) {
    datos.fechaResolucion = hoyISO();
  }
  if (datos.estadoResolucion !== 'Resuelto' && campos.includes('estado_resolucion')) {
    datos.fechaResolucion = null;
  }

  return { ok: true, datos, campos };
}

export function validarSeguridadMuro(body: unknown): ResultadoValidacion<DatosSeguridadMuro> {
  if (!esObjeto(body)) {
    return { ok: false, error: 'JSON inválido.' };
  }

  const campos = Object.keys(body).filter((campo) => CAMPOS_SEGURIDAD.has(campo));
  if (campos.length === 0) {
    return { ok: false, error: 'No se envió ningún campo de seguridad.' };
  }

  const datos: DatosSeguridadMuro = {};

  for (const campo of campos) {
    const valor = body[campo];

    switch (campo) {
      case 'dias_sin_accidentes': {
        const dias = leerEntero(valor, 0, 100_000);
        if (dias === undefined) {
          return { ok: false, error: 'Los días sin accidentes deben ser un entero entre 0 y 100000.' };
        }
        datos.diasSinAccidentes = dias;
        break;
      }
      case 'fecha_inicio_racha': {
        const fecha = leerFecha(valor);
        if (fecha === undefined) return { ok: false, error: 'Fecha de inicio de racha inválida.' };
        datos.fechaInicioRacha = fecha;
        break;
      }
      case 'ultimo_incidente_fecha': {
        const fecha = leerFecha(valor);
        if (fecha === undefined) return { ok: false, error: 'Fecha del último incidente inválida.' };
        datos.ultimoIncidenteFecha = fecha;
        break;
      }
      case 'maquinas_riesgo':
        datos.maquinasRiesgo = leerTexto(valor, 500);
        break;
      case 'notas_seguridad':
        datos.notasSeguridad = leerTexto(valor, 2000);
        break;
      default:
        break;
    }
  }

  // Registrar un incidente reinicia la racha salvo que el cliente envíe
  // explícitamente cuántos días lleva. La fecha del incidente manda.
  if (datos.ultimoIncidenteFecha && datos.diasSinAccidentes === undefined) {
    datos.diasSinAccidentes = calcularDiasSinAccidentes(datos.ultimoIncidenteFecha);
    if (!campos.includes('fecha_inicio_racha')) {
      datos.fechaInicioRacha = datos.ultimoIncidenteFecha;
    }
  }

  return { ok: true, datos, campos };
}
