import { describe, expect, it } from 'vitest';

import {
  ETAPAS_ESPECIALES,
  TOTAL_MAQUINAS_ESPECIALES,
  contarEtapasHechas,
  esEstadoEspecialValido,
  etapasEspecialesConDefaults,
  normalizarEstadoEspecial,
  normalizarEtapasEspeciales,
} from '@/lib/seguimiento/especiales';

describe('Especiales · estados', () => {
  it('reconoce los estados canónicos y normaliza variantes', () => {
    expect(esEstadoEspecialValido('pendiente')).toBe(true);
    expect(esEstadoEspecialValido('en proceso')).toBe(true);
    expect(esEstadoEspecialValido('completado')).toBe(true);
    expect(esEstadoEspecialValido('finalizado')).toBe(false);

    expect(normalizarEstadoEspecial(' EN_PROCESO ')).toBe('en proceso');
    expect(normalizarEstadoEspecial('Completado')).toBe('completado');
    expect(normalizarEstadoEspecial(42)).toBeNull();
  });
});

describe('Especiales · etapas no secuenciales', () => {
  it('sanea el mapa y descarta máquinas desconocidas', () => {
    const etapas = normalizarEtapasEspeciales({
      tupi: { hecho: true, fecha: '2026-12-13' },
      fecha_inicio: { hecho: true, fecha: '2026-12-13' },
      laser: { hecho: true, fecha: '2026-12-13' },
      cepillo: { hecho: false, fecha: 'invalida' },
    });

    expect(etapas.tupi).toEqual({ hecho: true, fecha: '2026-12-13' });
    expect(etapas.fecha_inicio).toEqual({ hecho: true, fecha: '2026-12-13' });
    expect(etapas.cepillo).toEqual({ hecho: false, fecha: null });
    expect('laser' in etapas).toBe(false);
  });

  it('completa todas las etapas conocidas con defaults', () => {
    const etapas = etapasEspecialesConDefaults({ tupi: { hecho: true } });
    expect(Object.keys(etapas).sort()).toEqual(ETAPAS_ESPECIALES.map((e) => e.clave).sort());
    expect(etapas.tupi.hecho).toBe(true);
    expect(etapas.fecha_fin).toEqual({ hecho: false, fecha: null });
  });

  it('cuenta sólo máquinas, nunca los hitos de fecha', () => {
    const etapas = {
      fecha_inicio: { hecho: true, fecha: '2026-12-13' },
      tupi: { hecho: true, fecha: '2026-12-13' },
      cepillo: { hecho: false, fecha: null },
      fecha_fin: { hecho: true, fecha: '2026-12-13' },
    };

    expect(contarEtapasHechas(etapas)).toBe(1);
    expect(contarEtapasHechas(null)).toBe(0);
    expect(TOTAL_MAQUINAS_ESPECIALES).toBe(
      ETAPAS_ESPECIALES.filter((etapa) => etapa.tipo === 'maquina').length,
    );
  });
});
