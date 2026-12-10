import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { etapasSector } from '@/lib/db/schema';
import { limpiarTexto, parseIdPositivo, requerirGestion } from '@/lib/seguimiento/helpers';

export async function POST(request: Request) {
  const auth = await requerirGestion();
  if (auth.error) return auth.error;

  const body = await request.json().catch(() => null);
  const sectorId = body?.sector_id ? parseIdPositivo(String(body.sector_id)) : null;
  const nombreEtapa = limpiarTexto(body?.nombre_etapa, 120);
  if (!sectorId || !nombreEtapa) {
    return NextResponse.json({ error: 'Sector y nombre de etapa requeridos.' }, { status: 400 });
  }

  const [creada] = await db
    .insert(etapasSector)
    .values({
      sectorId,
      nombreEtapa,
      orden: Number(body?.orden ?? 1) || 1,
      colorBadge: limpiarTexto(body?.color_badge, 32) ?? 'blue',
      esTerminal: Boolean(body?.es_terminal),
    })
    .returning();

  return NextResponse.json({ ok: true, etapa: creada }, { status: 201 });
}

export async function PATCH(request: Request) {
  const auth = await requerirGestion();
  if (auth.error) return auth.error;

  const body = await request.json().catch(() => null);
  const id = body?.id ? parseIdPositivo(String(body.id)) : null;
  if (!id) return NextResponse.json({ error: 'ID inválido.' }, { status: 400 });

  const [actualizada] = await db
    .update(etapasSector)
    .set({
      ...(body?.nombre_etapa ? { nombreEtapa: limpiarTexto(body.nombre_etapa, 120)! } : {}),
      ...(typeof body?.orden === 'number' ? { orden: body.orden } : {}),
      ...(body?.color_badge ? { colorBadge: limpiarTexto(body.color_badge, 32)! } : {}),
      ...(typeof body?.es_terminal === 'boolean' ? { esTerminal: body.es_terminal } : {}),
    })
    .where(eq(etapasSector.id, id))
    .returning();

  return NextResponse.json({ ok: true, etapa: actualizada });
}

export async function DELETE(request: Request) {
  const auth = await requerirGestion();
  if (auth.error) return auth.error;

  const { searchParams } = new URL(request.url);
  const id = searchParams.get('id') ? parseIdPositivo(searchParams.get('id')!) : null;
  if (!id) return NextResponse.json({ error: 'ID inválido.' }, { status: 400 });

  await db.delete(etapasSector).where(eq(etapasSector.id, id));
  return NextResponse.json({ ok: true });
}