import { NextResponse } from 'next/server';
import { obtenerSesionActual } from '@/lib/auth/session';

export async function GET() {
  try {
    const usuario = await obtenerSesionActual();
    return NextResponse.json({
      ok: true,
      usuario,
    });
  } catch (error) {
    console.error('[GET /api/auth/usuario]', error);
    return NextResponse.json({ ok: true, usuario: null });
  }
}