import { describe, expect, it } from 'vitest';

import {
  CONFIGURACION_DEFAULTS,
  DESTINOS_QR,
  validarCambiosConfiguracion,
} from '@/lib/configuracion/planta-validacion';

describe('Configuración de planta · validación', () => {
  it('rechaza un cuerpo sin campos conocidos', () => {
    const resultado = validarCambiosConfiguracion({}, true);
    expect(resultado.ok).toBe(false);
    if (!resultado.ok) {
      expect(resultado.status).toBe(400);
      expect(resultado.error).toMatch(/ningún parámetro/i);
    }
  });

  it('sólo un administrador puede tocar la identidad de la planta', () => {
    const resultado = validarCambiosConfiguracion({ nombre_planta: 'Nueva' }, false);
    expect(resultado.ok).toBe(false);
    if (!resultado.ok) expect(resultado.status).toBe(403);

    const admin = validarCambiosConfiguracion({ nombre_planta: '  Nueva Planta  ' }, true);
    expect(admin.ok).toBe(true);
    if (admin.ok) expect(admin.cambios.nombre_planta).toBe('Nueva Planta');
  });

  it('valida zona horaria IANA', () => {
    const invalida = validarCambiosConfiguracion({ zona_horaria: 'Marte/Olimpo' }, true);
    expect(invalida.ok).toBe(false);

    const valida = validarCambiosConfiguracion(
      { zona_horaria: 'America/Argentina/Buenos_Aires' },
      true,
    );
    expect(valida.ok).toBe(true);
  });

  it('valida el umbral preventivo de TPM entre 1 y 99', () => {
    expect(validarCambiosConfiguracion({ tpm_umbral_advertencia_pct: 0 }, true).ok).toBe(false);
    expect(validarCambiosConfiguracion({ tpm_umbral_advertencia_pct: 100 }, true).ok).toBe(false);
    expect(validarCambiosConfiguracion({ tpm_umbral_advertencia_pct: 85.5 }, true).ok).toBe(false);

    const valido = validarCambiosConfiguracion({ tpm_umbral_advertencia_pct: 90 }, true);
    expect(valido.ok).toBe(true);
    if (valido.ok) expect(valido.cambios.tpm_umbral_advertencia_pct).toBe(90);
  });

  it('valida destino QR contra el catálogo', () => {
    const invalido = validarCambiosConfiguracion({ destino_qr: '/otro' }, true);
    expect(invalido.ok).toBe(false);

    const valido = validarCambiosConfiguracion({ destino_qr: DESTINOS_QR[0] }, true);
    expect(valido.ok).toBe(true);
  });

  it('valida booleanos, rangos de etiqueta y copias', () => {
    expect(validarCambiosConfiguracion({ autocerrar_ot: 'sí' }, true).ok).toBe(false);
    expect(validarCambiosConfiguracion({ etiqueta_ancho_mm: 10 }, true).ok).toBe(false);
    expect(validarCambiosConfiguracion({ etiqueta_alto_mm: 10 }, true).ok).toBe(false);
    expect(validarCambiosConfiguracion({ copias_hoja_ruta: 0 }, true).ok).toBe(false);

    const valido = validarCambiosConfiguracion(
      {
        autocerrar_ot: false,
        etiqueta_ancho_mm: 120,
        etiqueta_alto_mm: 80,
        copias_hoja_ruta: 2,
      },
      true,
    );
    expect(valido.ok).toBe(true);
    if (valido.ok) {
      expect(valido.cambios.autocerrar_ot).toBe(false);
      expect(valido.cambios.copias_hoja_ruta).toBe(2);
    }
  });

  it('mantiene defaults coherentes para el arranque', () => {
    expect(CONFIGURACION_DEFAULTS.tpm_umbral_advertencia_pct).toBeGreaterThanOrEqual(1);
    expect(CONFIGURACION_DEFAULTS.tpm_umbral_advertencia_pct).toBeLessThanOrEqual(99);
    expect(CONFIGURACION_DEFAULTS.placa_ancho_estandar_mm).toBeGreaterThan(0);
    expect(DESTINOS_QR).toContain(CONFIGURACION_DEFAULTS.destino_qr);
  });
});
