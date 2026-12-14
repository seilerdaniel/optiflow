'use client';

import type { ReactNode } from 'react';

import { Badge, type BadgeTone } from '@/components/Badge';
import { ArrowUpRightIcon, CheckIcon, ClockIcon } from '@/components/icons';
import type { EstadoMuro, ItemMuroEspecial } from '@/types/optiflow';

export const ESTADO_MURO_META: Record<
  EstadoMuro,
  { etiqueta: string; tone: BadgeTone; icon: typeof ClockIcon }
> = {
  Pendiente: { etiqueta: 'Para hacer', tone: 'warning', icon: ClockIcon },
  'En Proceso': { etiqueta: 'En proceso', tone: 'cian', icon: ArrowUpRightIcon },
  Completado: { etiqueta: 'Completado', tone: 'success', icon: CheckIcon },
};

export const ORDEN_ESTADOS: EstadoMuro[] = ['Pendiente', 'En Proceso', 'Completado'];

export function EstadoMuroBadge({ estado }: { estado: EstadoMuro }) {
  const meta = ESTADO_MURO_META[estado];
  const Icon = meta.icon;
  return (
    <Badge tone={meta.tone} dot className="gap-1.5">
      <Icon className="h-3 w-3" aria-hidden="true" />
      {meta.etiqueta}
    </Badge>
  );
}

export function Chip({
  children,
  tone = 'neutral',
  title,
}: {
  children: ReactNode;
  tone?: 'neutral' | 'cian' | 'warning' | 'success' | 'danger';
  title?: string;
}) {
  const clases: Record<string, string> = {
    neutral: 'border-white/10 bg-white/5 text-slate-300',
    cian: 'border-cian/30 bg-cian/10 text-cyan-200',
    warning: 'border-amber-400/30 bg-amber-400/10 text-amber-200',
    success: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200',
    danger: 'border-cocinas/40 bg-cocinas/10 text-red-200',
  };
  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.1em] ${clases[tone]}`}
    >
      {children}
    </span>
  );
}

export function hoyLocal(): string {
  return new Date().toISOString().slice(0, 10);
}

export function diasHasta(fecha: string | null): number | null {
  if (!fecha) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(fecha);
  if (!match) return null;
  const objetivo = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const hoy = new Date();
  return Math.round(
    (objetivo - Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate())) / 86_400_000,
  );
}

export function itemVencido(item: ItemMuroEspecial): boolean {
  const dias = diasHasta(item.fecha_limite_entrega);
  return item.estado_muro !== 'Completado' && dias !== null && dias < 0;
}
