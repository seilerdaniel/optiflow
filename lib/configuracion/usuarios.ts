import { asc, eq, ne, and } from 'drizzle-orm';

import { db } from '@/lib/db';
import { usuarios } from '@/lib/db/schema';
import {
  ROLES_USUARIO_VALIDOS,
  generarPasswordHash,
  normalizarRol,
} from '@/lib/auth/session';
import type { RolUsuario, UsuarioAdmin, UsuarioSesion } from '@/types/optiflow';

const PASSWORD_MIN = 8;
const PASSWORD_MAX = 200;

export function normalizarNombreUsuario(nombre: string): string {
  return nombre
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

function mapearUsuario(fila: typeof usuarios.$inferSelect): UsuarioAdmin {
  return {
    id: fila.id,
    usuario: fila.usuario,
    nombre: fila.nombre,
    email: fila.email,
    telefono_whatsapp: fila.telefonoWhatsapp,
    rol: normalizarRol(fila.rol),
    activo: fila.activo,
    ultimo_acceso: fila.ultimoAcceso?.toISOString() ?? null,
    bloqueado_hasta: fila.bloqueadoHasta?.toISOString() ?? null,
    fecha_creacion: fila.fechaCreacion.toISOString(),
  };
}

export async function listarUsuariosAdmin(): Promise<UsuarioAdmin[]> {
  const filas = await db
    .select()
    .from(usuarios)
    .orderBy(asc(usuarios.nombre), asc(usuarios.id));

  return filas.map(mapearUsuario);
}

function validarTelefono(valor: unknown): { ok: true; valor: string | null } | { ok: false; error: string } {
  if (valor === null || valor === undefined || valor === '') return { ok: true, valor: null };
  const telefono = String(valor).trim();
  if (!/^[0-9+()\s.-]{6,30}$/.test(telefono)) {
    return {
      ok: false,
      error: 'El WhatsApp debe tener entre 6 y 30 caracteres y sólo números, +, (), espacios, puntos o guiones.',
    };
  }
  return { ok: true, valor: telefono };
}

function validarEmail(valor: unknown): { ok: true; valor: string | null } | { ok: false; error: string } {
  if (valor === null || valor === undefined || valor === '') return { ok: true, valor: null };
  const email = String(valor).trim().toLowerCase();
  if (email.length > 160 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: 'El email no es válido.' };
  }
  return { ok: true, valor: email };
}

function validarRol(valor: unknown): { ok: true; valor: RolUsuario } | { ok: false; error: string } {
  if (typeof valor !== 'string' || !ROLES_USUARIO_VALIDOS.includes(valor as RolUsuario)) {
    return { ok: false, error: 'El rol no es válido.' };
  }
  return { ok: true, valor: valor as RolUsuario };
}

function validarPassword(valor: unknown): { ok: true; valor: string } | { ok: false; error: string } {
  if (typeof valor !== 'string' || valor.length < PASSWORD_MIN || valor.length > PASSWORD_MAX) {
    return {
      ok: false,
      error: `La contraseña debe tener entre ${PASSWORD_MIN} y ${PASSWORD_MAX} caracteres.`,
    };
  }
  return { ok: true, valor: valor };
}

function validarNombre(valor: unknown): { ok: true; valor: string } | { ok: false; error: string } {
  const nombre = typeof valor === 'string' ? valor.trim() : '';
  if (!nombre || nombre.length > 120) {
    return { ok: false, error: 'El nombre es obligatorio y admite hasta 120 caracteres.' };
  }
  return { ok: true, valor: nombre };
}

export type ResultadoUsuario<T> =
  | { ok: true; usuario: T }
  | { ok: false; error: string; status: number };

export async function crearUsuarioAdmin(
  body: Record<string, unknown>,
): Promise<ResultadoUsuario<UsuarioAdmin>> {
  const usuario = typeof body.usuario === 'string' ? body.usuario.trim().toLowerCase() : '';
  if (!/^[a-z0-9._-]{3,60}$/.test(usuario)) {
    return {
      ok: false,
      error: 'El usuario debe tener entre 3 y 60 caracteres: letras minúsculas, números, punto, guion o guion bajo.',
      status: 400,
    };
  }

  const nombre = validarNombre(body.nombre);
  if (!nombre.ok) return { ok: false, error: nombre.error, status: 400 };

  const rol = validarRol(body.rol);
  if (!rol.ok) return { ok: false, error: rol.error, status: 400 };

  const password = validarPassword(body.password);
  if (!password.ok) return { ok: false, error: password.error, status: 400 };

  const telefono = validarTelefono(body.telefono_whatsapp);
  if (!telefono.ok) return { ok: false, error: telefono.error, status: 400 };

  const email = validarEmail(body.email);
  if (!email.ok) return { ok: false, error: email.error, status: 400 };

  const { salt, hash } = generarPasswordHash(password.valor);

  try {
    const [fila] = await db
      .insert(usuarios)
      .values({
        usuario,
        nombre: nombre.valor,
        nombreNorm: normalizarNombreUsuario(nombre.valor),
        email: email.valor,
        telefonoWhatsapp: telefono.valor,
        passwordHash: hash,
        passwordSalt: salt,
        rol: rol.valor,
        activo: typeof body.activo === 'boolean' ? body.activo : true,
        fechaActualizacion: new Date(),
      })
      .returning();

    return { ok: true, usuario: mapearUsuario(fila) };
  } catch (error) {
    if (esConflictoUnico(error)) {
      return {
        ok: false,
        error: 'Ya existe un usuario con ese nombre de acceso o nombre visible.',
        status: 409,
      };
    }
    throw error;
  }
}

export async function actualizarUsuarioAdmin(
  id: number,
  body: Record<string, unknown>,
  actor: UsuarioSesion,
): Promise<ResultadoUsuario<UsuarioAdmin>> {
  const [actual] = await db.select().from(usuarios).where(eq(usuarios.id, id)).limit(1);
  if (!actual) return { ok: false, error: 'Usuario no encontrado.', status: 404 };

  const cambios: Partial<typeof usuarios.$inferInsert> = { fechaActualizacion: new Date() };

  if ('nombre' in body) {
    const nombre = validarNombre(body.nombre);
    if (!nombre.ok) return { ok: false, error: nombre.error, status: 400 };
    cambios.nombre = nombre.valor;
    cambios.nombreNorm = normalizarNombreUsuario(nombre.valor);
  }

  if ('rol' in body) {
    const rol = validarRol(body.rol);
    if (!rol.ok) return { ok: false, error: rol.error, status: 400 };
    cambios.rol = rol.valor;
  }

  if ('activo' in body) {
    if (typeof body.activo !== 'boolean') {
      return { ok: false, error: 'El estado activo debe ser verdadero o falso.', status: 400 };
    }
    cambios.activo = body.activo;
  }

  if ('telefono_whatsapp' in body) {
    const telefono = validarTelefono(body.telefono_whatsapp);
    if (!telefono.ok) return { ok: false, error: telefono.error, status: 400 };
    cambios.telefonoWhatsapp = telefono.valor;
  }

  if ('email' in body) {
    const email = validarEmail(body.email);
    if (!email.ok) return { ok: false, error: email.error, status: 400 };
    cambios.email = email.valor;
  }

  if ('password' in body && body.password !== '' && body.password !== null) {
    const password = validarPassword(body.password);
    if (!password.ok) return { ok: false, error: password.error, status: 400 };
    const { salt, hash } = generarPasswordHash(password.valor);
    cambios.passwordHash = hash;
    cambios.passwordSalt = salt;
    cambios.intentosFallidos = 0;
    cambios.bloqueadoHasta = null;
  }

  const rolFinal = (cambios.rol ?? normalizarRol(actual.rol)) as RolUsuario;
  const activoFinal = cambios.activo ?? actual.activo;

  if (actor.id === id && (!activoFinal || rolFinal !== 'admin')) {
    return {
      ok: false,
      error: 'No podés desactivar tu propio usuario ni quitarte el rol de administrador.',
      status: 409,
    };
  }

  const quitaAdmin = normalizarRol(actual.rol) === 'admin' && actual.activo && (!activoFinal || rolFinal !== 'admin');
  if (quitaAdmin) {
    const [otros] = await db
      .select({ id: usuarios.id })
      .from(usuarios)
      .where(
        and(
          eq(usuarios.rol, 'admin'),
          eq(usuarios.activo, true),
          ne(usuarios.id, id),
        ),
      )
      .limit(1);

    if (!otros) {
      return {
        ok: false,
        error: 'No se puede dejar la planta sin al menos un administrador activo.',
        status: 409,
      };
    }
  }

  try {
    const [fila] = await db.update(usuarios).set(cambios).where(eq(usuarios.id, id)).returning();
    return { ok: true, usuario: mapearUsuario(fila) };
  } catch (error) {
    if (esConflictoUnico(error)) {
      return {
        ok: false,
        error: 'Ya existe otro usuario con ese nombre visible.',
        status: 409,
      };
    }
    throw error;
  }
}

function esConflictoUnico(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === '23505'
  );
}
