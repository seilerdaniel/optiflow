import { NextResponse } from 'next/server';
import { and, eq, ne, or, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { operarios, registrosTiempos, sectores } from '@/lib/db/schema';
import { obtenerSesionActual } from '@/lib/auth/session';
import { tieneCapacidad } from '@/lib/auth/permisos';

function normalizar(s: string) {
  return s.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function parseId(raw: string): number | null {
  if (!/^\d+$/.test(raw.trim())) return null;
  const n = Number(raw.trim());
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

function parseSectorId(valor: unknown): number | null {
  if (valor === null || valor === undefined || valor === '') return null;
  const n = Number(valor);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });
  if (!tieneCapacidad(sesion.rol, 'gestionar_maestros')) {
    return NextResponse.json({ error: 'Sin permisos de gestión.' }, { status: 403 });
  }

  const { id } = await params;
  const operarioId = parseId(id);
  if (!operarioId) return NextResponse.json({ error: 'ID inválido.' }, { status: 400 });

  const [actual] = await db.select().from(operarios).where(eq(operarios.id, operarioId)).limit(1);
  if (!actual) return NextResponse.json({ error: 'Operario no encontrado.' }, { status: 404 });

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 });
  }

  const updates: Partial<typeof operarios.$inferInsert> = {};

  if ('nombre' in body) {
    const nombre = String(body.nombre ?? '').trim();
    if (!nombre) return NextResponse.json({ error: 'El nombre es obligatorio.' }, { status: 400 });
    const nombreNorm = normalizar(nombre);
    const [choque] = await db
      .select({ id: operarios.id })
      .from(operarios)
      .where(and(eq(operarios.nombreNorm, nombreNorm), ne(operarios.id, operarioId)))
      .limit(1);
    if (choque) {
      return NextResponse.json(
        { error: `Ya existe otro operario con ese nombre (#${choque.id}).` },
        { status: 409 },
      );
    }
    updates.nombre = nombre;
    updates.nombreNorm = nombreNorm;
  }

  if ('sector_habitual_id' in body) {
    const sectorId = parseSectorId(body.sector_habitual_id);
    if (body.sector_habitual_id && !sectorId) {
      return NextResponse.json({ error: 'Sector habitual inválido.' }, { status: 400 });
    }
    if (sectorId) {
      const [sector] = await db
        .select({ id: sectores.id })
        .from(sectores)
        .where(eq(sectores.id, sectorId))
        .limit(1);
      if (!sector) return NextResponse.json({ error: 'Sector habitual inexistente.' }, { status: 400 });
    }
    updates.sectorHabitualId = sectorId;
  }

  if ('es_encargado' in body) updates.esEncargado = Boolean(body.es_encargado);
  if ('activo' in body) updates.activo = Boolean(body.activo);

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: 'No hay cambios para aplicar.' }, { status: 400 });
  }

  const [editado] = await db
    .update(operarios)
    .set(updates)
    .where(eq(operarios.id, operarioId))
    .returning();

  const [sector] = editado.sectorHabitualId
    ? await db
        .select({ nombre: sectores.nombreSector })
        .from(sectores)
        .where(eq(sectores.id, editado.sectorHabitualId))
        .limit(1)
    : [];

  return NextResponse.json({
    ok: true,
    operario: {
      id: editado.id,
      nombre: editado.nombre,
      activo: editado.activo,
      fecha_creacion: editado.fechaCreacion.toISOString(),
      sector_habitual_id: editado.sectorHabitualId ?? null,
      sector_habitual_nombre: sector?.nombre ?? null,
      es_encargado: editado.esEncargado,
    },
  });
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });
  if (!tieneCapacidad(sesion.rol, 'gestionar_maestros')) {
    return NextResponse.json({ error: 'Sin permisos de gestión.' }, { status: 403 });
  }

  const { id } = await params;
  const operarioId = parseId(id);
  if (!operarioId) return NextResponse.json({ error: 'ID inválido.' }, { status: 400 });

  const [actual] = await db.select().from(operarios).where(eq(operarios.id, operarioId)).limit(1);
  if (!actual) return NextResponse.json({ error: 'Operario no encontrado.' }, { status: 404 });

  // Integridad: si el operario tiene fichajes históricos, borrarlo perdería la
  // vinculación (registros_tiempos.operario_id es SET NULL). Se bloquea el
  // borrado destructivo y se ofrece la baja lógica.
  const [{ total }] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(registrosTiempos)
    .where(
      or(
        eq(registrosTiempos.operarioId, operarioId),
        eq(sql`lower(${registrosTiempos.operarioNombre})`, normalizar(actual.nombre)),
      ),
    );

  if (Number(total) > 0) {
    return NextResponse.json(
      {
        error: `El operario tiene ${total} registro(s) de tiempo asociados. Desactivalo para conservar el historial.`,
        puede_desactivar: true,
      },
      { status: 409 },
    );
  }

  await db.delete(operarios).where(eq(operarios.id, operarioId));
  return NextResponse.json({ ok: true, id: operarioId, eliminado: true });
}
