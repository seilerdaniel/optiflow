/**
 * Catálogo del módulo Especiales.
 *
 * En este sector las piezas no siguen un orden rígido: cada una pasa por las
 * máquinas que necesita. Por eso las etapas se guardan como un mapa por pieza
 * (`etapas_especiales`) y nunca como una secuencia obligatoria.
 */

export const ESTADOS_ESPECIALES = ['pendiente', 'en proceso', 'completado'] as const;

export type EstadoEspecial = (typeof ESTADOS_ESPECIALES)[number];

export interface EtapaEspecial {
  hecho: boolean;
  /** Fecha YYYY-MM-DD o null. */
  fecha: string | null;
}

export type EtapasEspeciales = Record<string, EtapaEspecial>;

export interface DefinicionEtapaEspecial {
  clave: string;
  nombre: string;
  /** `maquina` se marca como hecha; `fecha` sólo registra un hito. */
  tipo: 'maquina' | 'fecha';
}

export const ETAPAS_ESPECIALES: readonly DefinicionEtapaEspecial[] = [
  { clave: 'fecha_inicio', nombre: 'Fecha inicio', tipo: 'fecha' },
  { clave: 'sierra_garlopa', nombre: 'Sierra Garlopa', tipo: 'maquina' },
  { clave: 'cepillo', nombre: 'Cepillo', tipo: 'maquina' },
  { clave: 'escuadradora', nombre: 'Escuadradora', tipo: 'maquina' },
  { clave: 'tupi', nombre: 'Tupí', tipo: 'maquina' },
  { clave: 'pantografo', nombre: 'Pantógrafo', tipo: 'maquina' },
  { clave: 'lijado', nombre: 'Lijado', tipo: 'maquina' },
  { clave: 'armado', nombre: 'Armado', tipo: 'maquina' },
  { clave: 'pegado', nombre: 'Pegado', tipo: 'maquina' },
  { clave: 'fecha_fin', nombre: 'Fecha fin', tipo: 'fecha' },
];

const CLAVES_VALIDAS = new Set(ETAPAS_ESPECIALES.map((etapa) => etapa.clave));
const FORMATO_FECHA = /^\d{4}-\d{2}-\d{2}$/;

export function esEstadoEspecialValido(valor: unknown): valor is EstadoEspecial {
  return (
    typeof valor === 'string' && (ESTADOS_ESPECIALES as readonly string[]).includes(valor)
  );
}

/** Acepta variantes con espacios/mayúsculas y devuelve el estado canónico. */
export function normalizarEstadoEspecial(valor: unknown): EstadoEspecial | null {
  if (typeof valor !== 'string') return null;
  const limpio = valor.trim().toLowerCase().replace(/_/g, ' ');
  return esEstadoEspecialValido(limpio) ? limpio : null;
}

function fechaValida(valor: unknown): string | null {
  if (typeof valor !== 'string') return null;
  const limpio = valor.trim();
  return FORMATO_FECHA.test(limpio) ? limpio : null;
}

/**
 * Sanitiza el mapa de etapas recibido del cliente: descarta claves desconocidas
 * y valores que no sean booleanos/fechas válidas. Nunca lanza.
 */
export function normalizarEtapasEspeciales(input: unknown): EtapasEspeciales {
  const resultado: EtapasEspeciales = {};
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
export function etapasEspecialesConDefaults(actual: unknown): EtapasEspeciales {
  const normalizado = normalizarEtapasEspeciales(actual);
  const completo: EtapasEspeciales = {};
  for (const etapa of ETAPAS_ESPECIALES) {
    completo[etapa.clave] = normalizado[etapa.clave] ?? { hecho: false, fecha: null };
  }
  return completo;
}

export function contarEtapasHechas(etapas: unknown): number {
  const mapa = normalizarEtapasEspeciales(etapas);
  return ETAPAS_ESPECIALES.filter(
    (etapa) => etapa.tipo === 'maquina' && mapa[etapa.clave]?.hecho,
  ).length;
}

export const TOTAL_MAQUINAS_ESPECIALES = ETAPAS_ESPECIALES.filter(
  (etapa) => etapa.tipo === 'maquina',
).length;
