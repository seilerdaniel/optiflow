import type { EstadoNoConformidad } from '@/types/optiflow';

/**
 * Reglas puras de QMS (Calidad).
 *
 * Sin acceso a base de datos para poder testear el contrato de los endpoints
 * (`400`, filtros y estados) de forma aislada.
 */

export const ESTADOS_NC: readonly EstadoNoConformidad[] = [
  'Pendiente',
  'En Reproceso',
  'Resuelto',
  'Descartado',
];

/** Estados que puede fijar una resolución/actualización de NC. */
export const ESTADOS_NC_RESOLUBLES: readonly EstadoNoConformidad[] = [
  'En Reproceso',
  'Resuelto',
  'Descartado',
];

export const MAX_FOTO_BYTES_APROX = 3_000_000;
const FORMATO_FECHA = /^\d{4}-\d{2}-\d{2}$/;
const DATA_URI_IMAGEN = /^data:image\/(png|jpe?g|webp|gif);base64,[a-z0-9+/=\s]+$/i;
const URL_HTTP = /^https?:\/\/\S+$/i;

export interface CreacionNC {
  otId: number;
  sectorId: number;
  operarioResponsable: string | null;
  encargadoReporta: string;
  tipoFalla: string;
  observacion: string | null;
  fotoUrl: string | null;
}

export interface ResolucionNC {
  id: number;
  estado: EstadoNoConformidad;
  accionCorrectiva: string | null;
}

export type ResultadoValidacion<T> =
  | { ok: true; datos: T }
  | { ok: false; error: string; status: number };

function texto(valor: unknown, maxLen: number): string | null {
  if (typeof valor !== 'string') return null;
  const limpio = valor.trim();
  if (!limpio) return null;
  return limpio.slice(0, maxLen);
}

function enteroPositivo(valor: unknown): number | null {
  if (typeof valor === 'number' && Number.isSafeInteger(valor) && valor > 0) return valor;
  if (typeof valor === 'string' && /^\d+$/.test(valor.trim())) {
    const numero = Number(valor.trim());
    return Number.isSafeInteger(numero) && numero > 0 ? numero : null;
  }
  return null;
}

export function parseIdPositivo(valor: unknown): number | null {
  return enteroPositivo(valor);
}

export function normalizarEstadoNC(valor: unknown): EstadoNoConformidad | null {
  if (typeof valor !== 'string') return null;
  const buscado = valor.trim().toLowerCase();
  return ESTADOS_NC.find((estado) => estado.toLowerCase() === buscado) ?? null;
}

export function esEstadoResuelto(estado: EstadoNoConformidad): boolean {
  return estado === 'Resuelto' || estado === 'Descartado';
}

/** Fecha `YYYY-MM-DD` válida o `null`. No valida calendario, sólo contrato. */
export function validarFechaISO(valor: unknown): string | null {
  if (typeof valor !== 'string') return null;
  const limpio = valor.trim();
  return FORMATO_FECHA.test(limpio) ? limpio : null;
}

/** Límite de listado: entero entre 1 y 300 (default 100). */
export function normalizarLimite(valor: unknown, defecto = 100, maximo = 300): number | null {
  if (valor === null || valor === undefined || valor === '') return defecto;
  const numero =
    typeof valor === 'number'
      ? valor
      : typeof valor === 'string' && /^\d+$/.test(valor.trim())
        ? Number(valor.trim())
        : Number.NaN;
  if (!Number.isInteger(numero) || numero < 1) return null;
  return Math.min(numero, maximo);
}

function validarFoto(valor: unknown): { ok: true; fotoUrl: string | null } | { ok: false; error: string } {
  if (valor === null || valor === undefined || valor === '') {
    return { ok: true, fotoUrl: null };
  }
  if (typeof valor !== 'string') {
    return { ok: false, error: 'La foto debe ser una URL o un data-URI de imagen.' };
  }
  const limpio = valor.trim();
  if (limpio.length > MAX_FOTO_BYTES_APROX) {
    return {
      ok: false,
      error: 'La foto supera el tamaño máximo admitido (aprox. 3 MB).',
    };
  }
  if (!DATA_URI_IMAGEN.test(limpio) && !URL_HTTP.test(limpio)) {
    return {
      ok: false,
      error: 'La foto debe ser una URL http(s) o un data-URI de imagen válido.',
    };
  }
  return { ok: true, fotoUrl: limpio };
}

/** Valida el alta de una No Conformidad. */
export function validarCreacionNC(
  body: Record<string, unknown>,
  encargadoPorDefecto: string,
): ResultadoValidacion<CreacionNC> {
  const otId = enteroPositivo(body.ot_id);
  if (!otId) {
    return { ok: false, error: 'La OT es obligatoria y debe ser un ID válido.', status: 400 };
  }

  const sectorId = enteroPositivo(body.sector_id);
  if (!sectorId) {
    return { ok: false, error: 'El sector es obligatorio y debe ser un ID válido.', status: 400 };
  }

  const tipoFalla = texto(body.tipo_falla, 80);
  if (!tipoFalla) {
    return { ok: false, error: 'El tipo de falla es obligatorio.', status: 400 };
  }

  const encargado = texto(body.encargado_reporta, 120) ?? texto(encargadoPorDefecto, 120);
  if (!encargado) {
    return { ok: false, error: 'El encargado que reporta es obligatorio.', status: 400 };
  }

  const foto = validarFoto(body.foto_url);
  if (!foto.ok) {
    return { ok: false, error: foto.error, status: 400 };
  }

  return {
    ok: true,
    datos: {
      otId,
      sectorId,
      operarioResponsable: texto(body.operario_responsable, 120),
      encargadoReporta: encargado,
      tipoFalla,
      observacion: texto(body.observacion, 2000),
      fotoUrl: foto.fotoUrl,
    },
  };
}

/** Valida la resolución/actualización de una No Conformidad. */
export function validarResolucionNC(
  idRaw: unknown,
  body: Record<string, unknown>,
): ResultadoValidacion<ResolucionNC> {
  const id = enteroPositivo(idRaw);
  if (!id) {
    return { ok: false, error: 'El ID de la no conformidad no es válido.', status: 400 };
  }

  const estado = normalizarEstadoNC(body.estado);
  if (!estado || !ESTADOS_NC_RESOLUBLES.includes(estado)) {
    return {
      ok: false,
      error: 'Estado inválido. Valores permitidos: En Reproceso, Resuelto, Descartado.',
      status: 400,
    };
  }

  return {
    ok: true,
    datos: {
      id,
      estado,
      accionCorrectiva: texto(body.accion_correctiva, 2000),
    },
  };
}
