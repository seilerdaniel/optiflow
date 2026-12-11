import { NextResponse } from 'next/server';
import { and, eq, ne, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { registrosTiempos, sectores, seguimientoPiezas } from '@/lib/db/schema';
import { obtenerSesionActual } from '@/lib/auth/session';
import { tieneCapacidad } from '@/lib/auth/permisos';
import { mapearSectorAPI } from '@/lib/flujo/servicio';
import type { LineaArea } from '@/types/optiflow';

const LINEAS: readonly LineaArea[] = ['Placares', 'Cocinas', 'Compartido', 'General'];
const CLAVES = new Set(['vidrio', 'lustre', 'herreria', 'especiales']);

function parseId(raw: string): number | null {
  if (!/^\d+$/.test(raw.trim())) return null;
  const n = Number(raw.trim());
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

function texto(valor: unknown, max: number): string | null {
  if (typeof valor !== 'string') return null;
  const limpio = valor.trim();
  return limpio ? limpio.slice(0, max) : null;
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });
  if (!tieneCapacidad(sesion.rol, 'gestionar_maestros')) {
    return NextResponse.json({ error: 'Sin permisos de gestión.' }, { status: 403 });
  }

  const { id } = await params;
  const sectorId = parseId(id);
  if (!sectorId) return NextResponse.json({ error: 'ID inválido.' }, { status: 400 });

  const [actual] = await db.select().from(sectores).where(eq(sectores.id, sectorId)).limit(1);
  if (!actual) return NextResponse.json({ error: 'Sector no encontrado.' }, { status: 404 });

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 });
  }

  const updates: Partial<typeof sectores.$inferInsert> = {};

  if ('nombre_sector' in body) {
    const nombre = texto(body.nombre_sector, 120);
    if (!nombre) return NextResponse.json({ error: 'El nombre del sector es obligatorio.' }, { status: 400 });
    const [choque] = await db
      .select({ id: sectores.id })
      .from(sectores)
      .where(and(eq(sectores.nombreSector, nombre), ne(sectores.id, sectorId)))
      .limit(1);
    if (choque) {
      return NextResponse.json(
        { error: `Ya existe otro sector con ese nombre (#${choque.id}).` },
        { status: 409 },
      );
    }
    updates.nombreSector = nombre;
  }

  if ('nombre_corto' in body) {
    const corto = texto(body.nombre_corto, 60);
    if (!corto) return NextResponse.json({ error: 'El nombre corto es obligatorio.' }, { status: 400 });
    updates.nombreCorto = corto;
  }

  if ('linea_area' in body) {
    const linea = texto(body.linea_area, 20) as LineaArea | null;
    if (!linea || !LINEAS.includes(linea)) {
      return NextResponse.json({ error: 'Línea/área inválida.' }, { status: 400 });
    }
    updates.lineaArea = linea;
  }

  if ('orden_flujo' in body) {
    const orden = Number(body.orden_flujo);
    if (!Number.isInteger(orden) || orden < 0) {
      return NextResponse.json({ error: 'Orden de flujo inválido.' }, { status: 400 });
    }
    updates.ordenFlujo = orden;
  }

  if ('es_compartido' in body) updates.esCompartido = Boolean(body.es_compartido);

  if ('clave_especial' in body) {
    const clave = texto(body.clave_especial, 30);
    if (clave && !CLAVES.has(clave)) {
      return NextResponse.json(
        { error: 'Clave especial inválida. Valores permitidos: vidrio, lustre, herreria, especiales.' },
        { status: 400 },
      );
    }
    updates.claveEspecial = clave;
  }

  if ('operarios_sugeridos' in body) updates.operariosSugeridos = texto(body.operarios_sugeridos, 500);

  if ('umbral_alerta_minutos' in body) {
    const umbral = Number(body.umbral_alerta_minutos);
    if (!Number.isInteger(umbral) || umbral < 0) {
      return NextResponse.json({ error: 'Umbral de alerta inválido.' }, { status: 400 });
    }
    updates.umbralAlertaMinutos = umbral;
  }

  if ('activo' in body) updates.activo = Boolean(body.activo);

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: 'No hay cambios para aplicar.' }, { status: 400 });
  }

  const [editado] = await db
    .update(sectores)
    .set(updates)
    .where(eq(sectores.id, sectorId))
    .returning();

  return NextResponse.json({ ok: true, sector: mapearSectorAPI(editado) });
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });
  if (!tieneCapacidad(sesion.rol, 'gestionar_maestros')) {
    return NextResponse.json({ error: 'Sin permisos de gestión.' }, { status: 403 });
  }

  const { id } = await params;
  const sectorId = parseId(id);
  if (!sectorId) return NextResponse.json({ error: 'ID inválido.' }, { status: 400 });

  const [actual] = await db.select().from(sectores).where(eq(sectores.id, sectorId)).limit(1);
  if (!actual) return NextResponse.json({ error: 'Sector no encontrado.' }, { status: 404 });

  const [[registros], [piezas]] = await Promise.all([
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(registrosTiempos)
      .where(eq(registrosTiempos.sectorId, sectorId)),
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(seguimientoPiezas)
      .where(eq(seguimientoPiezas.sectorActualId, sectorId)),
  ]);

  const totalRegistros = Number(registros?.total ?? 0);
  const totalPiezas = Number(piezas?.total ?? 0);

  if (totalRegistros > 0 || totalPiezas > 0) {
    return NextResponse.json(
      {
        error: `El sector tiene ${totalRegistros} registro(s) de tiempo y ${totalPiezas} pieza(s) asociadas. Desactivalo para conservar el historial.`,
        puede_desactivar: true,
      },
      { status: 409 },
    );
  }

  await db.delete(sectores).where(eq(sectores.id, sectorId));
  return NextResponse.json({ ok: true, id: sectorId, eliminado: true });
}
