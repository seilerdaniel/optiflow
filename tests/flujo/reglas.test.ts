import { describe, expect, it } from 'vitest';

import {
  type EstadoSectorEvaluado,
  type OrdenFlujoContexto,
  type SectorFlujo,
  evaluarHojaDeRuta,
  obtenerSectoresEspecialesRequeridos,
  obtenerSectoresTroncales,
  puedeFinalizar,
  puedePasarALogistica,
  sectorAplicaALinea,
} from '@/core/flujo/reglas';

function sector(overrides: Partial<SectorFlujo> & Pick<SectorFlujo, 'id' | 'nombreSector'>): SectorFlujo {
  return {
    nombreCorto: overrides.nombreSector,
    lineaArea: 'Placares',
    ordenFlujo: overrides.id,
    esCompartido: false,
    claveEspecial: null,
    umbralAlertaMinutos: 240,
    activo: true,
    ...overrides,
  };
}

const CORTE = sector({ id: 1, nombreSector: 'Corte Placares', ordenFlujo: 1 });
const ARMADO = sector({ id: 2, nombreSector: 'Armado Placares', ordenFlujo: 2 });
const EMBALAJE = sector({ id: 3, nombreSector: 'Embalaje Placares', ordenFlujo: 3 });
const CONTROL = sector({ id: 4, nombreSector: 'Control de Calidad', ordenFlujo: 4 });
const HERRAJES = sector({ id: 5, nombreSector: 'Colocación de Herrajes', ordenFlujo: 5 });
const LUSTRE = sector({
  id: 10,
  nombreSector: 'Lustre',
  nombreCorto: 'Lustre',
  lineaArea: 'Compartido',
  ordenFlujo: 1,
  esCompartido: true,
  claveEspecial: 'lustre',
});

const SECTORES = [CORTE, ARMADO, EMBALAJE, CONTROL, HERRAJES, LUSTRE];

function ot(overrides: Partial<OrdenFlujoContexto> = {}): OrdenFlujoContexto {
  return {
    id: 100,
    lineaArea: 'Placares',
    estadoGeneral: 'En Producción',
    requiereVidrio: false,
    requiereLustre: true,
    requiereHerreria: false,
    requiereEspeciales: false,
    herrajesPendientesPanol: 0,
    bultosTotales: 0,
    bultosCargados: 0,
    ...overrides,
  };
}

describe('Reglas de flujo · sectores', () => {
  it('un sector compartido aplica a ambas líneas', () => {
    expect(sectorAplicaALinea(LUSTRE, 'Placares')).toBe(true);
    expect(sectorAplicaALinea(LUSTRE, 'Cocinas')).toBe(true);
    expect(sectorAplicaALinea(CORTE, 'Cocinas')).toBe(false);
  });

  it('excluye sectores especiales del tronco y ordena por flujo', () => {
    const troncales = obtenerSectoresTroncales(SECTORES, 'Placares');
    expect(troncales.map((s) => s.id)).toEqual([1, 2, 3, 4, 5]);
  });

  it('deduplica sectores heredados por línea y orden', () => {
    const duplicado = sector({ id: 99, nombreSector: 'Corte duplicado', ordenFlujo: 1 });
    const troncales = obtenerSectoresTroncales([...SECTORES, duplicado], 'Placares');
    expect(troncales.filter((s) => s.ordenFlujo === 1)).toHaveLength(1);
    expect(troncales.find((s) => s.ordenFlujo === 1)?.id).toBe(1);
  });

  it('devuelve sólo subflujos requeridos y deduplica por clave', () => {
    const lustreDuplicado = sector({
      id: 11,
      nombreSector: 'Lustre y Laqueado',
      lineaArea: 'Compartido',
      esCompartido: true,
      claveEspecial: 'lustre',
      ordenFlujo: 36,
    });
    const requeridos = obtenerSectoresEspecialesRequeridos(ot(), [...SECTORES, lustreDuplicado]);
    expect(requeridos).toHaveLength(1);
    expect(requeridos[0].id).toBe(10);
  });
});

describe('Reglas de flujo · hoja de ruta', () => {
  it('bloquea etapas troncales posteriores hasta finalizar las previas', () => {
    const hoja = evaluarHojaDeRuta(ot(), SECTORES, new Set(), new Map());
    const armado = hoja.find((h) => h.sector.id === ARMADO.id)!;
    expect(armado.estado).toBe('Bloqueado');
    expect(armado.motivosBloqueo.join(' ')).toContain('Corte Placares');
  });

  it('los subflujos especiales se habilitan al finalizar el corte', () => {
    const bloqueado = evaluarHojaDeRuta(ot(), SECTORES, new Set(), new Map());
    expect(bloqueado.find((h) => h.sector.id === LUSTRE.id)?.estado).toBe('Bloqueado');

    const habilitado = evaluarHojaDeRuta(ot(), SECTORES, new Set([CORTE.id]), new Map());
    const lustre = habilitado.find((h) => h.sector.id === LUSTRE.id)!;
    expect(lustre.estado).toBe('Habilitado');
    expect(lustre.esParalelo).toBe(true);
  });

  it('Control de Calidad exige cerrar todos los subflujos especiales', () => {
    const finalizados = new Set([CORTE.id, ARMADO.id, EMBALAJE.id]);
    const hoja = evaluarHojaDeRuta(ot(), SECTORES, finalizados, new Map());
    const control = hoja.find((h) => h.sector.id === CONTROL.id)!;
    expect(control.estado).toBe('Bloqueado');
    expect(control.motivosBloqueo.join(' ')).toContain('Lustre');

    const conLustre = evaluarHojaDeRuta(ot(), SECTORES, new Set([...finalizados, LUSTRE.id]), new Map());
    expect(conLustre.find((h) => h.sector.id === CONTROL.id)?.estado).toBe('Habilitado');
  });

  it('la regla de pañol bloquea herrajes sólo si está exigida', () => {
    const finalizados = new Set([CORTE.id, ARMADO.id, EMBALAJE.id, CONTROL.id, LUSTRE.id]);
    const conPanol = evaluarHojaDeRuta(
      ot({ herrajesPendientesPanol: 2 }),
      SECTORES,
      finalizados,
      new Map(),
    );
    const herrajes = conPanol.find((h) => h.sector.id === HERRAJES.id)!;
    expect(herrajes.estado).toBe('Bloqueado');
    expect(herrajes.motivosBloqueo.join(' ')).toContain('Pañol');

    const sinExigencia = evaluarHojaDeRuta(
      ot({ herrajesPendientesPanol: 2, exigirPanolAntesHerrajes: false }),
      SECTORES,
      finalizados,
      new Map(),
    );
    expect(sinExigencia.find((h) => h.sector.id === HERRAJES.id)?.estado).toBe('Habilitado');
  });

  it('respeta una etapa abierta informada', () => {
    const abiertos = new Map<number, 'En Proceso' | 'Pausado'>([[ARMADO.id, 'Pausado']]);
    const hoja = evaluarHojaDeRuta(ot(), SECTORES, new Set([CORTE.id]), abiertos);
    expect(hoja.find((h) => h.sector.id === ARMADO.id)?.estado).toBe('Pausado');
  });
});

describe('Reglas de flujo · gates de despacho', () => {
  function hojaCon(estado: EstadoSectorEvaluado['estado'][]): EstadoSectorEvaluado[] {
    return estado.map((valor, index) => ({
      sector: SECTORES[index],
      estado: valor,
      motivosBloqueo: [],
      esParalelo: false,
    }));
  }

  it('no permite logística con etapas pendientes', () => {
    const resultado = puedePasarALogistica(ot(), hojaCon(['Finalizado', 'Bloqueado']));
    expect(resultado.listo).toBe(false);
    expect(resultado.pendientes.length).toBeGreaterThan(0);
  });

  it('detecta OT detenida y pañol pendiente', () => {
    const resultado = puedePasarALogistica(
      ot({ estadoGeneral: 'Detenido', herrajesPendientesPanol: 1 }),
      hojaCon(['Finalizado']),
    );
    expect(resultado.listo).toBe(false);
    expect(resultado.pendientes.join(' ')).toContain('No Conformidad');
    expect(resultado.pendientes.join(' ')).toContain('Pañol');
  });

  it('exige todos los bultos cargados para el cierre definitivo', () => {
    const pendiente = puedeFinalizar(
      ot({ bultosTotales: 5, bultosCargados: 3 }),
      hojaCon(['Finalizado']),
    );
    expect(pendiente.listo).toBe(false);
    expect(pendiente.pendientes.join(' ')).toContain('3 de 5');

    const listo = puedeFinalizar(
      ot({ bultosTotales: 2, bultosCargados: 2 }),
      hojaCon(['Finalizado']),
    );
    expect(listo.listo).toBe(true);
  });
});
