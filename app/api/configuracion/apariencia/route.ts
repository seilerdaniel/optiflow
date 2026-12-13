import { NextResponse } from 'next/server';

import { obtenerSesionActual } from '@/lib/auth/session';
import { leerConfiguracionPlanta } from '@/lib/configuracion/planta';

/**
 * Preferencias de terminal accesibles a cualquier usuario autenticado.
 * La configuración completa sigue restringida a `configurar_planta`.
 */
export async function GET() {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });

  try {
    const { configuracion } = await leerConfiguracionPlanta();
    return NextResponse.json({
      densidad_tactil: configuracion.densidad_tactil,
      auto_refresco_segundos: configuracion.auto_refresco_segundos,
    });
  } catch (error) {
    console.error('[GET /api/configuracion/apariencia]', error);
    return NextResponse.json(
      { error: 'No se pudieron leer las preferencias de apariencia.' },
      { status: 500 },
    );
  }
}
