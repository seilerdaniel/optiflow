import { NextResponse } from 'next/server';

import { tieneCapacidad } from '@/lib/auth/permisos';
import { obtenerSesionActual } from '@/lib/auth/session';
import { crearUsuarioAdmin, listarUsuariosAdmin } from '@/lib/configuracion/usuarios';

async function autorizar() {
  const sesion = await obtenerSesionActual();
  if (!sesion) {
    return {
      error: NextResponse.json({ error: 'No autenticado.' }, { status: 401 }),
      sesion: null,
    };
  }
  if (!tieneCapacidad(sesion.rol, 'gestionar_usuarios')) {
    return {
      error: NextResponse.json(
        { error: 'Solo un administrador puede gestionar usuarios.' },
        { status: 403 },
      ),
      sesion: null,
    };
  }
  return { error: null, sesion };
}

export async function GET() {
  const auth = await autorizar();
  if (auth.error) return auth.error;

  try {
    const lista = await listarUsuariosAdmin();
    return NextResponse.json({ usuarios: lista, total: lista.length });
  } catch (error) {
    console.error('[GET /api/usuarios]', error);
    return NextResponse.json({ error: 'No se pudo leer el listado de usuarios.' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const auth = await autorizar();
  if (auth.error) return auth.error;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json({ error: 'El cuerpo de la solicitud es inválido.' }, { status: 400 });
  }

  try {
    const resultado = await crearUsuarioAdmin(body);
    if (!resultado.ok) {
      return NextResponse.json({ error: resultado.error }, { status: resultado.status });
    }
    return NextResponse.json({ usuario: resultado.usuario }, { status: 201 });
  } catch (error) {
    console.error('[POST /api/usuarios]', error);
    return NextResponse.json({ error: 'No se pudo crear el usuario.' }, { status: 500 });
  }
}
