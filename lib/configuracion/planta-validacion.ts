import type {
  AccionNCQms,
  ConfiguracionPlanta,
  DensidadTactil,
  DestinoQR,
  PoliticaEtapaConcurrente,
} from '@/types/optiflow';

/**
 * Validación pura de la configuración de planta.
 *
 * Este módulo no importa la base de datos a propósito: puede ejecutarse en
 * tests unitarios sin `DATABASE_URL` y sin abrir conexiones.
 */

export const DESTINOS_QR: readonly DestinoQR[] = [
  '/terminal',
  '/admin/oficina-tecnica/despiece',
];

export const POLITICAS_ETAPA_CONCURRENTE: readonly PoliticaEtapaConcurrente[] = [
  'permitir_con_aviso',
  'bloquear',
];

export const ACCIONES_NC_QMS: readonly AccionNCQms[] = ['alertar', 'pausar_y_detener'];

export const DENSIDADES_TACTILES: readonly DensidadTactil[] = ['compacta', 'comoda', 'amplia'];

/** Zonas habituales de la planta; el API acepta cualquier zona IANA válida. */
export const ZONAS_HORARIAS_SUGERIDAS = [
  'America/Argentina/Buenos_Aires',
  'America/Argentina/Cordoba',
  'America/Argentina/Mendoza',
  'America/Montevideo',
  'America/Santiago',
  'America/Sao_Paulo',
  'UTC',
] as const;

export const CONFIGURACION_DEFAULTS: ConfiguracionPlanta = {
  nombre_planta: 'De Otro Tiempo',
  zona_horaria: 'America/Argentina/Buenos_Aires',
  leyenda_hoja_ruta:
    'Hoja de ruta generada por OptiFlow · De Otro Tiempo · Uso interno de planta.',
  destino_qr: '/terminal',
  umbral_alerta_default_minutos: 240,
  politica_etapa_concurrente: 'permitir_con_aviso',
  autocerrar_ot: true,
  accion_nc_qms: 'alertar',
  tpm_umbral_advertencia_pct: 85,
  placa_ancho_estandar_mm: 2440,
  placa_alto_estandar_mm: 1830,
  desperdicio_placa_pct: 8,
  exigir_panol_antes_herrajes: true,
  exigir_bultos_y_nc_para_entregado: true,
  densidad_tactil: 'comoda',
  auto_refresco_segundos: 30,
  etiqueta_ancho_mm: 100,
  etiqueta_alto_mm: 60,
  copias_hoja_ruta: 1,
  actualizado_por: null,
  fecha_actualizacion: null,
};

export type CambiosConfiguracion = Partial<
  Omit<ConfiguracionPlanta, 'actualizado_por' | 'fecha_actualizacion'>
>;

export type ValidacionConfiguracion =
  | { ok: true; cambios: CambiosConfiguracion }
  | { ok: false; error: string; status: number };

const CAMPOS_PLANTA = ['nombre_planta', 'zona_horaria', 'leyenda_hoja_ruta', 'destino_qr'] as const;

const CAMPOS_CONOCIDOS = [
  ...CAMPOS_PLANTA,
  'umbral_alerta_default_minutos',
  'politica_etapa_concurrente',
  'autocerrar_ot',
  'accion_nc_qms',
  'tpm_umbral_advertencia_pct',
  'placa_ancho_estandar_mm',
  'placa_alto_estandar_mm',
  'desperdicio_placa_pct',
  'exigir_panol_antes_herrajes',
  'exigir_bultos_y_nc_para_entregado',
  'densidad_tactil',
  'auto_refresco_segundos',
  'etiqueta_ancho_mm',
  'etiqueta_alto_mm',
  'copias_hoja_ruta',
] as const;

function esZonaHorariaValida(zona: string): boolean {
  try {
    new Intl.DateTimeFormat('es-AR', { timeZone: zona });
    return true;
  } catch {
    return false;
  }
}

export function validarCambiosConfiguracion(
  body: Record<string, unknown>,
  permitePlanta: boolean,
): ValidacionConfiguracion {
  const camposPresentes = CAMPOS_CONOCIDOS.filter((campo) =>
    Object.prototype.hasOwnProperty.call(body, campo),
  );

  if (camposPresentes.length === 0) {
    return {
      ok: false,
      error: 'No se recibió ningún parámetro de configuración para guardar.',
      status: 400,
    };
  }

  if (!permitePlanta) {
    const intentaPlanta = CAMPOS_PLANTA.some((campo) =>
      Object.prototype.hasOwnProperty.call(body, campo),
    );
    if (intentaPlanta) {
      return {
        ok: false,
        error: 'Solo un administrador puede modificar la identidad y la hoja de ruta de la planta.',
        status: 403,
      };
    }
  }

  const cambios: CambiosConfiguracion = {};

  if ('nombre_planta' in body) {
    const nombre = typeof body.nombre_planta === 'string' ? body.nombre_planta.trim() : '';
    if (!nombre || nombre.length > 120) {
      return {
        ok: false,
        error: 'El nombre de la planta es obligatorio y admite hasta 120 caracteres.',
        status: 400,
      };
    }
    cambios.nombre_planta = nombre;
  }

  if ('zona_horaria' in body) {
    const zona = typeof body.zona_horaria === 'string' ? body.zona_horaria.trim() : '';
    if (!zona || zona.length > 60 || !esZonaHorariaValida(zona)) {
      return {
        ok: false,
        error: 'La zona horaria no es válida. Usá un identificador IANA, por ejemplo America/Argentina/Buenos_Aires.',
        status: 400,
      };
    }
    cambios.zona_horaria = zona;
  }

  if ('leyenda_hoja_ruta' in body) {
    const leyenda = typeof body.leyenda_hoja_ruta === 'string' ? body.leyenda_hoja_ruta : null;
    if (leyenda === null || leyenda.length > 300) {
      return {
        ok: false,
        error: 'La leyenda de la hoja de ruta admite hasta 300 caracteres.',
        status: 400,
      };
    }
    cambios.leyenda_hoja_ruta = leyenda;
  }

  if ('destino_qr' in body) {
    const destino = body.destino_qr;
    if (typeof destino !== 'string' || !DESTINOS_QR.includes(destino as DestinoQR)) {
      return { ok: false, error: 'El destino del QR no es válido.', status: 400 };
    }
    cambios.destino_qr = destino as DestinoQR;
  }

  if ('umbral_alerta_default_minutos' in body) {
    const umbral = body.umbral_alerta_default_minutos;
    if (
      typeof umbral !== 'number' ||
      !Number.isInteger(umbral) ||
      umbral < 0 ||
      umbral > 10080
    ) {
      return {
        ok: false,
        error: 'El umbral por defecto debe ser un entero entre 0 y 10080 minutos.',
        status: 400,
      };
    }
    cambios.umbral_alerta_default_minutos = umbral;
  }

  if ('politica_etapa_concurrente' in body) {
    const politica = body.politica_etapa_concurrente;
    if (
      typeof politica !== 'string' ||
      !POLITICAS_ETAPA_CONCURRENTE.includes(politica as PoliticaEtapaConcurrente)
    ) {
      return {
        ok: false,
        error: 'La política de etapas concurrentes no es válida.',
        status: 400,
      };
    }
    cambios.politica_etapa_concurrente = politica as PoliticaEtapaConcurrente;
  }

  if ('autocerrar_ot' in body) {
    if (typeof body.autocerrar_ot !== 'boolean') {
      return { ok: false, error: 'El auto-cierre de OT debe ser verdadero o falso.', status: 400 };
    }
    cambios.autocerrar_ot = body.autocerrar_ot;
  }

  if ('accion_nc_qms' in body) {
    const accion = body.accion_nc_qms;
    if (typeof accion !== 'string' || !ACCIONES_NC_QMS.includes(accion as AccionNCQms)) {
      return { ok: false, error: 'La acción ante no conformidades no es válida.', status: 400 };
    }
    cambios.accion_nc_qms = accion as AccionNCQms;
  }

  if ('tpm_umbral_advertencia_pct' in body) {
    const umbral = body.tpm_umbral_advertencia_pct;
    if (typeof umbral !== 'number' || !Number.isInteger(umbral) || umbral < 1 || umbral > 99) {
      return {
        ok: false,
        error: 'El umbral preventivo de TPM debe ser un entero entre 1 y 99 por ciento.',
        status: 400,
      };
    }
    cambios.tpm_umbral_advertencia_pct = umbral;
  }

  if ('placa_ancho_estandar_mm' in body || 'placa_alto_estandar_mm' in body) {
    const ancho = body.placa_ancho_estandar_mm;
    const alto = body.placa_alto_estandar_mm;

    if (ancho !== undefined) {
      if (typeof ancho !== 'number' || !Number.isInteger(ancho) || ancho < 100 || ancho > 5000) {
        return {
          ok: false,
          error: 'El ancho estándar de placa debe ser un entero entre 100 y 5000 mm.',
          status: 400,
        };
      }
      cambios.placa_ancho_estandar_mm = ancho;
    }

    if (alto !== undefined) {
      if (typeof alto !== 'number' || !Number.isInteger(alto) || alto < 100 || alto > 5000) {
        return {
          ok: false,
          error: 'El alto estándar de placa debe ser un entero entre 100 y 5000 mm.',
          status: 400,
        };
      }
      cambios.placa_alto_estandar_mm = alto;
    }
  }

  if ('desperdicio_placa_pct' in body) {
    const desperdicio = body.desperdicio_placa_pct;
    if (
      typeof desperdicio !== 'number' ||
      !Number.isInteger(desperdicio) ||
      desperdicio < 0 ||
      desperdicio > 50
    ) {
      return {
        ok: false,
        error: 'El desperdicio de placa debe ser un entero entre 0 y 50 por ciento.',
        status: 400,
      };
    }
    cambios.desperdicio_placa_pct = desperdicio;
  }

  if ('exigir_panol_antes_herrajes' in body) {
    if (typeof body.exigir_panol_antes_herrajes !== 'boolean') {
      return {
        ok: false,
        error: 'La exigencia de pañol antes de herrajes debe ser verdadera o falsa.',
        status: 400,
      };
    }
    cambios.exigir_panol_antes_herrajes = body.exigir_panol_antes_herrajes;
  }

  if ('exigir_bultos_y_nc_para_entregado' in body) {
    if (typeof body.exigir_bultos_y_nc_para_entregado !== 'boolean') {
      return {
        ok: false,
        error: 'La exigencia de bultos y NC para entregar debe ser verdadera o falsa.',
        status: 400,
      };
    }
    cambios.exigir_bultos_y_nc_para_entregado = body.exigir_bultos_y_nc_para_entregado;
  }

  if ('densidad_tactil' in body) {
    const densidad = body.densidad_tactil;
    if (typeof densidad !== 'string' || !DENSIDADES_TACTILES.includes(densidad as DensidadTactil)) {
      return { ok: false, error: 'La densidad táctil no es válida.', status: 400 };
    }
    cambios.densidad_tactil = densidad as DensidadTactil;
  }

  if ('auto_refresco_segundos' in body) {
    const refresco = body.auto_refresco_segundos;
    if (typeof refresco !== 'number' || !Number.isInteger(refresco) || refresco < 5 || refresco > 600) {
      return {
        ok: false,
        error: 'El auto-refresco debe ser un entero entre 5 y 600 segundos.',
        status: 400,
      };
    }
    cambios.auto_refresco_segundos = refresco;
  }

  if ('etiqueta_ancho_mm' in body || 'etiqueta_alto_mm' in body) {
    const ancho = body.etiqueta_ancho_mm;
    const alto = body.etiqueta_alto_mm;

    if (ancho !== undefined) {
      if (typeof ancho !== 'number' || !Number.isInteger(ancho) || ancho < 30 || ancho > 300) {
        return {
          ok: false,
          error: 'El ancho de etiqueta debe ser un entero entre 30 y 300 mm.',
          status: 400,
        };
      }
      cambios.etiqueta_ancho_mm = ancho;
    }

    if (alto !== undefined) {
      if (typeof alto !== 'number' || !Number.isInteger(alto) || alto < 20 || alto > 300) {
        return {
          ok: false,
          error: 'El alto de etiqueta debe ser un entero entre 20 y 300 mm.',
          status: 400,
        };
      }
      cambios.etiqueta_alto_mm = alto;
    }
  }

  if ('copias_hoja_ruta' in body) {
    const copias = body.copias_hoja_ruta;
    if (typeof copias !== 'number' || !Number.isInteger(copias) || copias < 1 || copias > 5) {
      return {
        ok: false,
        error: 'Las copias de hoja de ruta deben ser un entero entre 1 y 5.',
        status: 400,
      };
    }
    cambios.copias_hoja_ruta = copias;
  }

  return { ok: true, cambios };
}
