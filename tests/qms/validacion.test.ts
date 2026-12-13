import { describe, expect, it } from 'vitest';

import {
  esEstadoResuelto,
  normalizarEstadoNC,
  normalizarLimite,
  validarCreacionNC,
  validarFechaISO,
  validarResolucionNC,
} from '@/lib/qms/validacion';

describe('QMS · estados y filtros', () => {
  it('normaliza estados sin distinguir mayúsculas', () => {
    expect(normalizarEstadoNC('pendiente')).toBe('Pendiente');
    expect(normalizarEstadoNC('EN REPROCESO')).toBe('En Reproceso');
    expect(normalizarEstadoNC('Descartado')).toBe('Descartado');
    expect(normalizarEstadoNC('cerrado')).toBeNull();
  });

  it('valida el límite del listado', () => {
    expect(normalizarLimite(null)).toBe(100);
    expect(normalizarLimite('25')).toBe(25);
    expect(normalizarLimite('999')).toBe(300);
    expect(normalizarLimite('0')).toBeNull();
    expect(normalizarLimite('abc')).toBeNull();
  });

  it('valida fechas de filtro con formato ISO corto', () => {
    expect(validarFechaISO('2026-12-13')).toBe('2026-12-13');
    expect(validarFechaISO('13/12/2026')).toBeNull();
    expect(validarFechaISO(undefined)).toBeNull();
  });

  it('identifica estados que cierran una NC', () => {
    expect(esEstadoResuelto('Resuelto')).toBe(true);
    expect(esEstadoResuelto('Descartado')).toBe(true);
    expect(esEstadoResuelto('En Reproceso')).toBe(false);
  });
});

describe('QMS · alta de no conformidad', () => {
  it('rechaza payloads incompletos', () => {
    expect(validarCreacionNC({}, 'Admin').ok).toBe(false);
    expect(validarCreacionNC({ ot_id: 1 }, 'Admin').ok).toBe(false);
    expect(validarCreacionNC({ ot_id: 1, sector_id: 2 }, 'Admin').ok).toBe(false);
  });

  it('acepta IDs numéricos o strings y aplica defaults', () => {
    const resultado = validarCreacionNC(
      { ot_id: '15', sector_id: 3, tipo_falla: '  Error de veta  ' },
      'Encargado Planta',
    );
    expect(resultado.ok).toBe(true);
    if (resultado.ok) {
      expect(resultado.datos.otId).toBe(15);
      expect(resultado.datos.sectorId).toBe(3);
      expect(resultado.datos.tipoFalla).toBe('Error de veta');
      expect(resultado.datos.encargadoReporta).toBe('Encargado Planta');
      expect(resultado.datos.fotoUrl).toBeNull();
    }
  });

  it('valida la evidencia fotográfica', () => {
    const dataUri = 'data:image/png;base64,iVBORw0KGgo=';
    expect(
      validarCreacionNC({ ot_id: 1, sector_id: 1, tipo_falla: 'Otro', foto_url: dataUri }, 'A').ok,
    ).toBe(true);

    expect(
      validarCreacionNC(
        { ot_id: 1, sector_id: 1, tipo_falla: 'Otro', foto_url: 'javascript:alert(1)' },
        'A',
      ).ok,
    ).toBe(false);

    expect(
      validarCreacionNC(
        { ot_id: 1, sector_id: 1, tipo_falla: 'Otro', foto_url: `data:image/png;base64,${'a'.repeat(3_000_001)}` },
        'A',
      ).ok,
    ).toBe(false);
  });
});

describe('QMS · resolución de no conformidad', () => {
  it('valida ID y estado permitido', () => {
    expect(validarResolucionNC('abc', { estado: 'Resuelto' }).ok).toBe(false);
    expect(validarResolucionNC('1', { estado: 'Pendiente' }).ok).toBe(false);
    expect(validarResolucionNC('1', {}).ok).toBe(false);
  });

  it('acepta estados resolubles y recorta la acción correctiva', () => {
    const resultado = validarResolucionNC('7', {
      estado: 'Resuelto',
      accion_correctiva: '  Se reemplazó la pieza  ',
    });
    expect(resultado.ok).toBe(true);
    if (resultado.ok) {
      expect(resultado.datos.id).toBe(7);
      expect(resultado.datos.estado).toBe('Resuelto');
      expect(resultado.datos.accionCorrectiva).toBe('Se reemplazó la pieza');
    }
  });

  it('permite reabrir a reproceso sin acción correctiva', () => {
    const resultado = validarResolucionNC(8, { estado: 'En Reproceso' });
    expect(resultado.ok).toBe(true);
    if (resultado.ok) expect(resultado.datos.accionCorrectiva).toBeNull();
  });
});
