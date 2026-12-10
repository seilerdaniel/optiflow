import { tieneCapacidad } from '@/lib/auth/permisos';
import type { UsuarioSesion } from '@/types/optiflow';

function normalizar(valor: string): string {
  return valor
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/**
 * Control de propiedad de un registro de tiempo (IDOR).
 *
 * Gestión (admin/encargado) puede operar cualquier etapa; un operario solo
 * puede pausar, reanudar o finalizar sus propios registros. El vínculo
 * disponible es el nombre cargado al iniciar la etapa, que se compara contra
 * el nombre y el usuario de la sesión sin distinguir mayúsculas ni acentos.
 */
export function puedeOperarRegistro(
  sesion: UsuarioSesion,
  operarioNombre: string | null | undefined,
): boolean {
  if (tieneCapacidad(sesion.rol, 'gestionar_seguimiento')) return true;
  if (!operarioNombre) return false;

  const objetivo = normalizar(operarioNombre);
  return objetivo === normalizar(sesion.nombre) || objetivo === normalizar(sesion.usuario);
}
