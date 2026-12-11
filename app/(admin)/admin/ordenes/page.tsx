import type { Metadata } from 'next';
import Link from 'next/link';

import { AuthRequiredPanel, ApiErrorPanel } from '@/components/EmptyState';
import { OrdersIcon, TerminalIcon } from '@/components/icons';
import { KpiCard } from '@/components/KpiCard';
import { PageHeader } from '@/components/PageHeader';
import { Panel } from '@/components/Panel';
import { OrdenesClient } from '@/components/ordenes/OrdenesClient';
import { formatInteger } from '@/lib/format';
import { isAuthError, safeServerFetch } from '@/lib/api-server';
import type { EstadoOT, OrdenesResponse } from '@/types/optiflow';

export const metadata: Metadata = { title: 'Órdenes de trabajo' };
export const dynamic = 'force-dynamic';

interface OrdenesPageProps {
  searchParams: Promise<{
    estado?: string;
    linea?: string;
    q?: string;
  }>;
}

const ESTADOS: EstadoOT[] = ['En Cola', 'En Producción', 'Detenido', 'Finalizado'];

export default async function OrdenesPage({ searchParams }: OrdenesPageProps) {
  const params = await searchParams;

  const query = new URLSearchParams();
  if (params.estado) query.set('estado', params.estado);
  if (params.linea) query.set('linea_area', params.linea);
  if (params.q) query.set('q', params.q);

  const queryString = query.toString();
  const result = await safeServerFetch<OrdenesResponse>(
    `/api/ordenes${queryString ? `?${queryString}` : ''}`,
  );

  const header = (
    <PageHeader
      eyebrow="Planta · Órdenes"
      title="Órdenes de trabajo"
      description="Listado de OTs con su avance troncal por sectores, sector actual y alertas de calidad. Creá nuevas órdenes, editá sus datos generales o eliminá una OT con confirmación explícita."
      actions={
        <>
          <Link className="btn btn-ghost" href="/admin/dashboard">
            Volver al dashboard
          </Link>
          <Link className="btn btn-ghost" href="/terminal">
            <TerminalIcon className="h-4 w-4" />
            Terminal
          </Link>
          <Link className="btn btn-primary" href="/admin/oficina-tecnica/despiece">
            + Nueva OT
          </Link>
        </>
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

  const { ordenes, total } = result.data;
  const enCola = ordenes.filter((ot) => ot.estado_general === 'En Cola').length;
  const enProduccion = ordenes.filter((ot) => ot.estado_general === 'En Producción').length;
  const detenidas = ordenes.filter((ot) => ot.estado_general === 'Detenido').length;
  const hayFiltros = Boolean(params.estado || params.linea || params.q);

  return (
    <>
      {header}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label={hayFiltros ? 'Resultados filtrados' : 'OTs totales'}
          value={formatInteger(total)}
          hint={hayFiltros ? 'Filtros aplicados sobre el listado' : 'Todas las OTs del sistema'}
          tone="neutral"
          icon={<OrdersIcon className="h-5 w-5" />}
        />
        <KpiCard
          label="En cola"
          value={formatInteger(enCola)}
          hint="Esperando iniciar el flujo"
          tone="neutral"
        />
        <KpiCard
          label="En producción"
          value={formatInteger(enProduccion)}
          hint="Con actividad en piso"
          tone="cian"
        />
        <KpiCard
          label="Detenidas"
          value={formatInteger(detenidas)}
          hint="Con no conformidad o pausa"
          tone={detenidas > 0 ? 'warning' : 'neutral'}
        />
      </div>

      <Panel
        title="Filtros"
        description="El API aplica los filtros sobre las OTs y devuelve el avance ya calculado."
        className="mt-4"
      >
        <form method="get" className="grid gap-3 md:grid-cols-[1fr_1fr_1.4fr_auto]">
          <label className="block">
            <span className="label">Estado</span>
            <select name="estado" defaultValue={params.estado ?? ''} className="select mt-1.5">
              <option value="">Todos los estados</option>
              {ESTADOS.map((estado) => (
                <option key={estado} value={estado}>
                  {estado}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="label">Línea</span>
            <select name="linea" defaultValue={params.linea ?? ''} className="select mt-1.5">
              <option value="">Todas las líneas</option>
              <option value="Placares">Placares</option>
              <option value="Cocinas">Cocinas</option>
            </select>
          </label>

          <label className="block">
            <span className="label">Buscar</span>
            <input
              type="search"
              name="q"
              defaultValue={params.q ?? ''}
              placeholder="N° de OT, cliente o modelo"
              className="input mt-1.5"
            />
          </label>

          <div className="flex items-end gap-2">
            <button type="submit" className="btn btn-primary">
              Filtrar
            </button>
            <Link className="btn btn-ghost" href="/admin/ordenes">
              Limpiar
            </Link>
          </div>
        </form>
      </Panel>

      <OrdenesClient ordenesIniciales={ordenes} hayFiltros={hayFiltros} />
    </>
  );
}