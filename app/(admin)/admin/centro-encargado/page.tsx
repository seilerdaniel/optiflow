import type { Metadata } from 'next';
import Link from 'next/link';

import { CentroEncargadoClient } from '@/components/encargados/CentroEncargadoClient';
import { ApiErrorPanel, AuthRequiredPanel } from '@/components/EmptyState';
import { QualityIcon, TerminalIcon } from '@/components/icons';
import { PageHeader } from '@/components/PageHeader';
import { isAuthError, safeServerFetch } from '@/lib/api-server';
import type { ResumenEncargadoResponse } from '@/types/optiflow';

export const metadata: Metadata = { title: 'Centro de Encargados' };
export const dynamic = 'force-dynamic';

export default async function CentroEncargadoPage() {
  const resultado = await safeServerFetch<ResumenEncargadoResponse>('/api/encargados/resumen');

  const header = (
    <PageHeader
      eyebrow="Planta · Encargados"
      title="Centro de Encargados"
      description="Una sola vista diaria para revisar el avance de cada OT, los subflujos especiales, la meta de metros cortados y el estado operativo de planta."
      actions={
        <>
          <Link className="btn btn-ghost" href="/admin/muro-especiales">
            <QualityIcon className="h-4 w-4" />
            Muro Especiales
          </Link>
          <Link className="btn btn-primary" href="/terminal">
            <TerminalIcon className="h-4 w-4" />
            Abrir terminal
          </Link>
        </>
      }
    />
  );

  if (!resultado.ok && isAuthError(resultado)) {
    return (
      <>
        {header}
        <AuthRequiredPanel message="Iniciá sesión con tu cuenta de encargado para ver el resumen consolidado de planta." />
      </>
    );
  }

  if (!resultado.ok) {
    return (
      <>
        {header}
        <ApiErrorPanel message={resultado.error} status={resultado.status} />
      </>
    );
  }

  return (
    <>
      {header}
      <CentroEncargadoClient resumen={resultado.data} />
    </>
  );
}
