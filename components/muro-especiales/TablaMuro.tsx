'use client';

import { Badge } from '@/components/Badge';
import { EmptyState } from '@/components/EmptyState';
import { formatDate } from '@/lib/format';
import { Chip, EstadoMuroBadge, diasHasta, itemVencido } from '@/components/muro-especiales/ui';
import type { EstadoMuro, ItemMuroEspecial } from '@/types/optiflow';

const SIGUIENTE_ESTADO: Record<EstadoMuro, EstadoMuro> = {
  Pendiente: 'En Proceso',
  'En Proceso': 'Completado',
  Completado: 'Pendiente',
};

export function TablaMuro({
  items,
  puedeGestionar,
  cambiandoId,
  onEditar,
  onArchivar,
  onCambiarEstado,
}: {
  items: ItemMuroEspecial[];
  puedeGestionar: boolean;
  cambiandoId: number | null;
  onEditar: (item: ItemMuroEspecial) => void;
  onArchivar: (item: ItemMuroEspecial) => void;
  onCambiarEstado: (item: ItemMuroEspecial, estado: EstadoMuro) => void;
}) {
  if (items.length === 0) {
    return (
      <EmptyState
        title="No hay ítems en el muro"
        description="Cargá la primera pieza especial con su OT, lustre, LED y enchapado para empezar a seguirla."
        className="border-0 bg-transparent"
      />
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="data-table min-w-[980px]">
        <thead>
          <tr>
            <th scope="col">OT · Cliente</th>
            <th scope="col">Pieza</th>
            <th scope="col">Línea</th>
            <th scope="col">Acabados</th>
            <th scope="col">Etapas</th>
            <th scope="col">Entrega</th>
            <th scope="col">Estado</th>
            <th scope="col" className="text-right">
              Acciones
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => {
            const vencido = itemVencido(item);
            const dias = diasHasta(item.fecha_limite_entrega);
            const pct =
              item.etapas_aplicadas > 0
                ? Math.round((item.etapas_completadas / item.etapas_aplicadas) * 100)
                : 0;

            return (
              <tr key={item.id}>
                <td>
                  <div className="min-w-0">
                    <p className="font-mono text-xs font-semibold text-cian">
                      {item.numero_ot ?? 'Sin OT'}
                    </p>
                    <p className="truncate text-xs text-slate-300">{item.cliente_nombre}</p>
                  </div>
                </td>
                <td>
                  <p className="max-w-[220px] truncate text-sm text-slate-100">
                    {item.tipo_pieza}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {[`×${item.cantidad}`, item.medidas].filter(Boolean).join(' · ') || 'Sin medidas'}
                  </p>
                </td>
                <td>
                  <Badge tone={item.linea === 'Cocinas' ? 'cocinas' : 'placares'}>
                    {item.linea}
                  </Badge>
                </td>
                <td>
                  <div className="flex flex-wrap gap-1">
                    {item.lleva_lustre ? (
                      <Chip tone="cian">Lustre {item.tipo_lustre}</Chip>
                    ) : null}
                    {item.lleva_led ? <Chip tone="warning">LED</Chip> : null}
                    {item.enchapado_origen === 'Tercerizado' ? (
                      <Chip tone="danger">Ench. tercerizado</Chip>
                    ) : (
                      <Chip>Ench. fábrica</Chip>
                    )}
                  </div>
                </td>
                <td>
                  <div className="min-w-[110px]">
                    <p className="text-[11px] text-slate-400">
                      {item.etapas_completadas}/{item.etapas_aplicadas || 0} máquinas
                    </p>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className={`h-full ${pct === 100 ? 'bg-emerald-400' : 'bg-cian'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </td>
                <td>
                  <p className={vencido ? 'text-xs font-medium text-rose-300' : 'text-xs text-slate-300'}>
                    {formatDate(item.fecha_limite_entrega)}
                  </p>
                  {vencido && dias !== null ? (
                    <p className="text-[10px] text-rose-300">{Math.abs(dias)} d vencido</p>
                  ) : null}
                  {item.fecha_real_entrega ? (
                    <p className="text-[10px] text-emerald-300">
                      Real: {formatDate(item.fecha_real_entrega)}
                    </p>
                  ) : null}
                </td>
                <td>
                  <EstadoMuroBadge estado={item.estado_muro} />
                </td>
                <td>
                  <div className="flex flex-wrap justify-end gap-1.5">
                    {puedeGestionar ? (
                      <button
                        type="button"
                        onClick={() => onCambiarEstado(item, SIGUIENTE_ESTADO[item.estado_muro])}
                        disabled={cambiandoId === item.id}
                        className="focus-ring rounded-lg border border-white/10 px-2 py-1 text-[11px] text-slate-300 hover:bg-white/5 disabled:opacity-50"
                        title={`Pasar a ${SIGUIENTE_ESTADO[item.estado_muro]}`}
                      >
                        → {SIGUIENTE_ESTADO[item.estado_muro]}
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => onEditar(item)}
                      className="focus-ring rounded-lg border border-white/10 px-2 py-1 text-[11px] text-slate-200 hover:bg-white/5"
                    >
                      Editar
                    </button>
                    {puedeGestionar ? (
                      <button
                        type="button"
                        onClick={() => onArchivar(item)}
                        className="focus-ring rounded-lg border border-cocinas/40 px-2 py-1 text-[11px] text-red-200 hover:bg-cocinas/10"
                      >
                        Archivar
                      </button>
                    ) : null}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
