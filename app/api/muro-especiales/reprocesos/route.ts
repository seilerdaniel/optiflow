import { NextResponse } from 'next/server';

import { requerirGestion, requerirSesion } from '@/lib/seguimiento/helpers';
import {
  normalizarEstadoReprocesoMuro,
  validarReprocesoMuro,
} from '@/lib/muro-especiales/dominio';
import {
  ErrorMuro,
  crearReproceso,
  listarReprocesos,
} from '@/lib/muro-especiales/servicio';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await requerirSesion();
  if (auth.error || !auth.sesion) return auth.error!;

  try {
    const { searchParams } = new URL(request.url);
    const estado = normalizarEstadoReprocesoMuro(searchParams.get('estado'));
    const q = searchParams.get('q')?.trim() || null;
    const ot = searchParams.get('ot')?.trim() || null;
    const reprocesos = await listarReprocesos({ estado, q, ot });
    return NextResponse.json({ total: reprocesos.length, reprocesos });
  } catch (error) {
    console.error('[muro-especiales] error al listar reprocesos', error);
    return NextResponse.json({ error: 'No se pudieron consultar los reprocesos.' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const auth = await requerirGestion();
  if (auth.error || !auth.sesion) return auth.error!;

  const body = await request.json().catch(() => null);
  const validacion = validarReprocesoMuro(body, 'crear');
  if (!validacion.ok) {
    return NextResponse.json({ error: validacion.error }, { status: 400 });
  }

  try {
    const reproceso = await crearReproceso(validacion.datos, auth.sesion);
    return NextResponse.json({ ok: true, reproceso }, { status: 201 });
  } catch (error) {
    if (error instanceof ErrorMuro) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('[muro-especiales] error al crear reproceso', error);
    return NextResponse.json({ error: 'No se pudo registrar el reproceso.' }, { status: 500 });
  }
}
