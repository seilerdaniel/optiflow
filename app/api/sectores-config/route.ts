import { NextResponse } from 'next/server';
import { asc, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { etapasSector, sectores } from '@/lib/db/schema';
import { limpiarTexto, requerirGestion, requerirSesion } from '@/lib/seguimiento/helpers';

export async function GET() {
  const auth = await requerirSesion();
  if (auth.error) return auth.error;

  const [listaSectores, listaEtapas] = await Promise.all([
    db.select().from(sectores).orderBy(asc(sectores.ordenFlujo), asc(sectores.id)),
    db.select().from(etapasSector).orderBy(asc(etapasSector.orden), asc(etapasSector.id)),
  ]);

  const etapasPorSector = new Map<number, typeof listaEtapas>();
  for (const et of listaEtapas) {
    const arr = etapasPorSector.get(et.sectorId) ?? [];
    arr.push(et);
    etapasPorSector.set(et.sectorId, arr);
  }

  return NextResponse.json({
    sectores: listaSectores.map((s) => ({
      ...s,
      etapas: etapasPorSector.get(s.id) ?? [],
    })),
  });
}

export async function POST(request: Request) {
  const auth = await requerirGestion();
  if (auth.error) return auth.error;

  const body = await request.json().catch(() => null);
  const nombreSector = limpiarTexto(body?.nombre_sector, 100);
  if (!nombreSector) {
    return NextResponse.json({ error: 'El nombre del sector es obligatorio.' }, { status: 400 });
  }

  const nombreCorto = limpiarTexto(body?.nombre_corto, 40) ?? nombreSector.slice(0, 24);
  const lineaAreaSolicitada = limpiarTexto(body?.linea_area, 30);
  const lineaArea =
    lineaAreaSolicitada === 'Placares' ||
    lineaAreaSolicitada === 'Cocinas' ||
    lineaAreaSolicitada === 'General' ||
    lineaAreaSolicitada === 'Compartido'
      ? lineaAreaSolicitada
      : 'Compartido';
  const ordenFlujo = Number(body?.orden_flujo ?? 50) || 50;

  const [creado] = await db
    .insert(sectores)
    .values({
      nombreSector,
      nombreCorto,
      lineaArea,
      ordenFlujo,
      esCompartido: lineaArea === 'Compartido' || lineaArea === 'General',
      operariosSugeridos: limpiarTexto(body?.operarios_sugeridos, 160),
      activo: true,
    })
    .returning();

  // Etapas base sugeridas al crear un sector nuevo
  await db.insert(etapasSector).values([
    { sectorId: creado.id, nombreEtapa: 'Pendiente / En cola', orden: 1, colorBadge: 'amber' },
    { sectorId: creado.id, nombreEtapa: 'En proceso', orden: 2, colorBadge: 'blue' },
    {
      sectorId: creado.id,
      nombreEtapa: 'Completado en sector',
      orden: 3,
      colorBadge: 'emerald',
      esTerminal: true,
    },
  ]);

  return NextResponse.json({ ok: true, sector: creado }, { status: 201 });
}

export async function PATCH(request: Request) {
  const auth = await requerirGestion();
  if (auth.error) return auth.error;

  const body = await request.json().catch(() => null);
  const id = Number(body?.id);
  if (!id) return NextResponse.json({ error: 'ID de sector requerido.' }, { status: 400 });

  const nombreSector = limpiarTexto(body?.nombre_sector, 100);
  const lineaArea = limpiarTexto(body?.linea_area, 30);
  const [actualizado] = await db
    .update(sectores)
    .set({
      ...(nombreSector ? { nombreSector } : {}),
      ...(body?.nombre_corto ? { nombreCorto: limpiarTexto(body.nombre_corto, 40)! } : {}),
      ...(lineaArea === 'Placares' || lineaArea === 'Cocinas' || lineaArea === 'Compartido' || lineaArea === 'General'
        ? { lineaArea }
        : {}),
      ...(typeof body?.orden_flujo === 'number' ? { ordenFlujo: body.orden_flujo } : {}),
      ...(typeof body?.activo === 'boolean' ? { activo: body.activo } : {}),
      ...('operarios_sugeridos' in (body ?? {})
        ? { operariosSugeridos: limpiarTexto(body.operarios_sugeridos, 160) }
        : {}),
    })
    .where(eq(sectores.id, id))
    .returning();

  return NextResponse.json({ ok: true, sector: actualizado });
}