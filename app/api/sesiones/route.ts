import { NextResponse } from 'next/server';

import { tieneCapacidad } from '@/lib/auth/permisos';
import { obtenerSesionActual } from '@/lib/auth/session';
import { listarSesionesAdmin } from '@/lib/configuracion/sesiones';

export async function GET() {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });
  if (!tieneCapacidad(sesion.rol, 'gestionar_sesiones')) {
    return NextResponse.json(
      { error: 'Solo un administrador puede ver y cerrar sesiones.' },
      { status: 403 },
    );
  }

  try {
    const data = await listarSesionesAdmin();
    return NextResponse.json(data);
  } catch (error) {
    console.error('[GET /api/sesiones]', error);
    return NextResponse.json({ error: 'No se pudieron leer las sesiones.' }, { status: 500 });
  }
}
