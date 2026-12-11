import type { Metadata } from 'next';
import Link from 'next/link';

import { AuthRequiredPanel, ApiErrorPanel } from '@/components/EmptyState';
import { SectorsIcon } from '@/components/icons';
import { KpiCard } from '@/components/KpiCard';
import { PageHeader } from '@/components/PageHeader';
import { SectoresClient } from '@/components/sectores/SectoresClient';
import { formatInteger } from '@/lib/format';
import { isAuthError, safeServerFetch } from '@/lib/api-server';
import type { SectoresResponse } from '@/types/optiflow';

export const metadata: Metadata = { title: 'Sectores y flujos' };
export const dynamic = 'force-dynamic';

export default async function SectoresPage() {
  const result = await safeServerFetch<SectoresResponse>('/api/sectores?todos=1');

  const header = (
    <PageHeader
      eyebrow="Maestros · Flujos"
      title="Sectores y flujos de producción"
      description="Alta y edición de sectores: orden de flujo, línea, claves especiales y umbrales de alerta. El orden define los prerrequisitos del flujo (R6)."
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

  const { sectores, total } = result.data;
  const activos = sectores.filter((sector) => sector.activo).length;
  const compartidos = sectores.filter((sector) => sector.es_compartido).length;
  const especiales = sectores.filter((sector) => sector.clave_especial).length;

  return (
    <>
      {header}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Sectores"
          value={formatInteger(total)}
          hint={`${formatInteger(activos)} activos · ${formatInteger(total - activos)} inactivos`}
          tone="neutral"
          icon={<SectorsIcon className="h-5 w-5" />}
        />
        <KpiCard label="Activos" value={formatInteger(activos)} hint="Aceptan etapas nuevas" tone="cian" />
        <KpiCard label="Compartidos" value={formatInteger(compartidos)} hint="Aplican a ambas líneas" tone="placares" />
        <KpiCard label="Claves especiales" value={formatInteger(especiales)} hint="Vidrio, lustre, herrería, especiales" tone="warning" />
      </div>

      <SectoresClient sectoresIniciales={sectores} />

      <p className="mt-3 text-xs text-slate-500">
        Los sectores inactivos conservan su historial pero no aceptan etapas nuevas (R7). El borrado destructivo se
        bloquea cuando existen fichajes o piezas asociadas; en ese caso se ofrece la baja lógica.
      </p>
    </>
  );
}
