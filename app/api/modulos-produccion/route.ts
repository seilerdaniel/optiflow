import { NextResponse } from 'next/server';
import { asc, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { modulosProduccion } from '@/lib/db/schema';
import { limpiarTexto, parseIdPositivo, requerirGestion, requerirSesion } from '@/lib/seguimiento/helpers';

export async function GET() {
  const auth = await requerirSesion();
  if (auth.error) return auth.error;

  const lista = await db
    .select()
    .from(modulosProduccion)
    .orderBy(asc(modulosProduccion.nombre), asc(modulosProduccion.id));

  return NextResponse.json({ modulos: lista });
}

export async function POST(request: Request) {
  const auth = await requerirGestion();
  if (auth.error) return auth.error;

  const body = await request.json().catch(() => null);
  const nombre = limpiarTexto(body?.nombre, 120);
  if (!nombre) return NextResponse.json({ error: 'Nombre del módulo requerido.' }, { status: 400 });

  const [creado] = await db
    .insert(modulosProduccion)
    .values({
      nombre,
      descripcion: limpiarTexto(body?.descripcion, 500),
      activo: true,
    })
    .returning();

  return NextResponse.json({ ok: true, modulo: creado }, { status: 201 });
}

export async function PATCH(request: Request) {
  const auth = await requerirGestion();
  if (auth.error) return auth.error;

  const body = await request.json().catch(() => null);
  const id = body?.id ? parseIdPositivo(String(body.id)) : null;
  if (!id) return NextResponse.json({ error: 'ID inválido.' }, { status: 400 });

  const [actualizado] = await db
    .update(modulosProduccion)
    .set({
      ...(body?.nombre ? { nombre: limpiarTexto(body.nombre, 120)! } : {}),
      ...('descripcion' in (body ?? {})
        ? { descripcion: limpiarTexto(body.descripcion, 500) }
        : {}),
      ...(typeof body?.activo === 'boolean' ? { activo: body.activo } : {}),
    })
    .where(eq(modulosProduccion.id, id))
    .returning();

  return NextResponse.json({ ok: true, modulo: actualizado });
}

export async function DELETE(request: Request) {
  const auth = await requerirGestion();
  if (auth.error) return auth.error;

  const { searchParams } = new URL(request.url);
  const id = searchParams.get('id') ? parseIdPositivo(searchParams.get('id')!) : null;
  if (!id) return NextResponse.json({ error: 'ID inválido.' }, { status: 400 });

  await db.delete(modulosProduccion).where(eq(modulosProduccion.id, id));
  return NextResponse.json({ ok: true });
}