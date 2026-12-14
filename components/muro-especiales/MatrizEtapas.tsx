'use client';

import { Badge } from '@/components/Badge';
import { EmptyState } from '@/components/EmptyState';
import { ETAPAS_MURO } from '@/lib/muro-especiales/dominio';
import { CheckIcon } from '@/components/icons';
import type { ClaveEtapaMuro, ItemMuroEspecial } from '@/types/optiflow';

export function MatrizEtapas({
  items,
  puedeGestionar,
  cambiandoId,
  onEditar,
  onToggleEtapa,
}: {
  items: ItemMuroEspecial[];
  puedeGestionar: boolean;
  cambiandoId: number | null;
  onEditar: (item: ItemMuroEspecial) => void;
  onToggleEtapa: (item: ItemMuroEspecial, clave: ClaveEtapaMuro) => void;
}) {
  if (items.length === 0) {
    return (
      <EmptyState
        title="Sin piezas para la matriz"
        description="Cuando cargues ítems, acá vas a ver el estado de cada máquina sin orden obligatorio."
        className="border-0 bg-transparent"
      />
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="min-w-[1080px] border-separate border-spacing-0 text-left">
        <thead>
          <tr>
            <th
              scope="col"
              className="sticky left-0 z-10 border-b border-white/10 bg-[#14171a] px-3 py-2 text-[11px] font-medium text-slate-400"
            >
              Pieza · OT
            </th>
            {ETAPAS_MURO.map((etapa) => (
              <th
                key={etapa.clave}
                scope="col"
                className="border-b border-white/10 px-2 py-2 text-center text-[10px] font-medium uppercase tracking-wide text-slate-400"
              >
                {etapa.nombre}
              </th>
            ))}
            <th
              scope="col"
              className="border-b border-white/10 px-3 py-2 text-right text-[11px] font-medium text-slate-400"
            >
              Acción
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.id}>
              <th
                scope="row"
                className="sticky left-0 z-10 border-b border-white/[0.06] bg-[#14171a] px-3 py-2 text-left"
              >
                <p className="max-w-[200px] truncate text-xs font-medium text-slate-100">
                  {item.tipo_pieza}
                </p>
                <div className="mt-0.5 flex items-center gap-1.5">
                  <span className="font-mono text-[10px] text-cian">
                    {item.numero_ot ?? 'Sin OT'}
                  </span>
                  {item.lleva_lustre ? (
                    <Badge tone="cian" className="px-1.5 py-0 text-[9px]">
                      {item.tipo_lustre}
                    </Badge>
                  ) : null}
                </div>
              </th>

              {ETAPAS_MURO.map((etapa) => {
                const registro = item.etapas.find((e) => e.etapa === etapa.clave);
                const aplicada = registro?.aplicada ?? false;
                const completada = registro?.completada ?? false;
                const clases = completada
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                  : aplicada
                    ? 'border-cian/40 bg-cian/10 text-cyan-200'
                    : 'border-white/10 bg-white/[0.02] text-slate-600';

                const titulo = [
                  etapa.nombre,
                  aplicada ? 'Aplica' : 'No aplica',
                  registro?.operario_nombre ? `Operario: ${registro.operario_nombre}` : null,
                  registro?.fecha_real ? `Real: ${registro.fecha_real}` : null,
                  registro?.observacion ? `Obs: ${registro.observacion}` : null,
                ]
                  .filter(Boolean)
                  .join(' · ');

                return (
                  <td key={etapa.clave} className="border-b border-white/[0.06] px-1.5 py-2 text-center">
                    <button
                      type="button"
                      disabled={!puedeGestionar || cambiandoId === item.id}
                      onClick={() => onToggleEtapa(item, etapa.clave)}
                      title={titulo}
                      aria-label={`${completada ? 'Desmarcar' : 'Marcar'} ${etapa.nombre} en ${item.tipo_pieza}`}
                      className={`focus-ring inline-flex h-9 w-full min-w-[54px] items-center justify-center rounded-md border transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${clases}`}
                    >
                      {completada ? (
                        <CheckIcon className="h-4 w-4" aria-hidden="true" />
                      ) : aplicada ? (
                        <span className="text-[10px]">Aplica</span>
                      ) : (
                        <span className="text-[10px]">—</span>
                      )}
                    </button>
                    {aplicada ? (
                      <p className="mt-0.5 truncate text-[9px] text-slate-500">
                        {registro?.operario_nombre ?? registro?.fecha_real ?? ''}
                      </p>
                    ) : null}
                  </td>
                );
              })}

              <td className="border-b border-white/[0.06] px-3 py-2 text-right">
                <button
                  type="button"
                  onClick={() => onEditar(item)}
                  className="focus-ring rounded-md border border-white/10 px-2 py-1 text-[11px] text-slate-200 hover:bg-white/5"
                >
                  Detalle
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
