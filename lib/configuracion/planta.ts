import { eq } from 'drizzle-orm';

import { db } from '@/lib/db';
import { configuracionPlanta } from '@/lib/db/schema';
import type {
  AccionNCQms,
  ConfiguracionPlanta,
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

  return { ok: true, cambios };
}
