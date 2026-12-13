import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';

import { Badge } from '@/components/Badge';
import { AuthRequiredPanel, ApiErrorPanel } from '@/components/EmptyState';
import { PageHeader } from '@/components/PageHeader';
import { ConfiguracionClient } from '@/components/configuracion/ConfiguracionClient';
import {
  MaintenanceIcon,
  QualityIcon,
  SettingsIcon,
} from '@/components/icons';
import { isAuthError, safeServerFetch } from '@/lib/api-server';
import { tieneCapacidad } from '@/lib/auth/permisos';
import { obtenerSesionActual } from '@/lib/auth/session';
import type { ConfiguracionResponse } from '@/types/optiflow';

export const metadata: Metadata = { title: 'Configuración' };
export const dynamic = 'force-dynamic';

export default async function ConfiguracionPage() {
  const sesion = await obtenerSesionActual();
  if (!sesion) redirect('/login');
  if (!tieneCapacidad(sesion.rol, 'configurar_planta')) redirect('/admin/dashboard');

  const result = await safeServerFetch<ConfiguracionResponse>('/api/configuracion');

  const header = (
    <PageHeader
      eyebrow="Sistema · Configuración"
      title="Configuración de planta"
      description="Parámetros operativos que gobiernan la hoja de ruta, el fichado de etapas y el comportamiento ante no conformidades. También podés administrar usuarios, sesiones y catálogos operativos. Los cambios se guardan en la base y quedan auditados con usuario y fecha."
      actions={
        <Link className="btn btn-ghost" href="/admin/dashboard">
          Volver al dashboard
        </Link>
      }
    />
  );

  if (!result.ok && isAuthError(result)) {
    return (
      <>
        {header}
        <AuthRequiredPanel />
      </>
    );
  }

  if (!result.ok) {
    return (
      <>
        {header}
        <ApiErrorPanel message={result.error} status={result.status} />
      </>
    );
  }

  return (
    <>
      {header}

      <ConfiguracionClient
        inicial={result.data.configuracion}
        persistido={result.data.persistido}
        permisos={result.data.permisos}
        usuarioActualId={sesion.id}
      />

      <section className="mt-6" aria-labelledby="proximas-tandas">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 id="proximas-tandas" className="text-sm font-semibold text-white">
              Próximo bloque
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Queda pendiente el módulo dedicado del sector Lustre. Mientras tanto, cada módulo
              conserva su pantalla actual.
            </p>
          </div>
          <Badge tone="warning">Lustre</Badge>
        </div>

        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <TandaCard
            tanda="Sector Lustre"
            titulo="Módulo dedicado de Lustre"
            descripcion="Puesta en marcha del flujo de Lustre como sector especial con su propia configuración, seguimiento y parámetros de calidad."
            icono={<SettingsIcon className="h-5 w-5" />}
          >
            <Link
              className="btn btn-ghost min-h-9 px-3 text-xs"
              href="/admin/oficina-tecnica/despiece"
            >
              Oficina Técnica
            </Link>
            <Link className="btn btn-ghost min-h-9 px-3 text-xs" href="/admin/calidad">
              <QualityIcon className="h-4 w-4" />
              Calidad
            </Link>
            <Link className="btn btn-ghost min-h-9 px-3 text-xs" href="/admin/mantenimiento">
              <MaintenanceIcon className="h-4 w-4" />
              Mantenimiento
            </Link>
          </TandaCard>
        </div>
      </section>
    </>
  );
}

function TandaCard({
  tanda,
  titulo,
  descripcion,
  icono,
  children,
}: {
  tanda: string;
  titulo: string;
  descripcion: string;
  icono: ReactNode;
  children: ReactNode;
}) {
  return (
    <article className="panel">
      <div className="panel-body space-y-3">
        <div className="flex items-center justify-between gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-300">
            {icono}
          </span>
          <Badge tone="muted">{tanda}</Badge>
        </div>
        <div>
          <h3 className="text-sm font-semibold text-white">{titulo}</h3>
          <p className="mt-1 text-xs leading-5 text-slate-400">{descripcion}</p>
        </div>
        <div className="flex flex-wrap gap-2 pt-1">{children}</div>
      </div>
    </article>
  );
}
