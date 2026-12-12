import { and, desc, eq, isNotNull, isNull, lt } from 'drizzle-orm';

import { db } from '@/lib/db';
import { sesiones, usuarios } from '@/lib/db/schema';
import { normalizarRol } from '@/lib/auth/session';
import type { SesionAdmin, SesionesAdminResponse } from '@/types/optiflow';

export async function listarSesionesAdmin(): Promise<SesionesAdminResponse> {
  const ahora = new Date();
  const filas = await db
    .select({
      sesion: sesiones,
      usuario: usuarios.usuario,
      nombre: usuarios.nombre,
      rol: usuarios.rol,
    })
    .from(sesiones)
    .innerJoin(usuarios, eq(sesiones.usuarioId, usuarios.id))
    .orderBy(desc(sesiones.creadaEn))
    .limit(200);

  const lista: SesionAdmin[] = filas.map(({ sesion, usuario, nombre, rol }) => ({
    id: sesion.id,
    usuario_id: sesion.usuarioId,
    usuario,
    nombre,
    rol: normalizarRol(rol),
    ip: sesion.ip,
    user_agent: sesion.userAgent,
    creada_en: sesion.creadaEn.toISOString(),
    expira_en: sesion.expiraEn.toISOString(),
    cerrada_en: sesion.cerradaEn?.toISOString() ?? null,
    vigente: sesion.cerradaEn === null && sesion.expiraEn.getTime() > ahora.getTime(),
  }));

  return {
    sesiones: lista,
    resumen: {
      activas: lista.filter((s) => s.vigente).length,
      expiradas: lista.filter((s) => !s.vigente && s.cerrada_en === null).length,
      cerradas: lista.filter((s) => s.cerrada_en !== null).length,
    },
  };
}

export async function cerrarSesionAdmin(id: number): Promise<'cerrada' | 'no_encontrada' | 'ya_cerrada'> {
  const [actual] = await db
    .select({ id: sesiones.id, cerradaEn: sesiones.cerradaEn })
    .from(sesiones)
    .where(eq(sesiones.id, id))
    .limit(1);

  if (!actual) return 'no_encontrada';
  if (actual.cerradaEn !== null) return 'ya_cerrada';

  await db
    .update(sesiones)
    .set({ cerradaEn: new Date() })
    .where(eq(sesiones.id, id));

  return 'cerrada';
}

export async function cerrarSesionesExpiradas(): Promise<number> {
  const filas = await db
    .update(sesiones)
    .set({ cerradaEn: new Date() })
    .where(and(isNull(sesiones.cerradaEn), lt(sesiones.expiraEn, new Date())))
    .returning({ id: sesiones.id });

  return filas.length;
}

export async function eliminarSesionesCerradas(): Promise<number> {
  const filas = await db
    .delete(sesiones)
    .where(isNotNull(sesiones.cerradaEn))
    .returning({ id: sesiones.id });

  return filas.length;
}
