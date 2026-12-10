import { NextResponse } from 'next/server';
import { asc, eq, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { operarios, registrosTiempos } from '@/lib/db/schema';
import { obtenerSesionActual } from '@/lib/auth/session';
import { tieneCapacidad } from '@/lib/auth/permisos';

function normalizar(s: string) {
  return s.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

export async function GET(request: Request) {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const todos = searchParams.get('todos') === '1';

  const [lista, stats] = await Promise.all([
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
  ]);

  const statsMap = new Map(stats.map((s) => [s.nombreNorm, s]));

  const resultado = lista.map((op) => {
    const st = statsMap.get(op.nombre.toLowerCase());
    return {
      id: op.id,
      nombre: op.nombre,
      activo: op.activo,
      fecha_creacion: op.fechaCreacion.toISOString(),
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

  const body = await request.json();
  const nombre = String(body.nombre ?? '').trim();
  if (!nombre) return NextResponse.json({ error: 'El nombre es obligatorio.' }, { status: 400 });

  const [creado] = await db
    .insert(operarios)
    .values({ nombre, nombreNorm: normalizar(nombre), activo: true })
    .returning();

  return NextResponse.json(
    {
      operario: {
        id: creado.id,
        nombre: creado.nombre,
        activo: creado.activo,
        fecha_creacion: creado.fechaCreacion.toISOString(),
      },
    },
    { status: 201 },
  );
}