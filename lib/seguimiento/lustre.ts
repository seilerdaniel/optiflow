/**
 * Catálogo del módulo Lustre.
 *
 * El sector Lustre trabaja sobre piezas que no siguen una secuencia rígida:
 * cada trabajo puede necesitar preparación, sellado, laqueado o pulido según su
 * terminación. Por eso los procesos se guardan como mapa por pieza
 * (`lustre_etapas`) y no como una ruta obligatoria.
 */

export const ESTADOS_LUSTRE = ['pendiente', 'en proceso', 'completado'] as const;

export type EstadoLustre = (typeof ESTADOS_LUSTRE)[number];

export interface EtapaLustre {
  hecho: boolean;
  /** Fecha YYYY-MM-DD o null. */
  fecha: string | null;
}

export type EtapasLustre = Record<string, EtapaLustre>;

export interface DefinicionEtapaLustre {
  clave: string;
  nombre: string;
}

export const ETAPAS_LUSTRE: readonly DefinicionEtapaLustre[] = [
  { clave: 'preparacion', nombre: 'Preparación' },
  { clave: 'lijado', nombre: 'Lijado' },
  { clave: 'sellado', nombre: 'Sellado' },
  { clave: 'laqueado', nombre: 'Laqueado' },
  { clave: 'pulido', nombre: 'Pulido' },
  { clave: 'secado', nombre: 'Secado' },
  { clave: 'control', nombre: 'Control de calidad' },
];

export const ACABADOS_LUSTRE = ['brillo', 'satinado', 'mate'] as const;
export const POROS_LUSTRE = ['abierto', 'semiabierto', 'cerrado'] as const;
export const PRODUCTOS_LUSTRE = ['laca', 'poliuretano', 'otro'] as const;

export type AcabadoLustre = (typeof ACABADOS_LUSTRE)[number];
export type PoroLustre = (typeof POROS_LUSTRE)[number];
export type ProductoLustre = (typeof PRODUCTOS_LUSTRE)[number];

const CLAVES_VALIDAS = new Set(ETAPAS_LUSTRE.map((etapa) => etapa.clave));
const FORMATO_FECHA = /^\d{4}-\d{2}-\d{2}$/;

function normalizarTexto(valor: string): string {
  return valor
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function esEstadoLustreValido(valor: unknown): valor is EstadoLustre {
  return typeof valor === 'string' && (ESTADOS_LUSTRE as readonly string[]).includes(valor);
}

/** Acepta variantes con espacios/mayúsculas y devuelve el estado canónico. */
export function normalizarEstadoLustre(valor: unknown): EstadoLustre | null {
  if (typeof valor !== 'string') return null;
  const limpio = valor.trim().toLowerCase().replace(/_/g, ' ');
  return esEstadoLustreValido(limpio) ? limpio : null;
}

function normalizarOpcion<T extends string>(
  valor: unknown,
  opciones: readonly T[],
): T | null {
  if (typeof valor !== 'string') return null;
  const buscado = normalizarTexto(valor);
  return opciones.find((opcion) => normalizarTexto(opcion) === buscado) ?? null;
}

export function normalizarAcabadoLustre(valor: unknown): AcabadoLustre | null {
  return normalizarOpcion(valor, ACABADOS_LUSTRE);
}

export function normalizarPoroLustre(valor: unknown): PoroLustre | null {
  return normalizarOpcion(valor, POROS_LUSTRE);
}

export function normalizarProductoLustre(valor: unknown): ProductoLustre | null {
  return normalizarOpcion(valor, PRODUCTOS_LUSTRE);
}

function fechaValida(valor: unknown): string | null {
  if (typeof valor !== 'string') return null;
  const limpio = valor.trim();
  return FORMATO_FECHA.test(limpio) ? limpio : null;
}

/**
 * Sanitiza el mapa de procesos recibido del cliente: descarta claves
 * desconocidas y valores que no sean booleanos/fechas válidas. Nunca lanza.
 */
export function normalizarEtapasLustre(input: unknown): EtapasLustre {
  const resultado: EtapasLustre = {};
  if (typeof input !== 'object' || input === null) return resultado;

  const fuente = input as Record<string, unknown>;
  for (const [clave, valor] of Object.entries(fuente)) {
    if (!CLAVES_VALIDAS.has(clave)) continue;
    const registro = (typeof valor === 'object' && valor !== null ? valor : {}) as Record<
      string,
      unknown
    >;
    resultado[clave] = {
      hecho: registro.hecho === true,
      fecha: fechaValida(registro.fecha),
    };
  }

  return resultado;
}

/** Devuelve el mapa completo con todas las claves conocidas. */
export function etapasLustreConDefaults(actual: unknown): EtapasLustre {
  const normalizado = normalizarEtapasLustre(actual);
  const completo: EtapasLustre = {};
  for (const etapa of ETAPAS_LUSTRE) {
    completo[etapa.clave] = normalizado[etapa.clave] ?? { hecho: false, fecha: null };
  }
  return completo;
}

export function contarEtapasLustreHechas(etapas: unknown): number {
  const mapa = normalizarEtapasLustre(etapas);
  return ETAPAS_LUSTRE.filter((etapa) => mapa[etapa.clave]?.hecho).length;
}

export const TOTAL_ETAPAS_LUSTRE = ETAPAS_LUSTRE.length;

/** El estado del trabajo se refleja en la completitud general de la pieza. */
export function estadoCompletitudDesdeLustre(estado: EstadoLustre): string {
  if (estado === 'completado') return 'Listo';
  if (estado === 'en proceso') return 'En Ruta';
  return 'Pendiente';
}
