import { describe, expect, it } from 'vitest';

import {
  ETAPAS_LUSTRE,
  TOTAL_ETAPAS_LUSTRE,
  contarEtapasLustreHechas,
  esEstadoLustreValido,
  estadoCompletitudDesdeLustre,
  etapasLustreConDefaults,
  normalizarAcabadoLustre,
  normalizarEstadoLustre,
  normalizarEtapasLustre,
  normalizarPoroLustre,
  normalizarProductoLustre,
} from '@/lib/seguimiento/lustre';

describe('Lustre · estados', () => {
  it('acepta los estados canónicos', () => {
    expect(esEstadoLustreValido('pendiente')).toBe(true);
    expect(esEstadoLustreValido('en proceso')).toBe(true);
    expect(esEstadoLustreValido('completado')).toBe(true);
    expect(esEstadoLustreValido('terminado')).toBe(false);
    expect(esEstadoLustreValido(null)).toBe(false);
  });

  it('normaliza variantes con mayúsculas, espacios y guiones bajos', () => {
    expect(normalizarEstadoLustre('  EN_PROCESO ')).toBe('en proceso');
    expect(normalizarEstadoLustre('Completado')).toBe('completado');
    expect(normalizarEstadoLustre('otro')).toBeNull();
  });

  it('refleja el estado en la completitud general sin tocar el avance troncal', () => {
    expect(estadoCompletitudDesdeLustre('pendiente')).toBe('Pendiente');
    expect(estadoCompletitudDesdeLustre('en proceso')).toBe('En Ruta');
    expect(estadoCompletitudDesdeLustre('completado')).toBe('Listo');
  });
});

describe('Lustre · acabados y productos', () => {
  it('normaliza acabado, poro y producto sin distinguir acentos ni mayúsculas', () => {
    expect(normalizarAcabadoLustre('Satinado')).toBe('satinado');
    expect(normalizarAcabadoLustre('MATE')).toBe('mate');
    expect(normalizarAcabadoLustre('brillante')).toBeNull();

    expect(normalizarPoroLustre('Semiabierto')).toBe('semiabierto');
    expect(normalizarPoroLustre('cerrado')).toBe('cerrado');

    expect(normalizarProductoLustre('Poliuretano')).toBe('poliuretano');
    expect(normalizarProductoLustre('laca')).toBe('laca');
    expect(normalizarProductoLustre('barniz')).toBeNull();
  });
});

describe('Lustre · procesos flexibles', () => {
  it('descarta claves desconocidas y sanea fechas inválidas', () => {
    const etapas = normalizarEtapasLustre({
      lijado: { hecho: true, fecha: '2026-12-13' },
      laqueado: { hecho: 'sí', fecha: '13/12/2026' },
      inexistente: { hecho: true, fecha: '2026-12-13' },
      sellado: 'basura',
    });

    expect(etapas.lijado).toEqual({ hecho: true, fecha: '2026-12-13' });
    expect(etapas.laqueado).toEqual({ hecho: false, fecha: null });
    expect(etapas.sellado).toEqual({ hecho: false, fecha: null });
    expect('inexistente' in etapas).toBe(false);
  });

  it('completa todas las claves conocidas con defaults', () => {
    const etapas = etapasLustreConDefaults({ lijado: { hecho: true, fecha: '2026-12-13' } });
    expect(Object.keys(etapas).sort()).toEqual(ETAPAS_LUSTRE.map((e) => e.clave).sort());
    expect(etapas.lijado.hecho).toBe(true);
    expect(etapas.control).toEqual({ hecho: false, fecha: null });
  });

  it('cuenta sólo procesos marcados como hechos', () => {
    expect(contarEtapasLustreHechas(null)).toBe(0);
    expect(
      contarEtapasLustreHechas({
        preparacion: { hecho: true },
        lijado: { hecho: true },
        sellado: { hecho: false },
      }),
    ).toBe(2);
    expect(TOTAL_ETAPAS_LUSTRE).toBe(ETAPAS_LUSTRE.length);
    expect(TOTAL_ETAPAS_LUSTRE).toBeGreaterThan(0);
  });
});
