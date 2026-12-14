import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { PageHeader } from '@/components/PageHeader';
import { ApiErrorPanel } from '@/components/EmptyState';
import { MuroEspecialesClient } from '@/components/muro-especiales/MuroEspecialesClient';
import { obtenerSesionActual } from '@/lib/auth/session';
import { tieneCapacidad } from '@/lib/auth/permisos';
import { leerFiltrosMuro, obtenerPanelMuro } from '@/lib/muro-especiales/servicio';

export const metadata: Metadata = { title: 'Muro Especiales' };
export const dynamic = 'force-dynamic';

export default async function MuroEspecialesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sesion = await obtenerSesionActual();
  if (!sesion) redirect('/login?siguiente=/admin/muro-especiales');

  const params = await searchParams;
  const search = new URLSearchParams();
  for (const [clave, valor] of Object.entries(params)) {
    if (typeof valor === 'string') search.set(clave, valor);
    else if (Array.isArray(valor) && valor[0]) search.set(clave, valor[0]);
  }

  const puedeGestionar = tieneCapacidad(sesion.rol, 'gestionar_seguimiento');

  let inicial;
  try {
    inicial = await obtenerPanelMuro(leerFiltrosMuro(search));
  } catch (error) {
    console.error('[muro-especiales] error al cargar la página', error);
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Planta · Especiales"
          title="Muro y Control de Calidad · Especiales"
          description="Muro de piezas especiales, control de reprocesos y Cruz de Seguridad del sector."
        />
        <ApiErrorPanel
          message="No se pudo cargar el Muro de Especiales desde la base de datos."
          status={500}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Planta · Especiales"
        title="Muro y Control de Calidad · Especiales"
        description="Tablero de piezas a medida con lustre, LED y enchapado, matriz de máquinas no secuenciales, control de reprocesos y Cruz de Seguridad del sector."
      />
      <MuroEspecialesClient inicial={inicial} puedeGestionar={puedeGestionar} />
    </div>
  );
}
