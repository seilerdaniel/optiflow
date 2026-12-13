import { eq } from 'drizzle-orm';

import { db } from '@/lib/db';
import { configuracionPlanta } from '@/lib/db/schema';
import type {
  AccionNCQms,
  ConfiguracionPlanta,
  DensidadTactil,
  DestinoQR,
  PoliticaEtapaConcurrente,
} from '@/types/optiflow';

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

export function esTablaFaltante(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === '42P01'
  );
}

export function esColumnaFaltante(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === '42703'
  );
}

function esZonaHorariaValida(zona: string): boolean {
  try {
    new Intl.DateTimeFormat('es-AR', { timeZone: zona });
    return true;
  } catch {
    return false;
  }
}

function mapearConfiguracion(
  fila: typeof configuracionPlanta.$inferSelect,
): ConfiguracionPlanta {
  return {
    nombre_planta: fila.nombrePlanta,
    zona_horaria: fila.zonaHoraria,
    leyenda_hoja_ruta: fila.leyendaHojaRuta,
    destino_qr: fila.destinoQr as DestinoQR,
    umbral_alerta_default_minutos: fila.umbralAlertaDefaultMinutos,
    politica_etapa_concurrente: fila.politicaEtapaConcurrente as PoliticaEtapaConcurrente,
    autocerrar_ot: fila.autocerrarOt,
    accion_nc_qms: fila.accionNcQms as AccionNCQms,
    tpm_umbral_advertencia_pct: fila.tpmUmbralAdvertenciaPct,
    placa_ancho_estandar_mm: fila.placaAnchoEstandarMm,
    placa_alto_estandar_mm: fila.placaAltoEstandarMm,
    desperdicio_placa_pct: fila.desperdicioPlacaPct,
    exigir_panol_antes_herrajes: fila.exigirPanolAntesHerrajes,
    exigir_bultos_y_nc_para_entregado: fila.exigirBultosYNcParaEntregado,
    densidad_tactil: fila.densidadTactil as DensidadTactil,
    auto_refresco_segundos: fila.autoRefrescoSegundos,
    etiqueta_ancho_mm: fila.etiquetaAnchoMm,
    etiqueta_alto_mm: fila.etiquetaAltoMm,
    copias_hoja_ruta: fila.copiasHojaRuta,
    actualizado_por: fila.actualizadoPor,
    fecha_actualizacion: fila.fechaActualizacion?.toISOString() ?? null,
  };
}

/**
 * Fallback cuando la tabla existe con Tanda 1 + Tanda 2 pero todavía no tiene
 * las columnas de Tanda 3. Conserva lo persistido y completa con defaults.
 */
async function leerConfiguracionSinTanda3(): Promise<ConfiguracionPlanta | null> {
  const [fila] = await db
    .select({
      nombrePlanta: configuracionPlanta.nombrePlanta,
      zonaHoraria: configuracionPlanta.zonaHoraria,
      leyendaHojaRuta: configuracionPlanta.leyendaHojaRuta,
      destinoQr: configuracionPlanta.destinoQr,
      umbralAlertaDefaultMinutos: configuracionPlanta.umbralAlertaDefaultMinutos,
      politicaEtapaConcurrente: configuracionPlanta.politicaEtapaConcurrente,
      autocerrarOt: configuracionPlanta.autocerrarOt,
      accionNcQms: configuracionPlanta.accionNcQms,
      tpmUmbralAdvertenciaPct: configuracionPlanta.tpmUmbralAdvertenciaPct,
      actualizadoPor: configuracionPlanta.actualizadoPor,
      fechaActualizacion: configuracionPlanta.fechaActualizacion,
    })
    .from(configuracionPlanta)
    .where(eq(configuracionPlanta.id, 1))
    .limit(1);

  if (!fila) return null;

  return {
    ...CONFIGURACION_DEFAULTS,
    nombre_planta: fila.nombrePlanta,
    zona_horaria: fila.zonaHoraria,
    leyenda_hoja_ruta: fila.leyendaHojaRuta,
    destino_qr: fila.destinoQr as DestinoQR,
    umbral_alerta_default_minutos: fila.umbralAlertaDefaultMinutos,
    politica_etapa_concurrente: fila.politicaEtapaConcurrente as PoliticaEtapaConcurrente,
    autocerrar_ot: fila.autocerrarOt,
    accion_nc_qms: fila.accionNcQms as AccionNCQms,
    tpm_umbral_advertencia_pct: fila.tpmUmbralAdvertenciaPct,
    actualizado_por: fila.actualizadoPor,
    fecha_actualizacion: fila.fechaActualizacion?.toISOString() ?? null,
  };
}

/**
 * Fallback cuando la tabla existe pero todavía no tiene las columnas de
 * Tanda 2. Conserva los valores de Tanda 1 y completa el resto con defaults.
 */
async function leerConfiguracionSinTanda2(): Promise<ConfiguracionPlanta | null> {
  const [fila] = await db
    .select({
      nombrePlanta: configuracionPlanta.nombrePlanta,
      zonaHoraria: configuracionPlanta.zonaHoraria,
      leyendaHojaRuta: configuracionPlanta.leyendaHojaRuta,
      destinoQr: configuracionPlanta.destinoQr,
      umbralAlertaDefaultMinutos: configuracionPlanta.umbralAlertaDefaultMinutos,
      politicaEtapaConcurrente: configuracionPlanta.politicaEtapaConcurrente,
      autocerrarOt: configuracionPlanta.autocerrarOt,
      accionNcQms: configuracionPlanta.accionNcQms,
      actualizadoPor: configuracionPlanta.actualizadoPor,
      fechaActualizacion: configuracionPlanta.fechaActualizacion,
    })
    .from(configuracionPlanta)
    .where(eq(configuracionPlanta.id, 1))
    .limit(1);

  if (!fila) return null;

  return {
    ...CONFIGURACION_DEFAULTS,
    nombre_planta: fila.nombrePlanta,
    zona_horaria: fila.zonaHoraria,
    leyenda_hoja_ruta: fila.leyendaHojaRuta,
    destino_qr: fila.destinoQr as DestinoQR,
    umbral_alerta_default_minutos: fila.umbralAlertaDefaultMinutos,
    politica_etapa_concurrente: fila.politicaEtapaConcurrente as PoliticaEtapaConcurrente,
    autocerrar_ot: fila.autocerrarOt,
    accion_nc_qms: fila.accionNcQms as AccionNCQms,
    actualizado_por: fila.actualizadoPor,
    fecha_actualizacion: fila.fechaActualizacion?.toISOString() ?? null,
  };
}

/**
 * Lee la configuración vigente. Si la migración todavía no se aplicó devuelve
 * los valores por defecto en lugar de romper la página.
 */
export async function leerConfiguracionPlanta(): Promise<{
  configuracion: ConfiguracionPlanta;
  persistido: boolean;
}> {
  try {
    const [fila] = await db
      .select()
      .from(configuracionPlanta)
      .where(eq(configuracionPlanta.id, 1))
      .limit(1);

    if (!fila) return { configuracion: CONFIGURACION_DEFAULTS, persistido: false };

    return { configuracion: mapearConfiguracion(fila), persistido: true };
  } catch (error) {
    if (esTablaFaltante(error)) {
      return { configuracion: CONFIGURACION_DEFAULTS, persistido: false };
    }
    if (esColumnaFaltante(error)) {
      try {
        const sinTanda3 = await leerConfiguracionSinTanda3();
        if (sinTanda3 !== null) {
          return { configuracion: sinTanda3, persistido: true };
        }
      } catch {
        // La tabla podría ser anterior a Tanda 2; probamos el fallback mínimo.
      }

      try {
        const parcial = await leerConfiguracionSinTanda2();
        return {
          configuracion: parcial ?? CONFIGURACION_DEFAULTS,
          persistido: parcial !== null,
        };
      } catch {
        return { configuracion: CONFIGURACION_DEFAULTS, persistido: false };
      }
    }
    throw error;
  }
}

/** Upsert de la fila única. Devuelve la configuración persistida. */
export async function guardarConfiguracionPlanta(
  cambios: CambiosConfiguracion,
  actualizadoPor: string,
): Promise<ConfiguracionPlanta> {
  const columnas: Partial<typeof configuracionPlanta.$inferInsert> = {};

  if (cambios.nombre_planta !== undefined) columnas.nombrePlanta = cambios.nombre_planta;
  if (cambios.zona_horaria !== undefined) columnas.zonaHoraria = cambios.zona_horaria;
  if (cambios.leyenda_hoja_ruta !== undefined) {
    columnas.leyendaHojaRuta = cambios.leyenda_hoja_ruta;
  }
  if (cambios.destino_qr !== undefined) columnas.destinoQr = cambios.destino_qr;
  if (cambios.umbral_alerta_default_minutos !== undefined) {
    columnas.umbralAlertaDefaultMinutos = cambios.umbral_alerta_default_minutos;
  }
  if (cambios.politica_etapa_concurrente !== undefined) {
    columnas.politicaEtapaConcurrente = cambios.politica_etapa_concurrente;
  }
  if (cambios.autocerrar_ot !== undefined) columnas.autocerrarOt = cambios.autocerrar_ot;
  if (cambios.accion_nc_qms !== undefined) columnas.accionNcQms = cambios.accion_nc_qms;
  if (cambios.tpm_umbral_advertencia_pct !== undefined) {
    columnas.tpmUmbralAdvertenciaPct = cambios.tpm_umbral_advertencia_pct;
  }
  if (cambios.placa_ancho_estandar_mm !== undefined) {
    columnas.placaAnchoEstandarMm = cambios.placa_ancho_estandar_mm;
  }
  if (cambios.placa_alto_estandar_mm !== undefined) {
    columnas.placaAltoEstandarMm = cambios.placa_alto_estandar_mm;
  }
  if (cambios.desperdicio_placa_pct !== undefined) {
    columnas.desperdicioPlacaPct = cambios.desperdicio_placa_pct;
  }
  if (cambios.exigir_panol_antes_herrajes !== undefined) {
    columnas.exigirPanolAntesHerrajes = cambios.exigir_panol_antes_herrajes;
  }
  if (cambios.exigir_bultos_y_nc_para_entregado !== undefined) {
    columnas.exigirBultosYNcParaEntregado = cambios.exigir_bultos_y_nc_para_entregado;
  }
  if (cambios.densidad_tactil !== undefined) {
    columnas.densidadTactil = cambios.densidad_tactil;
  }
  if (cambios.auto_refresco_segundos !== undefined) {
    columnas.autoRefrescoSegundos = cambios.auto_refresco_segundos;
  }
  if (cambios.etiqueta_ancho_mm !== undefined) {
    columnas.etiquetaAnchoMm = cambios.etiqueta_ancho_mm;
  }
  if (cambios.etiqueta_alto_mm !== undefined) {
    columnas.etiquetaAltoMm = cambios.etiqueta_alto_mm;
  }
  if (cambios.copias_hoja_ruta !== undefined) {
    columnas.copiasHojaRuta = cambios.copias_hoja_ruta;
  }

  const fechaActualizacion = new Date();

  const [fila] = await db
    .insert(configuracionPlanta)
    .values({
      id: 1,
      ...columnas,
      actualizadoPor,
      fechaActualizacion,
    })
    .onConflictDoUpdate({
      target: configuracionPlanta.id,
      set: {
        ...columnas,
        actualizadoPor,
        fechaActualizacion,
      },
    })
    .returning();

  return mapearConfiguracion(fila);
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
