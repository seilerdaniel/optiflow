import { desc, eq, sql } from 'drizzle-orm';

import { db, pool } from '@/lib/db';
import {
  auditLogs,
  noConformidades,
  ordenesTrabajo,
  sesiones,
  usuarios,
} from '@/lib/db/schema';
import type {
  AuditoriaResponse,
  EstadoSistema,
  EventoAuditoria,
} from '@/types/optiflow';

interface RegistroAuditoria {
  usuarioId: number | null;
  entidad: string;
  entidadId: number | null;
  accion: string;
  detalle?: Record<string, unknown> | null;
}

function esTablaFaltante(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === '42P01'
  );
}

function mensajeError(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'object' && error !== null && 'message' in error) {
    return String((error as { message?: unknown }).message);
  }
  return 'Error desconocido de base de datos.';
}

/**
 * Guarda un evento de auditoría. Es best-effort: si la tabla todavía no existe
 * o la escritura falla, la operación principal no se interrumpe.
 */
export async function registrarAuditoria(registro: RegistroAuditoria): Promise<void> {
  try {
    await db.insert(auditLogs).values({
      usuarioId: registro.usuarioId,
      entidad: registro.entidad,
      entidadId: registro.entidadId,
      accion: registro.accion,
      detalleJson: registro.detalle ? JSON.stringify(registro.detalle) : null,
    });
  } catch (error) {
    if (!esTablaFaltante(error)) {
      console.error('[auditoria] no se pudo registrar el evento', error);
    }
  }
}

function parsearDetalle(valor: string | null): Record<string, unknown> | null {
  if (!valor) return null;
  try {
    const parsed: unknown = JSON.parse(valor);
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return { texto: valor };
  }
}

export async function listarEventosAuditoria(
  limite = 50,
): Promise<{ eventos: EventoAuditoria[]; persistido: boolean }> {
  try {
    const filas = await db
      .select({
        id: auditLogs.id,
        usuarioId: auditLogs.usuarioId,
        usuario: usuarios.usuario,
        entidad: auditLogs.entidad,
        entidadId: auditLogs.entidadId,
        accion: auditLogs.accion,
        detalleJson: auditLogs.detalleJson,
        creadoEn: auditLogs.creadoEn,
      })
      .from(auditLogs)
      .leftJoin(usuarios, eq(auditLogs.usuarioId, usuarios.id))
      .orderBy(desc(auditLogs.creadoEn), desc(auditLogs.id))
      .limit(limite);

    return {
      eventos: filas.map((fila) => ({
        id: fila.id,
        usuario_id: fila.usuarioId,
        usuario: fila.usuario ?? null,
        entidad: fila.entidad,
        entidad_id: fila.entidadId,
        accion: fila.accion,
        detalle: parsearDetalle(fila.detalleJson),
        creado_en: fila.creadoEn.toISOString(),
      })),
      persistido: true,
    };
  } catch (error) {
    if (!esTablaFaltante(error)) throw error;
    return { eventos: [], persistido: false };
  }
}

async function contarTabla(
  nombre: 'ordenes_trabajo' | 'no_conformidades' | 'usuarios' | 'sesiones' | 'audit_logs',
): Promise<number | null> {
  try {
    const tabla =
      nombre === 'ordenes_trabajo'
        ? ordenesTrabajo
        : nombre === 'no_conformidades'
          ? noConformidades
          : nombre === 'usuarios'
            ? usuarios
            : nombre === 'sesiones'
              ? sesiones
              : auditLogs;

    const [fila] = await db
      .select({ total: sql<number>`count(*)::int` })
      .from(tabla)
      .limit(1);

    return Number(fila?.total ?? 0);
  } catch {
    return null;
  }
}

export async function diagnosticarSistema(): Promise<EstadoSistema> {
  const inicio = Date.now();
  let conectada = false;
  let latencia: number | null = null;
  let errorDb: string | null = null;

  try {
    await pool.query('select 1');
    conectada = true;
    latencia = Date.now() - inicio;
  } catch (error) {
    errorDb = mensajeError(error);
  }

  const [ordenes, ncs, usuariosTotal, sesionesTotal, auditoriaTotal] = conectada
    ? await Promise.all([
        contarTabla('ordenes_trabajo'),
        contarTabla('no_conformidades'),
        contarTabla('usuarios'),
        contarTabla('sesiones'),
        contarTabla('audit_logs'),
      ])
    : [null, null, null, null, null];

  return {
    base_datos: {
      conectada,
      latencia_ms: latencia,
      error: errorDb,
    },
    entorno: {
      node: process.version,
      entorno: process.env.VERCEL_ENV ?? process.env.NODE_ENV ?? 'development',
      region: process.env.VERCEL_REGION ?? 'local',
      uptime_segundos: Math.round(process.uptime()),
      fecha_servidor: new Date().toISOString(),
    },
    tablas: {
      ordenes_trabajo: ordenes,
      no_conformidades: ncs,
      usuarios: usuariosTotal,
      sesiones: sesionesTotal,
      audit_logs: auditoriaTotal,
    },
    exportacion: {
      formatos: ['json'],
      ruta: '/api/auditoria?formato=json',
      eventos_disponibles: auditoriaTotal ?? 0,
    },
  };
}

export async function leerAuditoria(limite = 50): Promise<AuditoriaResponse> {
  const [{ eventos, persistido }, sistema] = await Promise.all([
    listarEventosAuditoria(limite),
    diagnosticarSistema(),
  ]);

  return { eventos, persistido, sistema };
}
