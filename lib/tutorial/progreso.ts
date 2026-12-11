import type { VarianteTutorial } from '@/lib/tutorial/pasos';

/**
 * El avance del tutorial se guarda en el navegador, por usuario y por variante.
 * No toca la base de datos: evita una migración sobre Neon y no agrega latencia
 * a cada paso. La contra es que no se sincroniza entre dispositivos.
 */
const VERSION = 1;
const PREFIJO = 'optiflow.tutorial';

export interface ProgresoTutorial {
  version: number;
  /** Índice del paso actual dentro del recorrido del rol. */
  paso: number;
  completado: boolean;
  omitido: boolean;
  actualizadoEn: string;
}

export function claveProgreso(variante: VarianteTutorial, usuarioId: number): string {
  return `${PREFIJO}.${variante}.${usuarioId}`;
}

function esProgresoValido(valor: unknown): valor is ProgresoTutorial {
  if (typeof valor !== 'object' || valor === null) return false;
  const candidato = valor as Partial<ProgresoTutorial>;
  return (
    candidato.version === VERSION &&
    typeof candidato.paso === 'number' &&
    Number.isFinite(candidato.paso) &&
    typeof candidato.completado === 'boolean' &&
    typeof candidato.omitido === 'boolean'
  );
}

export function leerProgreso(
  variante: VarianteTutorial,
  usuarioId: number,
): ProgresoTutorial | null {
  if (typeof window === 'undefined') return null;
  try {
    const crudo = window.localStorage.getItem(claveProgreso(variante, usuarioId));
    if (!crudo) return null;
    const parseado: unknown = JSON.parse(crudo);
    return esProgresoValido(parseado) ? parseado : null;
  } catch {
    return null;
  }
}

export function guardarProgreso(
  variante: VarianteTutorial,
  usuarioId: number,
  progreso: Omit<ProgresoTutorial, 'version' | 'actualizadoEn'>,
): ProgresoTutorial {
  const completo: ProgresoTutorial = {
    version: VERSION,
    ...progreso,
    actualizadoEn: new Date().toISOString(),
  };

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(claveProgreso(variante, usuarioId), JSON.stringify(completo));
    } catch {
      // Modo privado o cuota llena: la guía sigue funcionando en memoria.
    }
  }

  return completo;
}

export function borrarProgreso(variante: VarianteTutorial, usuarioId: number): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(claveProgreso(variante, usuarioId));
  } catch {
    // Sin almacenamiento disponible: no hay nada que limpiar.
  }
}
