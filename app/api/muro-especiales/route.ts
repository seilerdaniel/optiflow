import { NextResponse } from 'next/server';

import { requerirGestion, requerirSesion } from '@/lib/seguimiento/helpers';
import { validarItemMuro } from '@/lib/muro-especiales/dominio';
import {
  ErrorMuro,
  crearItemMuro,
  leerFiltrosMuro,
  obtenerPanelMuro,
} from '@/lib/muro-especiales/servicio';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await requerirSesion();
  if (auth.error || !auth.sesion) return auth.error!;

  try {
    const { searchParams } = new URL(request.url);
    const panel = await obtenerPanelMuro(leerFiltrosMuro(searchParams));
    return NextResponse.json(panel);
  } catch (error) {
    console.error('[muro-especiales] error al listar', error);
    return NextResponse.json(
      { error: 'No se pudo consultar el Muro de Especiales.' },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const auth = await requerirGestion();
  if (auth.error || !auth.sesion) return auth.error!;

  const body = await request.json().catch(() => null);
  const validacion = validarItemMuro(body, 'crear');
  if (!validacion.ok) {
    return NextResponse.json({ error: validacion.error }, { status: 400 });
  }

  try {
    const item = await crearItemMuro(validacion.datos, auth.sesion);
    return NextResponse.json({ ok: true, item }, { status: 201 });
  } catch (error) {
    if (error instanceof ErrorMuro) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('[muro-especiales] error al crear', error);
    return NextResponse.json({ error: 'No se pudo crear el ítem del muro.' }, { status: 500 });
  }
}
