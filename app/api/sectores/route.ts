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

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'El cuerpo de la solicitud es inválido.' }, { status: 400 });
  }

  const nombreSector = String(body.nombre_sector ?? '').trim();
  const nombreCorto = String(body.nombre_corto ?? nombreSector).trim();

  if (!nombreSector) {
    return NextResponse.json({ error: 'El nombre del sector es obligatorio.' }, { status: 400 });
  }

  const lineaAreaRaw = String(body.linea_area ?? 'General');
  if (!['Placares', 'Cocinas', 'Compartido', 'General'].includes(lineaAreaRaw)) {
    return NextResponse.json({ error: 'Línea/área inválida.' }, { status: 400 });
  }
  const lineaArea = lineaAreaRaw as 'Placares' | 'Cocinas' | 'Compartido' | 'General';

  const [existente] = await db
    .select({ id: sectores.id })
    .from(sectores)
    .where(eq(sectores.nombreSector, nombreSector))
    .limit(1);
  if (existente) {
    return NextResponse.json(
      { error: `Ya existe un sector con ese nombre (#${existente.id}).` },
      { status: 409 },
    );
  }

  const umbral = Number(body.umbral_alerta_minutos ?? 240);
  if (!Number.isInteger(umbral) || umbral < 0) {
    return NextResponse.json({ error: 'Umbral de alerta inválido.' }, { status: 400 });
  }

  const claveEspecial = body.clave_especial ? String(body.clave_especial) : null;
  if (claveEspecial && !['vidrio', 'lustre', 'herreria', 'especiales'].includes(claveEspecial)) {
    return NextResponse.json({ error: 'Clave especial inválida.' }, { status: 400 });
  }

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
      claveEspecial,
      operariosSugeridos: body.operarios_sugeridos ? String(body.operarios_sugeridos) : null,
      umbralAlertaMinutos: umbral,
      activo: true,
    })
    .returning();

  return NextResponse.json({ sector: mapearSectorAPI(creado) }, { status: 201 });
}