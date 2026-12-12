import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { db } from '@/lib/db';
import { sesiones, usuarios } from '@/lib/db/schema';
import type { RolUsuario, UsuarioSesion } from '@/types/optiflow';

export const COOKIE_SESION = 'optiflow_session';
const DURACION_SESION_MS = 1000 * 60 * 60 * 14; // 14 horas (turno completo)

export const ROLES_USUARIO_VALIDOS: readonly RolUsuario[] = [
  'admin',
  'oficina_tecnica',
  'encargado',
  'calidad',
  'operario',
];

const ROLES_VALIDOS = ROLES_USUARIO_VALIDOS;

/** Conserva el rol del esquema; cualquier valor desconocido cae a operario. */
export function normalizarRol(rol: string): RolUsuario {
  return (ROLES_VALIDOS as readonly string[]).includes(rol) ? (rol as RolUsuario) : 'operario';
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function verificarPassword(password: string, salt: string, hashEsperado: string): boolean {
  const derivado = crypto.scryptSync(password, salt, 64).toString('hex');
  const bufA = Buffer.from(derivado, 'hex');
  const bufB = Buffer.from(hashEsperado, 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function generarPasswordHash(password: string) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

export async function obtenerSesionActual(): Promise<UsuarioSesion | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_SESION)?.value;
  if (!token) return null;

  const tokenHash = hashToken(token);
  const ahora = new Date();

  const [fila] = await db
    .select({
      id: usuarios.id,
      usuario: usuarios.usuario,
      nombre: usuarios.nombre,
      rol: usuarios.rol,
      activo: usuarios.activo,
    })
    .from(sesiones)
    .innerJoin(usuarios, eq(sesiones.usuarioId, usuarios.id))
    .where(
      and(
        eq(sesiones.tokenHash, tokenHash),
        isNull(sesiones.cerradaEn),
        gt(sesiones.expiraEn, ahora),
      ),
    )
    .limit(1);

  if (!fila || !fila.activo) return null;

  return {
    id: fila.id,
    usuario: fila.usuario,
    nombre: fila.nombre,
    rol: normalizarRol(fila.rol),
  };
}

export async function crearSesionUsuario(
  usuarioId: number,
  ip?: string | null,
  userAgent?: string | null,
): Promise<{ token: string; expiraEn: Date }> {
  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(token);
  const ahora = new Date();
  const expiraEn = new Date(ahora.getTime() + DURACION_SESION_MS);

  await db.insert(sesiones).values({
    usuarioId,
    tokenHash,
    ip: ip ?? null,
    userAgent: userAgent ?? null,
    creadaEn: ahora,
    expiraEn,
    fechaCreacion: ahora,
  });

  await db
    .update(usuarios)
    .set({ ultimoAcceso: ahora, intentosFallidos: 0, bloqueadoHasta: null })
    .where(eq(usuarios.id, usuarioId));

  return { token, expiraEn };
}

export async function cerrarSesionActual(): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_SESION)?.value;
  if (token) {
    await db
      .update(sesiones)
      .set({ cerradaEn: new Date() })
      .where(eq(sesiones.tokenHash, hashToken(token)));
  }
  cookieStore.delete(COOKIE_SESION);
}