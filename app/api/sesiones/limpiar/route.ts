import { NextResponse } from 'next/server';

import { tieneCapacidad } from '@/lib/auth/permisos';
import { obtenerSesionActual } from '@/lib/auth/session';
import {
  cerrarSesionesExpiradas,
  eliminarSesionesCerradas,
} from '@/lib/configuracion/sesiones';

export async function POST(request: Request) {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });
  if (!tieneCapacidad(sesion.rol, 'gestionar_sesiones')) {
    return NextResponse.json(
      { error: 'Solo un administrador puede limpiar sesiones.' },
      { status: 403 },
    );
  }

  const body = (await request.json().catch(() => null)) as { accion?: unknown } | null;
  const accion = body?.accion;

  try {
    if (accion === 'cerrar_expiradas') {
      const cantidad = await cerrarSesionesExpiradas();
      return NextResponse.json({ ok: true, cantidad });
    }
    if (accion === 'eliminar_cerradas') {
      const cantidad = await eliminarSesionesCerradas();
      return NextResponse.json({ ok: true, cantidad });
    }
    return NextResponse.json(
      { error: 'Acción inválida. Usá "cerrar_expiradas" o "eliminar_cerradas".' },
      { status: 400 },
    );
  } catch (error) {
    console.error('[POST /api/sesiones/limpiar]', error);
    return NextResponse.json({ error: 'No se pudieron limpiar las sesiones.' }, { status: 500 });
  }
}
