import { NextResponse } from 'next/server';
import { asc, eq, inArray } from 'drizzle-orm';
import { db } from '@/lib/db';
import { ordenesTrabajo, registrosTiempos, sectores } from '@/lib/db/schema';
import { obtenerSesionActual } from '@/lib/auth/session';
import { tieneCapacidad } from '@/lib/auth/permisos';
import { mapearSectorAPI } from '@/lib/flujo/servicio';

export async function GET(request: Request) {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const todos = searchParams.get('todos') === '1';

  const [filas, abiertas] = await Promise.all([
    todos
      ? db.select().from(sectores).orderBy(asc(sectores.ordenFlujo), asc(sectores.id))
      : db
          .select()
          .from(sectores)
          .where(eq(sectores.activo, true))
          .orderBy(asc(sectores.ordenFlujo), asc(sectores.id)),
    db
      .select({ sectorId: registrosTiempos.sectorId, numeroOt: ordenesTrabajo.numeroOt })
      .from(registrosTiempos)
      .innerJoin(ordenesTrabajo, eq(registrosTiempos.otId, ordenesTrabajo.id))
      .where(inArray(registrosTiempos.estadoEtapa, ['En Proceso', 'Pausado'])),
  ]);

  const abiertasPorSector = new Map<number, string[]>();
  for (const row of abiertas) {
    const arr = abiertasPorSector.get(row.sectorId) ?? [];
    arr.push(row.numeroOt);
    abiertasPorSector.set(row.sectorId, arr);
  }

  const lista = filas.map((f) => mapearSectorAPI(f, abiertasPorSector));
  return NextResponse.json({
    total: lista.length,
    incluye_inactivos: todos,
    sectores: lista,
  });
}

export async function POST(request: Request) {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });
  if (!tieneCapacidad(sesion.rol, 'gestionar_maestros')) {
    return NextResponse.json({ error: 'Sin permisos de gestión.' }, { status: 403 });
  }

  const body = await request.json();
  const nombreSector = String(body.nombre_sector ?? '').trim();
  const nombreCorto = String(body.nombre_corto ?? nombreSector).trim();

  if (!nombreSector) {
    return NextResponse.json({ error: 'El nombre del sector es obligatorio.' }, { status: 400 });
  }

  const lineaArea = body.linea_area ?? 'General';
  const [creado] = await db
    .insert(sectores)
    .values({
      nombreSector,
      nombreCorto,
      lineaArea,
      ordenFlujo: Number(body.orden_flujo ?? 0),
      // Un sector 'Compartido' siempre debe estar marcado como compartido; de lo
      // contrario el motor de flujo lo descarta para ambas líneas.
      esCompartido: lineaArea === 'Compartido' || Boolean(body.es_compartido),
      claveEspecial: body.clave_especial || null,
      operariosSugeridos: body.operarios_sugeridos || null,
      activo: true,
    })
    .returning();

  return NextResponse.json({ sector: mapearSectorAPI(creado) }, { status: 201 });
}