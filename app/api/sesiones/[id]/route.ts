import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';

import { tieneCapacidad } from '@/lib/auth/permisos';
import { COOKIE_SESION, hashToken, obtenerSesionActual } from '@/lib/auth/session';
import { cerrarSesionAdmin } from '@/lib/configuracion/sesiones';
import { db } from '@/lib/db';
import { sesiones } from '@/lib/db/schema';
import { eq } from 'drizzle-orm';

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });
  if (!tieneCapacidad(sesion.rol, 'gestionar_sesiones')) {
    return NextResponse.json(
      { error: 'Solo un administrador puede cerrar sesiones.' },
      { status: 403 },
    );
  }

  const { id } = await params;
  const sesionId = /^\d+$/.test(id) ? Number(id) : null;
  if (!sesionId) {
    return NextResponse.json({ error: 'Identificador de sesión inválido.' }, { status: 400 });
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_SESION)?.value;
  if (token) {
    const [propia] = await db
      .select({ id: sesiones.id })
      .from(sesiones)
      .where(eq(sesiones.tokenHash, hashToken(token)))
      .limit(1);
    if (propia?.id === sesionId) {
      return NextResponse.json(
        { error: 'No podés cerrar tu propia sesión actual desde acá. Usá "Cerrar sesión" en el menú.' },
        { status: 409 },
      );
    }
  }

  try {
    const resultado = await cerrarSesionAdmin(sesionId);
    if (resultado === 'no_encontrada') {
      return NextResponse.json({ error: 'Sesión no encontrada.' }, { status: 404 });
    }
    if (resultado === 'ya_cerrada') {
      return NextResponse.json({ error: 'La sesión ya estaba cerrada.' }, { status: 409 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('[DELETE /api/sesiones/[id]]', error);
    return NextResponse.json({ error: 'No se pudo cerrar la sesión.' }, { status: 500 });
  }
}
