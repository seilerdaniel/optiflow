import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { usuarios } from '@/lib/db/schema';
import {
  COOKIE_SESION,
  crearSesionUsuario,
  normalizarRol,
  verificarPassword,
} from '@/lib/auth/session';

const MAX_INTENTOS_FALLIDOS = 5;
const BLOQUEO_MINUTOS = 15;

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { usuario?: string; password?: string };
    const usuarioInput = String(body.usuario ?? '').trim().toLowerCase();
    const passwordInput = String(body.password ?? '');

    if (!usuarioInput || !passwordInput) {
      return NextResponse.json(
        { error: 'Ingresá usuario y contraseña.' },
        { status: 400 },
      );
    }

    const [user] = await db
      .select()
      .from(usuarios)
      .where(eq(usuarios.usuario, usuarioInput))
      .limit(1);

    const ahora = new Date();

    if (!user || !user.activo) {
      return NextResponse.json(
        { error: 'Usuario o contraseña incorrectos.' },
        { status: 401 },
      );
    }

    if (user.bloqueadoHasta && user.bloqueadoHasta.getTime() > ahora.getTime()) {
      const minutos = Math.max(
        1,
        Math.ceil((user.bloqueadoHasta.getTime() - ahora.getTime()) / 60_000),
      );
      return NextResponse.json(
        { error: `Demasiados intentos fallidos. Probá de nuevo en ${minutos} minuto(s).` },
        { status: 429 },
      );
    }

    const valido = verificarPassword(passwordInput, user.passwordSalt, user.passwordHash);

    if (!valido) {
      const intentos = (user.intentosFallidos ?? 0) + 1;
      const bloquear = intentos >= MAX_INTENTOS_FALLIDOS;

      await db
        .update(usuarios)
        .set({
          intentosFallidos: bloquear ? 0 : intentos,
          bloqueadoHasta: bloquear
            ? new Date(ahora.getTime() + BLOQUEO_MINUTOS * 60_000)
            : null,
          fechaActualizacion: ahora,
        })
        .where(eq(usuarios.id, user.id));

      if (bloquear) {
        return NextResponse.json(
          {
            error: `Demasiados intentos fallidos. Cuenta bloqueada por ${BLOQUEO_MINUTOS} minuto(s).`,
          },
          { status: 429 },
        );
      }

      return NextResponse.json(
        { error: 'Usuario o contraseña incorrectos.' },
        { status: 401 },
      );
    }

    const ip = request.headers.get('x-forwarded-for') ?? null;
    const ua = request.headers.get('user-agent') ?? null;
    const { token, expiraEn } = await crearSesionUsuario(user.id, ip, ua);

    const response = NextResponse.json({
      ok: true,
      usuario: {
        id: user.id,
        usuario: user.usuario,
        nombre: user.nombre,
        rol: normalizarRol(user.rol),
      },
    });

    response.cookies.set(COOKIE_SESION, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      expires: expiraEn,
    });

    return response;
  } catch (error) {
    console.error('[POST /api/auth/login]', error);
    return NextResponse.json(
      { error: 'Error interno al iniciar sesión.' },
      { status: 500 },
    );
  }
}
