import { eq } from 'drizzle-orm';

import { db } from '@/lib/db';
import { configuracionPlanta } from '@/lib/db/schema';
import {
  CONFIGURACION_DEFAULTS,
  type CambiosConfiguracion,
} from '@/lib/configuracion/planta-validacion';
import type {
  AccionNCQms,
  ConfiguracionPlanta,
  DensidadTactil,
  DestinoQR,
  PoliticaEtapaConcurrente,
} from '@/types/optiflow';

/**
 * La validación y los defaults viven en `planta-validacion.ts` (sin acceso a
 * base de datos). Se reexportan para conservar la API pública existente.
 */
export * from '@/lib/configuracion/planta-validacion';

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
