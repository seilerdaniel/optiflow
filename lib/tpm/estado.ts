import type { EstadoTPM } from '@/types/optiflow';

/**
 * Cálculo y validación pura del módulo TPM (mantenimiento preventivo).
 *
 * El estado depende exclusivamente de horas netas acumuladas, el último
 * service y el intervalo objetivo. Sin acceso a base de datos.
 */

export const UMBRAL_ADVERTENCIA_DEFAULT = 85;

export interface UsoTpm {
  horasAcumuladas: number;
  horasDesdeUltimo: number;
  horasRestantes: number;
  pctUso: number;
  estado: EstadoTPM;
}

export interface DatosMantenimiento {
  maquinaTpmId: number;
  tecnicoOperario: string | null;
  observaciones: string | null;
}

export interface DatosMaquinaTpm {
  id: number | null;
  sectorId: number | null;
  nombreMaquina: string;
  tareaMantenimiento: string;
  intervaloHorasTarget: number;
  activo: boolean;
}

export type ResultadoValidacion<T> =
  | { ok: true; datos: T }
  | { ok: false; error: string; status: number };

export function redondear2(valor: number): number {
  return Math.round(valor * 100) / 100;
}

/** Normaliza el umbral configurado al rango operativo 1..99. */
export function normalizarUmbralAdvertencia(valor: unknown): number {
  if (typeof valor !== 'number' || !Number.isFinite(valor)) {
    return UMBRAL_ADVERTENCIA_DEFAULT;
  }
  const entero = Math.round(valor);
  if (entero < 1) return 1;
  if (entero > 99) return 99;
  return entero;
}

/** `critico` al llegar al 100 %, `advertencia` al umbral configurado. */
export function calcularEstadoTpm(pctUso: number, umbralAdvertencia: number): EstadoTPM {
  const pct = Number.isFinite(pctUso) ? Math.max(0, pctUso) : 0;
  const umbral = normalizarUmbralAdvertencia(umbralAdvertencia);
  if (pct >= 100) return 'critico';
  if (pct >= umbral) return 'advertencia';
  return 'ok';
}

/**
 * Calcula el uso de una máquina. Si el intervalo es inválido (0 o negativo)
 * el porcentaje queda en 0 y la máquina no entra en alerta falsa.
 */
export function calcularUsoTpm(input: {
  horasAcumuladasSector: number;
  horasUltimoMantenimiento: number;
  intervaloHorasTarget: number;
  umbralAdvertencia: number;
}): UsoTpm {
  const acumuladas =
    Number.isFinite(input.horasAcumuladasSector) && input.horasAcumuladasSector > 0
      ? input.horasAcumuladasSector
      : 0;
  const ultimo =
    Number.isFinite(input.horasUltimoMantenimiento) && input.horasUltimoMantenimiento > 0
      ? input.horasUltimoMantenimiento
      : 0;
  const intervalo =
    Number.isFinite(input.intervaloHorasTarget) && input.intervaloHorasTarget > 0
      ? input.intervaloHorasTarget
      : 0;

  const desdeUltimo = Math.max(0, redondear2(acumuladas - ultimo));
  const restantes = intervalo > 0 ? Math.max(0, redondear2(intervalo - desdeUltimo)) : 0;
  const pctUso = intervalo > 0 ? Math.round((desdeUltimo / intervalo) * 100) : 0;

  return {
    horasAcumuladas: redondear2(acumuladas),
    horasDesdeUltimo: desdeUltimo,
    horasRestantes: restantes,
    pctUso,
    estado: calcularEstadoTpm(pctUso, input.umbralAdvertencia),
  };
}

function enteroPositivo(valor: unknown): number | null {
  if (typeof valor === 'number' && Number.isSafeInteger(valor) && valor > 0) return valor;
  if (typeof valor === 'string' && /^\d+$/.test(valor.trim())) {
    const numero = Number(valor.trim());
    return Number.isSafeInteger(numero) && numero > 0 ? numero : null;
  }
  return null;
}

function texto(valor: unknown, maxLen: number): string | null {
  if (typeof valor !== 'string') return null;
  const limpio = valor.trim();
  if (!limpio) return null;
  return limpio.slice(0, maxLen);
}

export function parseIdPositivo(valor: unknown): number | null {
  return enteroPositivo(valor);
}

export function validarMantenimiento(
  body: Record<string, unknown>,
  tecnicoPorDefecto: string,
): ResultadoValidacion<DatosMantenimiento> {
  const maquinaTpmId = enteroPositivo(body.maquina_tpm_id);
  if (!maquinaTpmId) {
    return { ok: false, error: 'La máquina es obligatoria y debe ser un ID válido.', status: 400 };
  }

  const tecnico = texto(body.tecnico_operario, 120) ?? texto(tecnicoPorDefecto, 120);
  if (!tecnico) {
    return { ok: false, error: 'El técnico que registra el service es obligatorio.', status: 400 };
  }

  return {
    ok: true,
    datos: {
      maquinaTpmId,
      tecnicoOperario: tecnico,
      observaciones: texto(body.observaciones, 2000),
    },
  };
}

export function validarMaquinaTpm(
  body: Record<string, unknown>,
  modo: 'crear' | 'editar',
): ResultadoValidacion<DatosMaquinaTpm> {
  const id = modo === 'editar' ? enteroPositivo(body.id) : null;
  if (modo === 'editar' && !id) {
    return { ok: false, error: 'El ID de la máquina no es válido.', status: 400 };
  }

  let sectorId: number | null = null;
  if (modo === 'crear') {
    sectorId = enteroPositivo(body.sector_id);
    if (!sectorId) {
      return { ok: false, error: 'El sector es obligatorio y debe ser un ID válido.', status: 400 };
    }
  }

  const nombreMaquina = texto(body.nombre_maquina, 120);
  if (!nombreMaquina) {
    return { ok: false, error: 'El nombre de la máquina es obligatorio.', status: 400 };
  }

  const tareaMantenimiento = texto(body.tarea_mantenimiento, 2000);
  if (!tareaMantenimiento) {
    return { ok: false, error: 'La tarea de mantenimiento es obligatoria.', status: 400 };
  }

  const bruto = body.intervalo_horas_target;
  const intervalo = typeof bruto === 'number' ? bruto : Number(bruto);
  if (!Number.isFinite(intervalo) || intervalo <= 0 || intervalo > 100_000) {
    return {
      ok: false,
      error: 'El intervalo objetivo debe ser un número mayor a 0 y menor o igual a 100000 horas.',
      status: 400,
    };
  }

  let activo = true;
  if (body.activo !== undefined) {
    if (typeof body.activo !== 'boolean') {
      return { ok: false, error: 'El campo activo debe ser verdadero o falso.', status: 400 };
    }
    activo = body.activo;
  }

  return {
    ok: true,
    datos: {
      id,
      sectorId,
      nombreMaquina,
      tareaMantenimiento,
      intervaloHorasTarget: intervalo,
      activo,
    },
  };
}
