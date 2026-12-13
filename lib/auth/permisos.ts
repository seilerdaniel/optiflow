import type { RolUsuario } from '@/types/optiflow';

/**
 * Capacidades de dominio. Cada ruta valida una capacidad en lugar de comparar
 * roles sueltos, para que agregar un rol no obligue a tocar todas las rutas.
 */
export type Capacidad =
  | 'gestionar_ot'
  | 'editar_despiece'
  | 'gestionar_despacho'
  | 'gestionar_panol'
  | 'registrar_nc'
  | 'resolver_nc'
  | 'configurar_tpm'
  | 'registrar_mantenimiento'
  | 'gestionar_maestros'
  | 'gestionar_seguimiento'
  | 'configurar_objetivos'
  | 'configurar_planta'
  | 'gestionar_usuarios'
  | 'gestionar_sesiones'
  | 'ver_auditoria';

const CAPACIDADES: Record<RolUsuario, readonly Capacidad[]> = {
  admin: [
    'gestionar_ot',
    'editar_despiece',
    'gestionar_despacho',
    'gestionar_panol',
    'registrar_nc',
    'resolver_nc',
    'configurar_tpm',
    'registrar_mantenimiento',
    'gestionar_maestros',
    'gestionar_seguimiento',
    'configurar_objetivos',
    'configurar_planta',
    'gestionar_usuarios',
    'gestionar_sesiones',
    'ver_auditoria',
  ],
  // El encargado de planta conserva las mismas capacidades operativas que antes.
  encargado: [
    'gestionar_ot',
    'editar_despiece',
    'gestionar_despacho',
    'gestionar_panol',
    'registrar_nc',
    'resolver_nc',
    'configurar_tpm',
    'registrar_mantenimiento',
    'gestionar_maestros',
    'gestionar_seguimiento',
    'configurar_objetivos',
    'configurar_planta',
  ],
  // Oficina Técnica crea OTs y mantiene el despiece, pero no opera planta.
  oficina_tecnica: ['gestionar_ot', 'editar_despiece'],
  // Calidad registra y resuelve no conformidades; no edita OT ni despiece.
  calidad: ['registrar_nc', 'resolver_nc'],
  operario: [],
};

export function tieneCapacidad(
  rol: RolUsuario | null | undefined,
  capacidad: Capacidad,
): boolean {
  if (!rol) return false;
  return CAPACIDADES[rol]?.includes(capacidad) ?? false;
}
