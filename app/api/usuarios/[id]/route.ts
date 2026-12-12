import { NextResponse } from 'next/server';

import { tieneCapacidad } from '@/lib/auth/permisos';
import { obtenerSesionActual } from '@/lib/auth/session';
import { actualizarUsuarioAdmin } from '@/lib/configuracion/usuarios';

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });
  if (!tieneCapacidad(sesion.rol, 'gestionar_usuarios')) {
    return NextResponse.json(
      { error: 'Solo un administrador puede gestionar usuarios.' },
      { status: 403 },
    );
  }

  const { id } = await params;
  const usuarioId = /^\d+$/.test(id) ? Number(id) : null;
  if (!usuarioId) {
    return NextResponse.json({ error: 'Identificador de usuario inválido.' }, { status: 400 });
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json({ error: 'El cuerpo de la solicitud es inválido.' }, { status: 400 });
  }

  try {
    const resultado = await actualizarUsuarioAdmin(usuarioId, body, sesion);
    if (!resultado.ok) {
      return NextResponse.json({ error: resultado.error }, { status: resultado.status });
    }
    return NextResponse.json({ usuario: resultado.usuario });
  } catch (error) {
    console.error('[PATCH /api/usuarios/[id]]', error);
    return NextResponse.json({ error: 'No se pudo actualizar el usuario.' }, { status: 500 });
  }
}
