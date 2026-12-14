import { NextResponse } from 'next/server';

import { requerirGestion, requerirSesion } from '@/lib/seguimiento/helpers';
import { validarSeguridadMuro } from '@/lib/muro-especiales/dominio';
import {
  ErrorMuro,
  actualizarSeguridad,
  obtenerSeguridad,
} from '@/lib/muro-especiales/servicio';

export const dynamic = 'force-dynamic';

export async function GET() {
  const auth = await requerirSesion();
  if (auth.error || !auth.sesion) return auth.error!;

  try {
    const seguridad = await obtenerSeguridad();
    return NextResponse.json({ seguridad, registrada: seguridad !== null });
  } catch (error) {
    console.error('[muro-especiales] error al consultar seguridad', error);
    return NextResponse.json(
      { error: 'No se pudo consultar la Cruz de Seguridad.' },
      { status: 500 },
    );
  }
}

export async function PATCH(request: Request) {
  const auth = await requerirGestion();
  if (auth.error || !auth.sesion) return auth.error!;

  const body = await request.json().catch(() => null);
  const validacion = validarSeguridadMuro(body);
  if (!validacion.ok) {
    return NextResponse.json({ error: validacion.error }, { status: 400 });
  }

  try {
    const seguridad = await actualizarSeguridad(validacion.datos, auth.sesion);
    return NextResponse.json({ ok: true, seguridad });
  } catch (error) {
    if (error instanceof ErrorMuro) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('[muro-especiales] error al actualizar seguridad', error);
    return NextResponse.json(
      { error: 'No se pudo actualizar la Cruz de Seguridad.' },
      { status: 500 },
    );
  }
}
