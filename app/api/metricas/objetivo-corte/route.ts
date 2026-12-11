import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { objetivosProduccion, ordenesTrabajo } from '@/lib/db/schema';
import { obtenerSesionActual } from '@/lib/auth/session';
import { tieneCapacidad } from '@/lib/auth/permisos';
import { calcularMetaCorte } from '@/lib/metricas/meta-corte';

export async function GET(request: Request) {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const hoy = new Date();
  const periodoActual = hoy.toISOString().slice(0, 7);
  const periodo = searchParams.get('periodo') || periodoActual;

  const [[obj], ots] = await Promise.all([
    db.select().from(objetivosProduccion).where(eq(objetivosProduccion.periodo, periodo)).limit(1),
    db.select().from(ordenesTrabajo),
  ]);

  return NextResponse.json(calcularMetaCorte(obj, ots, periodo, hoy));
}

export async function POST(request: Request) {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });
  if (!tieneCapacidad(sesion.rol, 'configurar_objetivos')) {
    return NextResponse.json({ error: 'Sin permisos de gestión.' }, { status: 403 });
  }

  const body = await request.json();
  const periodo = String(body.periodo ?? new Date().toISOString().slice(0, 7));

  await db
    .insert(objetivosProduccion)
    .values({
      periodo,
      metaMetrosTotales: String(Number(body.meta_metros_totales ?? 1200).toFixed(2)),
      metaMetrosPlacares: String(Number(body.meta_metros_placares ?? 800).toFixed(2)),
      metaMetrosCocinas: String(Number(body.meta_metros_cocinas ?? 400).toFixed(2)),
    })
    .onConflictDoUpdate({
      target: objetivosProduccion.periodo,
      set: {
        metaMetrosTotales: String(Number(body.meta_metros_totales ?? 1200).toFixed(2)),
        metaMetrosPlacares: String(Number(body.meta_metros_placares ?? 800).toFixed(2)),
        metaMetrosCocinas: String(Number(body.meta_metros_cocinas ?? 400).toFixed(2)),
      },
    });

  return NextResponse.json({ ok: true });
}