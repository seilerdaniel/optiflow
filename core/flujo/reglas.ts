export type LineaArea = 'Placares' | 'Cocinas' | 'Compartido' | 'General';

export interface SectorFlujo {
  id: number;
  nombreSector: string;
  nombreCorto: string;
  lineaArea: LineaArea;
  ordenFlujo: number;
  esCompartido: boolean;
  claveEspecial: 'vidrio' | 'lustre' | 'herreria' | 'especiales' | null;
  umbralAlertaMinutos: number;
  activo: boolean;
}

export interface OrdenFlujoContexto {
  id: number;
  lineaArea: 'Placares' | 'Cocinas';
  estadoGeneral: string;
  requiereVidrio: boolean;
  requiereLustre: boolean;
  requiereHerreria: boolean;
  requiereEspeciales: boolean;
  herrajesPendientesPanol: number;
  bultosTotales: number;
  bultosCargados: number;
  /** Configuración de planta; por defecto exige el pañol (compatibilidad). */
  exigirPanolAntesHerrajes?: boolean;
}

export interface EstadoSectorEvaluado {
  sector: SectorFlujo;
  estado: 'Finalizado' | 'En Proceso' | 'Pausado' | 'Habilitado' | 'Bloqueado';
  motivosBloqueo: string[];
  esParalelo: boolean;
}

const SECTOR_CONTROL_CALIDAD = 'Control de Calidad';
const SECTOR_HERRAJES = 'Colocación de Herrajes';
/** Último orden del flujo tradicional de planta (Corte → Embalaje). */
const ORDEN_MAX_FLUJO_TRADICIONAL = 7;

/**
 * Determina si un sector aplica a la línea productiva de la OT (R8).
 * Un sector marcado `esCompartido` aplica a ambas líneas sin importar su
 * `lineaArea`; los `Compartido` sin esa marca son sectores de máquina
 * heredados y quedan fuera del flujo troncal.
 */
export function sectorAplicaALinea(sector: SectorFlujo, linea: 'Placares' | 'Cocinas'): boolean {
  if (sector.esCompartido) return true;
  return sector.lineaArea === linea || sector.lineaArea === 'General';
}

/**
 * Devuelve los sectores troncales (no especiales) activos ordenados por flujo.
 *
 * El maestro histórico puede convivir con varias "generaciones" de sectores.
 * Mientras exista el flujo tradicional (orden 1..7), los bloques de orden 10+
 * se consideran copias heredadas y no se exigen dos veces. Además se conserva
 * un solo sector por línea y número de orden, priorizando el de menor id.
 */
export function obtenerSectoresTroncales(
  sectores: SectorFlujo[],
  linea: 'Placares' | 'Cocinas'
): SectorFlujo[] {
  const aplicables = sectores
    .filter((s) => s.activo && !s.claveEspecial && sectorAplicaALinea(s, linea))
    .sort((a, b) => {
      const prioridadLinea = (a.lineaArea === linea ? 0 : 1) - (b.lineaArea === linea ? 0 : 1);
      return prioridadLinea || a.ordenFlujo - b.ordenFlujo || a.id - b.id;
    });

  const usaFlujoTradicional = aplicables.some((s) => s.ordenFlujo <= ORDEN_MAX_FLUJO_TRADICIONAL);
  const base = usaFlujoTradicional
    ? aplicables.filter((s) => s.ordenFlujo <= ORDEN_MAX_FLUJO_TRADICIONAL)
    : aplicables;

  const vistos = new Set<string>();
  return base.filter((s) => {
    const clave = `${s.lineaArea}|${s.ordenFlujo}`;
    if (vistos.has(clave)) return false;
    vistos.add(clave);
    return true;
  });
}

/** Devuelve los sub-flujos especiales activos requeridos por la OT. */
export function obtenerSectoresEspecialesRequeridos(
  ot: OrdenFlujoContexto,
  sectores: SectorFlujo[]
): SectorFlujo[] {
  const vistos = new Set<string>();

  return sectores
    .filter((s) => {
      if (!s.activo || !s.claveEspecial) return false;
      if (s.claveEspecial === 'vidrio') return ot.requiereVidrio;
      if (s.claveEspecial === 'lustre') return ot.requiereLustre;
      if (s.claveEspecial === 'herreria') return ot.requiereHerreria;
      if (s.claveEspecial === 'especiales') return ot.requiereEspeciales;
      return false;
    })
    .sort((a, b) => a.ordenFlujo - b.ordenFlujo || a.id - b.id)
    // Un solo sector vigente por clave especial: si el maestro tiene duplicados,
    // se usa el de menor orden y no se exige la etapa dos veces.
    .filter((s) => {
      const clave = s.claveEspecial as string;
      if (vistos.has(clave)) return false;
      vistos.add(clave);
      return true;
    });
}

/**
 * Evalúa toda la hoja de ruta de una OT y devuelve cada sector con su estado
 * real (Habilitado, Bloqueado con motivos claros, En Proceso, Pausado o Finalizado).
 */
export function evaluarHojaDeRuta(
  ot: OrdenFlujoContexto,
  sectores: SectorFlujo[],
  finalizadosIds: Set<number>,
  abiertosPorSector: Map<number, 'En Proceso' | 'Pausado'>
): EstadoSectorEvaluado[] {
  const troncales = obtenerSectoresTroncales(sectores, ot.lineaArea);
  const especiales = obtenerSectoresEspecialesRequeridos(ot, sectores);
  const sectorCorte = troncales.find((s) => s.lineaArea === ot.lineaArea) ?? troncales[0];

  const resultado: EstadoSectorEvaluado[] = [];

  // 1. Evaluar flujo troncal secuencial
  for (let i = 0; i < troncales.length; i++) {
    const sector = troncales[i];
    const motivosBloqueo: string[] = [];

    if (finalizadosIds.has(sector.id)) {
      resultado.push({ sector, estado: 'Finalizado', motivosBloqueo, esParalelo: false });
      continue;
    }

    const estadoAbierto = abiertosPorSector.get(sector.id);
    if (estadoAbierto) {
      resultado.push({ sector, estado: estadoAbierto, motivosBloqueo, esParalelo: false });
      continue;
    }

    // Precedencia P1: etapas troncales previas deben estar finalizadas
    for (let j = 0; j < i; j++) {
      const previo = troncales[j];
      if (!finalizadosIds.has(previo.id)) {
        motivosBloqueo.push(`Falta finalizar ${previo.nombreCorto}`);
      }
    }

    // Regla de Pañol: Colocación de Herrajes requiere entrega de pañol completada
    if (
      ot.exigirPanolAntesHerrajes !== false &&
      sector.nombreSector === SECTOR_HERRAJES &&
      ot.herrajesPendientesPanol > 0
    ) {
      motivosBloqueo.push(`Pañol pendiente (${ot.herrajesPendientesPanol} ítem/s sin entregar)`);
    }

    // Gatekeeper P3: Control de Calidad exige cerrar todos los sub-flujos especiales
    if (sector.nombreSector === SECTOR_CONTROL_CALIDAD) {
      for (const esp of especiales) {
        if (!finalizadosIds.has(esp.id)) {
          motivosBloqueo.push(`Falta sub-flujo especial: ${esp.nombreCorto}`);
        }
      }
    }

    resultado.push({
      sector,
      estado: motivosBloqueo.length > 0 ? 'Bloqueado' : 'Habilitado',
      motivosBloqueo,
      esParalelo: false,
    });
  }

  // 2. Evaluar sub-flujos especiales (paralelos una vez finalizado el Corte)
  for (const esp of especiales) {
    const motivosBloqueo: string[] = [];

    if (finalizadosIds.has(esp.id)) {
      resultado.push({ sector: esp, estado: 'Finalizado', motivosBloqueo, esParalelo: true });
      continue;
    }

    const estadoAbierto = abiertosPorSector.get(esp.id);
    if (estadoAbierto) {
      resultado.push({ sector: esp, estado: estadoAbierto, motivosBloqueo, esParalelo: true });
      continue;
    }

    if (sectorCorte && !finalizadosIds.has(sectorCorte.id)) {
      motivosBloqueo.push(`Requiere finalizar ${sectorCorte.nombreCorto}`);
    }

    resultado.push({
      sector: esp,
      estado: motivosBloqueo.length > 0 ? 'Bloqueado' : 'Habilitado',
      motivosBloqueo,
      esParalelo: true,
    });
  }

  return resultado;
}

/** Calcula si la OT está lista para pasar a Logística / Despacho. */
export function puedePasarALogistica(
  ot: OrdenFlujoContexto,
  hojaDeRuta: EstadoSectorEvaluado[]
): { listo: boolean; pendientes: string[] } {
  const pendientes: string[] = [];

  for (const item of hojaDeRuta) {
    if (item.estado !== 'Finalizado') {
      pendientes.push(`Etapa pendiente: ${item.sector.nombreCorto}`);
    }
  }

  if (ot.estadoGeneral === 'Detenido') {
    pendientes.push('La OT tiene una No Conformidad (QMS) abierta');
  }

  if (ot.exigirPanolAntesHerrajes !== false && ot.herrajesPendientesPanol > 0) {
    pendientes.push(`Pañol: ${ot.herrajesPendientesPanol} ítem/s sin entregar`);
  }

  return { listo: pendientes.length === 0, pendientes };
}

/**
 * Cierre definitivo: además de estar lista para logística, todos los bultos
 * del despiece deben estar cargados en el flete.
 */
export function puedeFinalizar(
  ot: OrdenFlujoContexto,
  hojaDeRuta: EstadoSectorEvaluado[]
): { listo: boolean; pendientes: string[] } {
  const { pendientes } = puedePasarALogistica(ot, hojaDeRuta);
  const faltantes = [...pendientes];

  if (ot.bultosTotales > 0 && ot.bultosCargados < ot.bultosTotales) {
    faltantes.push(`Despacho: ${ot.bultosCargados} de ${ot.bultosTotales} bulto/s cargados`);
  }

  return { listo: faltantes.length === 0, pendientes: faltantes };
}