import type { Metadata } from 'next';
import Link from 'next/link';

import { AuthRequiredPanel, ApiErrorPanel } from '@/components/EmptyState';
import { OperatorsIcon } from '@/components/icons';
import { KpiCard } from '@/components/KpiCard';
import { PageHeader } from '@/components/PageHeader';
import { OperariosClient } from '@/components/operarios/OperariosClient';
import { formatInteger, plural } from '@/lib/format';
import { isAuthError, safeServerFetch } from '@/lib/api-server';
import type { OperariosResponse, SectoresResponse } from '@/types/optiflow';

export const metadata: Metadata = { title: 'Operarios' };
export const dynamic = 'force-dynamic';

export default async function OperariosPage() {
  const [result, sectoresResult] = await Promise.all([
    safeServerFetch<OperariosResponse>('/api/operarios?todos=1'),
    safeServerFetch<SectoresResponse>('/api/sectores?todos=1'),
  ]);

  const header = (
    <PageHeader
      eyebrow="Maestros · Personal"
      title="Maestro de operarios"
      description="Alta, edición y baja controlada de la nómina. Asigná sector habitual, marcá encargados y conservá el historial de fichajes."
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

  const operarios = result.data.operarios;
  const sectores = sectoresResult.ok ? sectoresResult.data.sectores : [];
  const activos = operarios.filter((op) => op.activo).length;
  const inactivos = operarios.length - activos;
  const conEtapas = operarios.filter((op) => (op.etapas_abiertas ?? 0) > 0).length;
  const etapasAbiertas = operarios.reduce((sum, op) => sum + (op.etapas_abiertas ?? 0), 0);

  return (
    <>
      {header}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Operarios"
          value={formatInteger(operarios.length)}
          hint={`${formatInteger(activos)} ${plural(activos, 'activo', 'activos')} · ${formatInteger(inactivos)} ${plural(inactivos, 'inactivo', 'inactivos')}`}
          tone="neutral"
          icon={<OperatorsIcon className="h-5 w-5" />}
        />
        <KpiCard label="Activos" value={formatInteger(activos)} hint="Pueden iniciar etapas" tone="cian" />
        <KpiCard
          label="Con etapas abiertas"
          value={formatInteger(conEtapas)}
          hint={`${formatInteger(etapasAbiertas)} ${plural(etapasAbiertas, 'etapa en curso', 'etapas en curso')}`}
          tone={conEtapas > 0 ? 'warning' : 'neutral'}
        />
        <KpiCard label="Inactivos" value={formatInteger(inactivos)} hint="Conservan su historial" tone="neutral" />
      </div>

      <OperariosClient operariosIniciales={operarios} sectores={sectores} />
    </>
  );
}
