import { describe, expect, it } from 'vitest';

import {
  ETAPAS_MURO,
  calcularDiasSinAccidentes,
  esFechaISOValida,
  normalizarEtapaMuro,
  normalizarEtapasMuro,
  normalizarEstadoMuro,
  normalizarMotivoReprocesoMuro,
  normalizarTipoLustreMuro,
  validarItemMuro,
  validarReprocesoMuro,
  validarSeguridadMuro,
} from '@/lib/muro-especiales/dominio';

describe('Muro Especiales · catálogos', () => {
  it('define las ocho máquinas no secuenciales', () => {
    expect(ETAPAS_MURO.map((etapa) => etapa.clave)).toEqual([
      'sierra_garlopa',
      'cepillo',
      'escuadradora',
      'tupi',
      'pantografo',
      'lijado',
      'armado',
      'pegado',
    ]);
  });

  it('normaliza estados, lustre y motivos con acentos y guiones', () => {
    expect(normalizarEstadoMuro('en_proceso')).toBe('En Proceso');
    expect(normalizarEstadoMuro('COMPLETADO')).toBe('Completado');
    expect(normalizarEstadoMuro('desconocido')).toBeNull();

    expect(normalizarTipoLustreMuro('laqueado')).toBe('Laqueado');
    expect(normalizarTipoLustreMuro('')).toBeNull();

    expect(normalizarMotivoReprocesoMuro('dañada')).toBe('Danada');
    expect(normalizarMotivoReprocesoMuro('error medida')).toBe('Error medida');
    expect(normalizarMotivoReprocesoMuro('otro')).toBeNull();
  });

  it('acepta la clave técnica y el nombre visible de la máquina', () => {
    expect(normalizarEtapaMuro('tupi')).toBe('tupi');
    expect(normalizarEtapaMuro('Tupí')).toBe('tupi');
    expect(normalizarEtapaMuro('Sierra Garlopa')).toBe('sierra_garlopa');
    expect(normalizarEtapaMuro('laser')).toBeNull();
  });
});

describe('Muro Especiales · fechas', () => {
  it('valida fechas ISO reales y rechaza días inexistentes', () => {
    expect(esFechaISOValida('2026-02-28')).toBe(true);
    expect(esFechaISOValida('2026-02-30')).toBe(false);
    expect(esFechaISOValida('28/02/2026')).toBe(false);
  });

  it('calcula días sin accidentes desde la fecha del incidente', () => {
    const hoy = new Date(2026, 11, 14);
    expect(calcularDiasSinAccidentes('2026-12-14', hoy)).toBe(0);
    expect(calcularDiasSinAccidentes('2026-12-04', hoy)).toBe(10);
    expect(calcularDiasSinAccidentes(null, hoy)).toBe(0);
  });
});

describe('Muro Especiales · etapas', () => {
  it('deduplica, descarta máquinas desconocidas y propaga completada → aplicada', () => {
    const etapas = normalizarEtapasMuro([
      { etapa: 'tupi', completada: true, fecha_real: '2026-12-10' },
      { etapa: 'Tupí', aplicada: true },
      { etapa: 'laser', aplicada: true },
      { etapa: 'cepcillo', aplicada: true },
      { etapa: 'cepillo', fecha_inicio: '2026-12-11' },
    ]);

    expect(etapas).toHaveLength(2);
    const tupi = etapas.find((etapa) => etapa.etapa === 'tupi');
    expect(tupi?.completada).toBe(true);
    expect(tupi?.aplicada).toBe(true);
    expect(tupi?.fechaReal).toBe('2026-12-10');
    expect(etapas.find((etapa) => etapa.etapa === 'cepillo')?.fechaInicio).toBe('2026-12-11');
  });

  it('descarta una etapa con fecha inválida en lugar de guardarla a medias', () => {
    const etapas = normalizarEtapasMuro([{ etapa: 'tupi', fecha_inicio: 'fecha-mala' }]);
    expect(etapas).toHaveLength(0);
  });
});

describe('Muro Especiales · validación de ítem', () => {
  it('exige pieza y al menos OT o cliente al crear', () => {
    const sinNada = validarItemMuro({}, 'crear');
    expect(sinNada.ok).toBe(false);

    const soloPieza = validarItemMuro({ tipo_pieza: 'Panel curvo' }, 'crear');
    expect(soloPieza.ok).toBe(false);

    const conCliente = validarItemMuro(
      { tipo_pieza: 'Panel curvo', cliente_nombre: 'Cliente X' },
      'crear',
    );
    expect(conCliente.ok).toBe(true);
  });

  it('mantiene coherencia entre lustre, tipo y LED', () => {
    const resultado = validarItemMuro(
      {
        tipo_pieza: 'Panel',
        cliente_nombre: 'Cliente',
        lleva_lustre: false,
        tipo_lustre: 'Laqueado',
        lleva_led: false,
        detalle_led: 'Tira',
      },
      'crear',
    );

    expect(resultado.ok).toBe(true);
    if (resultado.ok) {
      expect(resultado.datos.tipoLustre).toBe('Laqueado');
      expect(resultado.datos.llevaLustre).toBe(true);
      expect(resultado.datos.detalleLed).toBeNull();
    }
  });

  it('rechaza cantidades inválidas y fechas imposibles', () => {
    expect(
      validarItemMuro(
        { tipo_pieza: 'X', cliente_nombre: 'Y', cantidad: 0 },
        'crear',
      ).ok,
    ).toBe(false);

    expect(
      validarItemMuro(
        { tipo_pieza: 'X', cliente_nombre: 'Y', fecha_limite_entrega: '2026-02-30' },
        'crear',
      ).ok,
    ).toBe(false);
  });

  it('exige al menos un campo editable al editar', () => {
    expect(validarItemMuro({}, 'editar').ok).toBe(false);
  });
});

describe('Muro Especiales · reprocesos', () => {
  it('exige motivo y pieza al crear', () => {
    expect(
      validarReprocesoMuro({ pieza_afectada: 'Tapa' }, 'crear').ok,
    ).toBe(false);

    const valido = validarReprocesoMuro(
      { pieza_afectada: 'Tapa', motivo: 'Error medida' },
      'crear',
    );
    expect(valido.ok).toBe(true);
    if (valido.ok) {
      expect(valido.datos.estadoResolucion).toBe('Abierto');
      expect(valido.datos.fechaResolucion).toBeNull();
    }
  });

  it('asigna fecha de resolución cuando el estado es Resuelto', () => {
    const resultado = validarReprocesoMuro(
      { pieza_afectada: 'Tapa', motivo: 'Danada', estado_resolucion: 'Resuelto' },
      'crear',
    );
    expect(resultado.ok).toBe(true);
    if (resultado.ok) {
      expect(resultado.datos.fechaResolucion).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });
});

describe('Muro Especiales · Cruz de Seguridad', () => {
  it('recalcula la racha al registrar un incidente', () => {
    const hoy = new Date().toISOString().slice(0, 10);
    const resultado = validarSeguridadMuro({ ultimo_incidente_fecha: hoy });

    expect(resultado.ok).toBe(true);
    if (resultado.ok) {
      expect(resultado.datos.diasSinAccidentes).toBe(0);
      expect(resultado.datos.fechaInicioRacha).toBe(hoy);
    }
  });

  it('rechaza un lote vacío o días negativos', () => {
    expect(validarSeguridadMuro({}).ok).toBe(false);
    expect(validarSeguridadMuro({ dias_sin_accidentes: -1 }).ok).toBe(false);
  });
});
