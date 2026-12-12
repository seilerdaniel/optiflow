import { and, asc, eq } from 'drizzle-orm';

import { db } from '@/lib/db';
import { catalogosOperativos } from '@/lib/db/schema';
import type { CatalogoOperativo, TipoCatalogoOperativo } from '@/types/optiflow';

export const TIPOS_CATALOGO: readonly TipoCatalogoOperativo[] = [
  'motivo_pausa',
  'tipo_falla_qms',
];

interface CatalogoDefault {
  nombre: string;
  aplica_reproceso: boolean;
}

export const MOTIVOS_PAUSA_DEFAULT: readonly CatalogoDefault[] = [
  { nombre: 'Falta de herrajes', aplica_reproceso: false },
  { nombre: 'Error de plano', aplica_reproceso: true },
  { nombre: 'Ajuste de herramienta', aplica_reproceso: false },
  { nombre: 'Rotura de placa', aplica_reproceso: true },
  { nombre: 'Otro', aplica_reproceso: true },
];

export const TIPOS_FALLA_DEFAULT: readonly CatalogoDefault[] = [
  { nombre: 'Rotura de placa / Astillado', aplica_reproceso: true },
  { nombre: 'Error de veta', aplica_reproceso: true },
  { nombre: 'Defecto de laca / Lustre', aplica_reproceso: true },
  { nombre: 'Falla de mecanizado / Cota', aplica_reproceso: true },
  { nombre: 'Error de plano', aplica_reproceso: true },
  { nombre: 'Otro', aplica_reproceso: true },
];

export function esTipoCatalogo(valor: unknown): valor is TipoCatalogoOperativo {
  return typeof valor === 'string' && TIPOS_CATALOGO.includes(valor as TipoCatalogoOperativo);
}

function defaultsDe(tipo: TipoCatalogoOperativo): readonly CatalogoDefault[] {
  return tipo === 'motivo_pausa' ? MOTIVOS_PAUSA_DEFAULT : TIPOS_FALLA_DEFAULT;
}

function catalogoFallback(tipo: TipoCatalogoOperativo): CatalogoOperativo[] {
  return defaultsDe(tipo).map((item, index) => ({
    id: -(index + 1),
    tipo,
    nombre: item.nombre,
    activo: true,
    aplica_reproceso: item.aplica_reproceso,
    orden: index,
    fecha_creacion: null,
    fecha_actualizacion: null,
  }));
}

function mapearCatalogo(fila: typeof catalogosOperativos.$inferSelect): CatalogoOperativo {
  return {
    id: fila.id,
    tipo: fila.tipo as TipoCatalogoOperativo,
    nombre: fila.nombre,
    activo: fila.activo,
    aplica_reproceso: fila.aplicaReproceso,
    orden: fila.orden,
    fecha_creacion: fila.fechaCreacion?.toISOString() ?? null,
    fecha_actualizacion: fila.fechaActualizacion?.toISOString() ?? null,
  };
}

export function esTablaFaltante(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === '42P01'
  );
}

/**
 * Lee catálogos. Si la migración de Tanda 2 no corrió, devuelve defaults con
 * ids negativos y `persistido: false` para que la UI no intente editarlos.
 */
export async function leerCatalogos(opciones: {
  tipo?: TipoCatalogoOperativo;
  incluirInactivos?: boolean;
} = {}): Promise<{ catalogos: CatalogoOperativo[]; persistido: boolean }> {
  const { tipo, incluirInactivos = false } = opciones;

  try {
    const condiciones = [];
    if (tipo) condiciones.push(eq(catalogosOperativos.tipo, tipo));
    if (!incluirInactivos) condiciones.push(eq(catalogosOperativos.activo, true));

    const filas = await db
      .select()
      .from(catalogosOperativos)
      .where(condiciones.length > 0 ? and(...condiciones) : undefined)
      .orderBy(asc(catalogosOperativos.tipo), asc(catalogosOperativos.orden), asc(catalogosOperativos.id));

    return { catalogos: filas.map(mapearCatalogo), persistido: true };
  } catch (error) {
    if (!esTablaFaltante(error)) throw error;

    const tipos = tipo ? [tipo] : [...TIPOS_CATALOGO];
    return {
      catalogos: tipos.flatMap((t) => catalogoFallback(t)),
      persistido: false,
    };
  }
}

/** Nombres activos de un catálogo; incluye defaults si falta la migración. */
export async function nombresCatalogoActivo(tipo: TipoCatalogoOperativo): Promise<string[]> {
  const { catalogos } = await leerCatalogos({ tipo });
  return catalogos.filter((item) => item.activo).map((item) => item.nombre);
}

export type ValidacionCatalogo =
  | {
      ok: true;
      datos: {
        tipo: TipoCatalogoOperativo;
        nombre: string;
        activo: boolean;
        aplica_reproceso: boolean;
        orden: number;
      };
    }
  | { ok: false; error: string; status: number };

export function validarCatalogo(
  body: Record<string, unknown>,
  tipoForzado?: TipoCatalogoOperativo,
): ValidacionCatalogo {
  const tipoRaw = tipoForzado ?? body.tipo;
  if (!esTipoCatalogo(tipoRaw)) {
    return { ok: false, error: 'El tipo de catálogo no es válido.', status: 400 };
  }

  const nombre = typeof body.nombre === 'string' ? body.nombre.trim() : '';
  if (!nombre || nombre.length > 120) {
    return {
      ok: false,
      error: 'El nombre es obligatorio y admite hasta 120 caracteres.',
      status: 400,
    };
  }

  if ('activo' in body && typeof body.activo !== 'boolean') {
    return { ok: false, error: 'El estado activo debe ser verdadero o falso.', status: 400 };
  }

  if ('aplica_reproceso' in body && typeof body.aplica_reproceso !== 'boolean') {
    return {
      ok: false,
      error: 'La marca de reproceso/FTT debe ser verdadera o falsa.',
      status: 400,
    };
  }

  if ('orden' in body) {
    const orden = body.orden;
    if (typeof orden !== 'number' || !Number.isInteger(orden) || orden < 0) {
      return { ok: false, error: 'El orden debe ser un entero no negativo.', status: 400 };
    }
  }

  return {
    ok: true,
    datos: {
      tipo: tipoRaw,
      nombre,
      activo: typeof body.activo === 'boolean' ? body.activo : true,
      aplica_reproceso:
        tipoRaw === 'motivo_pausa'
          ? typeof body.aplica_reproceso === 'boolean'
            ? body.aplica_reproceso
            : false
          : true,
      orden: typeof body.orden === 'number' ? body.orden : 0,
    },
  };
}

export async function crearCatalogo(
  datos: Extract<ValidacionCatalogo, { ok: true }>['datos'],
): Promise<CatalogoOperativo> {
  const [fila] = await db
    .insert(catalogosOperativos)
    .values({
      tipo: datos.tipo,
      nombre: datos.nombre,
      activo: datos.activo,
      aplicaReproceso: datos.aplica_reproceso,
      orden: datos.orden,
      fechaActualizacion: new Date(),
    })
    .returning();

  return mapearCatalogo(fila);
}

export async function obtenerCatalogo(id: number): Promise<CatalogoOperativo | null> {
  const [fila] = await db
    .select()
    .from(catalogosOperativos)
    .where(eq(catalogosOperativos.id, id))
    .limit(1);

  return fila ? mapearCatalogo(fila) : null;
}

export async function actualizarCatalogo(
  id: number,
  datos: Extract<ValidacionCatalogo, { ok: true }>['datos'],
): Promise<CatalogoOperativo | null> {
  const [fila] = await db
    .update(catalogosOperativos)
    .set({
      nombre: datos.nombre,
      activo: datos.activo,
      aplicaReproceso: datos.aplica_reproceso,
      orden: datos.orden,
      fechaActualizacion: new Date(),
    })
    .where(eq(catalogosOperativos.id, id))
    .returning();

  return fila ? mapearCatalogo(fila) : null;
}

export async function eliminarCatalogo(id: number): Promise<boolean> {
  const [fila] = await db
    .delete(catalogosOperativos)
    .where(eq(catalogosOperativos.id, id))
    .returning({ id: catalogosOperativos.id });

  return Boolean(fila);
}

export function esConflictoUnico(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === '23505'
  );
}
