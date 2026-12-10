// app/api/metricas/objetivos-anio/route.ts
import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { objetivosProduccion } from '@/lib/db/schema';
import { obtenerSesionActual } from '@/lib/auth/session';

export async function GET(request: Request) {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const anio = searchParams.get('anio') ?? String(new Date().getFullYear());
  const todos = await db.select().from(objetivosProduccion);

  return NextResponse.json({
    anio,
    objetivos: todos.filter((o) => o.periodo.startsWith(anio)),
  });
}