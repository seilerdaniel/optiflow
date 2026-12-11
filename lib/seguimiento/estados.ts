/** Estados de completitud válidos para una pieza en seguimiento. */
export const ESTADOS_COMPLETITUD = ['Pendiente', 'En Ruta', 'Listo', 'Reproceso'] as const;

export type EstadoCompletitud = (typeof ESTADOS_COMPLETITUD)[number];

export function esEstadoCompletitudValido(valor: unknown): valor is EstadoCompletitud {
  return (
    typeof valor === 'string' && (ESTADOS_COMPLETITUD as readonly string[]).includes(valor)
  );
}

/** Subprocesos admitidos para diferenciar piezas dentro de una misma OT. */
export const SUBPROCESOS = [
  'Troncal',
  'Vidrio',
  'Lustre',
  'Herrería',
  'Especiales',
  'Mecanizado',
] as const;

export type SubprocesoPieza = (typeof SUBPROCESOS)[number];

export function esSubprocesoValido(valor: unknown): valor is SubprocesoPieza {
  return typeof valor === 'string' && (SUBPROCESOS as readonly string[]).includes(valor);
}

function normalizar(texto: string): string {
  return texto
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/**
 * Normaliza el subproceso recibido del cliente. Acepta variantes con o sin
 * tilde (Herreria/Herrería) y devuelve `null` cuando el valor no es válido.
 */
export function normalizarSubproceso(valor: unknown): SubprocesoPieza | null {
  if (typeof valor !== 'string') return null;
  const buscado = normalizar(valor);
  if (!buscado) return null;
  return SUBPROCESOS.find((sub) => normalizar(sub) === buscado) ?? null;
}

const ETIQUETA_CLAVE: Record<string, string> = {
  vidrio: 'Vidrio',
  lustre: 'Lustre',
  herreria: 'Herrería',
  especiales: 'Especiales',
};

/**
 * Etiqueta de subproceso para agrupar piezas dentro de una misma OT.
 * Prioriza la clave del sector y cae al nombre libre cuando el maestro usa
 * sectores manuales (por ejemplo "Mecanizado CNC Placares").
 */
export function etiquetaSubproceso(
  nombreSector?: string | null,
  claveEspecial?: string | null,
): string | null {
  if (claveEspecial && ETIQUETA_CLAVE[claveEspecial]) return ETIQUETA_CLAVE[claveEspecial];

  if (!nombreSector) return null;
  const nombre = normalizar(nombreSector);

  if (nombre.includes('lustre') || nombre.includes('laqueado')) return 'Lustre';
  if (nombre.includes('especial')) return 'Especiales';
  if (nombre.includes('mecaniz') || nombre.includes('cnc')) return 'Mecanizado';
  if (nombre.includes('herreria')) return 'Herrería';
  if (nombre.includes('vidrio') || nombre.includes('rometal')) return 'Vidrio';

  return null;
}

const SECTORES_CRITICOS = new Set(['Lustre', 'Especiales', 'Mecanizado', 'Herrería', 'Vidrio']);

export function esSectorCritico(
  nombreSector?: string | null,
  claveEspecial?: string | null,
): boolean {
  const etiqueta = etiquetaSubproceso(nombreSector, claveEspecial);
  return etiqueta !== null && SECTORES_CRITICOS.has(etiqueta);
}

/** Indica si un subproceso explícito de la pieza es un sector crítico. */
export function esSubprocesoCritico(subproceso?: string | null): boolean {
  return typeof subproceso === 'string' && SECTORES_CRITICOS.has(subproceso);
}
