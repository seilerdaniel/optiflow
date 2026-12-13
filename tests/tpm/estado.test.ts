import { describe, expect, it } from 'vitest';

import {
  UMBRAL_ADVERTENCIA_DEFAULT,
  calcularEstadoTpm,
  calcularUsoTpm,
  normalizarUmbralAdvertencia,
  validarMantenimiento,
  validarMaquinaTpm,
} from '@/lib/tpm/estado';

describe('TPM · umbral y estados', () => {
  it('normaliza el umbral al rango 1..99', () => {
    expect(normalizarUmbralAdvertencia(85)).toBe(85);
    expect(normalizarUmbralAdvertencia(0)).toBe(1);
    expect(normalizarUmbralAdvertencia(150)).toBe(99);
    expect(normalizarUmbralAdvertencia(Number.NaN)).toBe(UMBRAL_ADVERTENCIA_DEFAULT);
    expect(normalizarUmbralAdvertencia('90')).toBe(UMBRAL_ADVERTENCIA_DEFAULT);
  });

  it('calcula ok, advertencia y crítico según el umbral', () => {
    expect(calcularEstadoTpm(0, 85)).toBe('ok');
    expect(calcularEstadoTpm(84, 85)).toBe('ok');
    expect(calcularEstadoTpm(85, 85)).toBe('advertencia');
    expect(calcularEstadoTpm(99, 85)).toBe('advertencia');
    expect(calcularEstadoTpm(100, 85)).toBe('critico');
    expect(calcularEstadoTpm(150, 85)).toBe('critico');
    expect(calcularEstadoTpm(Number.NaN, 85)).toBe('ok');
  });
});

describe('TPM · cálculo de uso', () => {
  it('calcula horas desde el último service y restantes', () => {
    const uso = calcularUsoTpm({
      horasAcumuladasSector: 120.456,
      horasUltimoMantenimiento: 20,
      intervaloHorasTarget: 100,
      umbralAdvertencia: 85,
    });
    expect(uso.horasAcumuladas).toBe(120.46);
    expect(uso.horasDesdeUltimo).toBe(100.46);
    expect(uso.horasRestantes).toBe(0);
    expect(uso.pctUso).toBe(100);
    expect(uso.estado).toBe('critico');
  });

  it('no alerta cuando el intervalo es inválido', () => {
    const uso = calcularUsoTpm({
      horasAcumuladasSector: 500,
      horasUltimoMantenimiento: 0,
      intervaloHorasTarget: 0,
      umbralAdvertencia: 85,
    });
    expect(uso.pctUso).toBe(0);
    expect(uso.horasRestantes).toBe(0);
    expect(uso.estado).toBe('ok');
  });

  it('nunca reporta horas negativas', () => {
    const uso = calcularUsoTpm({
      horasAcumuladasSector: 10,
      horasUltimoMantenimiento: 50,
      intervaloHorasTarget: 100,
      umbralAdvertencia: 85,
    });
    expect(uso.horasDesdeUltimo).toBe(0);
    expect(uso.horasRestantes).toBe(100);
    expect(uso.pctUso).toBe(0);
  });
});

describe('TPM · validación de service', () => {
  it('exige máquina válida', () => {
    expect(validarMantenimiento({}, 'Admin').ok).toBe(false);
    expect(validarMantenimiento({ maquina_tpm_id: 0 }, 'Admin').ok).toBe(false);
    expect(validarMantenimiento({ maquina_tpm_id: 'abc' }, 'Admin').ok).toBe(false);
  });

  it('usa el técnico de sesión cuando no se envía', () => {
    const resultado = validarMantenimiento({ maquina_tpm_id: 3 }, 'Técnico Planta');
    expect(resultado.ok).toBe(true);
    if (resultado.ok) {
      expect(resultado.datos.maquinaTpmId).toBe(3);
      expect(resultado.datos.tecnicoOperario).toBe('Técnico Planta');
      expect(resultado.datos.observaciones).toBeNull();
    }
  });
});

describe('TPM · validación de máquina', () => {
  it('exige sector al crear y ID al editar', () => {
    expect(
      validarMaquinaTpm({ nombre_maquina: 'Sierra', tarea_mantenimiento: 'Lubricar', intervalo_horas_target: 100 }, 'crear').ok,
    ).toBe(false);
    expect(
      validarMaquinaTpm({ nombre_maquina: 'Sierra', tarea_mantenimiento: 'Lubricar', intervalo_horas_target: 100 }, 'editar').ok,
    ).toBe(false);
  });

  it('valida campos obligatorios e intervalo', () => {
    const base = {
      sector_id: 2,
      nombre_maquina: 'Sierra',
      tarea_mantenimiento: 'Lubricar',
      intervalo_horas_target: 100,
    };
    expect(validarMaquinaTpm({ ...base, nombre_maquina: '  ' }, 'crear').ok).toBe(false);
    expect(validarMaquinaTpm({ ...base, tarea_mantenimiento: '' }, 'crear').ok).toBe(false);
    expect(validarMaquinaTpm({ ...base, intervalo_horas_target: 0 }, 'crear').ok).toBe(false);
    expect(validarMaquinaTpm({ ...base, intervalo_horas_target: -10 }, 'crear').ok).toBe(false);
    expect(validarMaquinaTpm({ ...base, intervalo_horas_target: 100_001 }, 'crear').ok).toBe(false);
    expect(validarMaquinaTpm({ ...base, activo: 'sí' }, 'crear').ok).toBe(false);
  });

  it('normaliza una máquina válida', () => {
    const resultado = validarMaquinaTpm(
      {
        sector_id: '4',
        nombre_maquina: '  Seccionadora  ',
        tarea_mantenimiento: '  Cambio de sierra  ',
        intervalo_horas_target: '250',
        activo: false,
      },
      'crear',
    );
    expect(resultado.ok).toBe(true);
    if (resultado.ok) {
      expect(resultado.datos).toEqual({
        id: null,
        sectorId: 4,
        nombreMaquina: 'Seccionadora',
        tareaMantenimiento: 'Cambio de sierra',
        intervaloHorasTarget: 250,
        activo: false,
      });
    }
  });
});
