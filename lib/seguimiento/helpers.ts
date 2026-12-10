import { NextResponse } from 'next/server';
import { obtenerSesionActual } from '@/lib/auth/session';
import { tieneCapacidad } from '@/lib/auth/permisos';

export async function requerirSesion() {
  const sesion = await obtenerSesionActual();
  if (!sesion) {
    return { error: NextResponse.json({ error: 'No autenticado.' }, { status: 401 }), sesion: null };
  }
  return { error: null, sesion };
}

export async function requerirGestion() {
  const res = await requerirSesion();
  if (res.error || !res.sesion) return res;
  if (!tieneCapacidad(res.sesion.rol, 'gestionar_seguimiento')) {
    return {
      error: NextResponse.json({ error: 'Sin permisos de gestión.' }, { status: 403 }),
      sesion: null,
    };
  }
  return res;
}

export function parseIdPositivo(raw: string): number | null {
  if (!/^\d+$/.test(raw.trim())) return null;
  const n = Number(raw.trim());
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

export function limpiarTexto(val: unknown, maxLen = 200): string | null {
  if (typeof val !== 'string') return null;
  const t = val.trim();
  if (!t) return null;
  return t.slice(0, maxLen);
}