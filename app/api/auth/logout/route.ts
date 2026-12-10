import { NextResponse } from 'next/server';
import { cerrarSesionActual } from '@/lib/auth/session';

export async function POST() {
  try {
    await cerrarSesionActual();
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('[POST /api/auth/logout]', error);
    return NextResponse.json({ ok: true });
  }
}