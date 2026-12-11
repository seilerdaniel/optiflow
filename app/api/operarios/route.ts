import { NextResponse } from 'next/server';
import { asc, eq, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { operarios, registrosTiempos, sectores } from '@/lib/db/schema';
import { obtenerSesionActual } from '@/lib/auth/session';
import { tieneCapacidad } from '@/lib/auth/permisos';

function normalizar(s: string) {
  return s.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function parseSectorId(valor: unknown): number | null {
  if (valor === null || valor === undefined || valor === '') return null;
  const n = Number(valor);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

export async function GET(request: Request) {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const todos = searchParams.get('todos') === '1';

  const [lista, stats, listaSectores] = await Promise.all([
    todos
      ? db.select().from(operarios).orderBy(asc(operarios.nombre))
      : db.select().from(operarios).where(eq(operarios.activo, true)).orderBy(asc(operarios.nombre)),
    db
      .select({
        nombreNorm: sql<string>`lower(${registrosTiempos.operarioNombre})`,
        etapas: sql<number>`count(*)::int`,
        abiertas: sql<number>`count(*) filter (where ${registrosTiempos.estadoEtapa} in ('En Proceso', 'Pausado'))::int`,
        ultima: sql<string>`max(${registrosTiempos.fechaHoraInicio})`,
      })
      .from(registrosTiempos)
      .groupBy(sql`lower(${registrosTiempos.operarioNombre})`),
    db.select({ id: sectores.id, nombre: sectores.nombreSector }).from(sectores),
  ]);

  const statsMap = new Map(stats.map((s) => [s.nombreNorm, s]));
  const sectorMap = new Map(listaSectores.map((s) => [s.id, s.nombre]));

  const resultado = lista.map((op) => {
    const st = statsMap.get(op.nombre.toLowerCase());
    return {
      id: op.id,
      nombre: op.nombre,
      activo: op.activo,
      fecha_creacion: op.fechaCreacion.toISOString(),
      sector_habitual_id: op.sectorHabitualId ?? null,
      sector_habitual_nombre: op.sectorHabitualId ? (sectorMap.get(op.sectorHabitualId) ?? null) : null,
      es_encargado: op.esEncargado,
      etapas: st ? Number(st.etapas) : 0,
      etapas_abiertas: st ? Number(st.abiertas) : 0,
      ultima_actividad: st?.ultima ?? null,
    };
  });

  return NextResponse.json({ total: resultado.length, operarios: resultado });
}

export async function POST(request: Request) {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });
  if (!tieneCapacidad(sesion.rol, 'gestionar_maestros')) {
    return NextResponse.json({ error: 'Sin permisos de gestión.' }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 });
  }

  const nombre = String(body.nombre ?? '').trim();
  if (!nombre) return NextResponse.json({ error: 'El nombre es obligatorio.' }, { status: 400 });

  const sectorHabitualId = parseSectorId(body.sector_habitual_id);
  if (body.sector_habitual_id && !sectorHabitualId) {
    return NextResponse.json({ error: 'Sector habitual inválido.' }, { status: 400 });
  }

  const nombreNorm = normalizar(nombre);
  const [existente] = await db
    .select({ id: operarios.id, nombre: operarios.nombre })
    .from(operarios)
    .where(eq(operarios.nombreNorm, nombreNorm))
    .limit(1);
  if (existente) {
    return NextResponse.json(
      { error: `Ya existe un operario con ese nombre (#${existente.id} ${existente.nombre}).` },
      { status: 409 },
    );
  }

  const [creado] = await db
    .insert(operarios)
    .values({
      nombre,
      nombreNorm,
      sectorHabitualId,
      esEncargado: Boolean(body.es_encargado),
      activo: true,
    })
    .returning();

  const [sector] = sectorHabitualId
    ? await db
        .select({ nombre: sectores.nombreSector })
        .from(sectores)
        .where(eq(sectores.id, sectorHabitualId))
        .limit(1)
    : [];

  return NextResponse.json(
    {
      operario: {
        id: creado.id,
        nombre: creado.nombre,
        activo: creado.activo,
        fecha_creacion: creado.fechaCreacion.toISOString(),
        sector_habitual_id: creado.sectorHabitualId ?? null,
        sector_habitual_nombre: sector?.nombre ?? null,
        es_encargado: creado.esEncargado,
      },
    },
    { status: 201 },
  );
}
