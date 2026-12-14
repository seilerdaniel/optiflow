import type { ComponentType, SVGProps } from 'react';

import {
  DashboardIcon,
  DespieceIcon,
  MaintenanceIcon,
  MaterialsIcon,
  OperatorsIcon,
  OrdersIcon,
  QualityIcon,
  SectorsIcon,
  SettingsIcon,
  TerminalIcon,
} from '@/components/icons';
import type { RolUsuario } from '@/types/optiflow';

export interface NavItem {
  href: string;
  label: string;
  description: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  badgeKey?: string;
  /** El enlace vive fuera del shell administrativo. */
  externalShell?: boolean;
  /** Si se define, sólo esos roles ven el enlace. */
  roles?: readonly RolUsuario[];
}

export interface NavSection {
  title: string;
  items: NavItem[];
}

export const navSections: NavSection[] = [
  {
    title: 'Planta',
    items: [
      {
        href: '/admin/dashboard',
        label: 'Dashboard',
        description: 'KPIs, metas de corte y estado del piso.',
        icon: DashboardIcon,
      },
      {
        href: '/admin/centro-encargado',
        label: 'Centro Encargados',
        description: 'Vista diaria de flujos, metas y estadísticas de planta.',
        icon: OperatorsIcon,
      },
      {
        href: '/admin/ordenes',
        label: 'Órdenes de trabajo',
        description: 'Listado de OTs, avance y hojas de ruta.',
        icon: OrdersIcon,
      },
      {
        href: '/admin/oficina-tecnica/despiece',
        label: 'Oficina Técnica',
        description: 'Despiece, bultos y pañol de herrajes.',
        icon: DespieceIcon,
      },
      {
        href: '/terminal',
        label: 'Terminal de planta',
        description: 'Fichado táctil de etapas.',
        icon: TerminalIcon,
        externalShell: true,
      },
      {
        label: 'Seguimiento de Piezas',
        href: '/admin/seguimiento-piezas',
        description: 'Seguimiento del avance de piezas en producción.',
        icon: DespieceIcon,
        badgeKey: 'seguimiento_pendientes',
      },
      {
        label: 'Muro Especiales',
        href: '/admin/muro-especiales',
        description: 'Muro, máquinas, reprocesos y Cruz de Seguridad del sector Especiales.',
        icon: QualityIcon,
      }
    ],
  },
  {
    title: 'Maestros',
    items: [
      {
        href: '/admin/materiales',
        label: 'Materiales',
        description: 'Catálogo de placas por espesor y color.',
        icon: MaterialsIcon,
      },
      {
        href: '/admin/operarios',
        label: 'Operarios',
        description: 'Maestro de personal y actividad.',
        icon: OperatorsIcon,
      },
      {
        href: '/admin/sectores',
        label: 'Sectores y flujos',
        description: 'Orden de producción por línea.',
        icon: SectorsIcon,
      },
    ],
  },
  {
    title: 'Control',
    items: [
      {
        href: '/admin/calidad',
        label: 'Calidad',
        description: 'No conformidades, reprocesos y FTT.',
        icon: QualityIcon,
      },
      {
        href: '/admin/mantenimiento',
        label: 'Mantenimiento',
        description: 'TPM por horas netas de uso.',
        icon: MaintenanceIcon,
      },
    ],
  },
  {
    title: 'Sistema',
    items: [
      {
        href: '/admin/configuracion',
        label: 'Configuración',
        description: 'Identidad de planta, flujo, terminal y QMS.',
        icon: SettingsIcon,
        roles: ['admin', 'encargado'],
      },
    ],
  },
];

export function isNavItemActive(pathname: string, item: NavItem): boolean {
  if (item.href === '/admin/dashboard') {
    return pathname === '/admin' || pathname === '/admin/dashboard';
  }
  if (item.href === '/terminal') {
    return pathname === '/terminal';
  }
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}
