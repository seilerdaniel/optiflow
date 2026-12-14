'use client';

import { Badge } from '@/components/Badge';
import { ArrowUpRightIcon, CheckIcon, ClockIcon } from '@/components/icons';
import { formatDate } from '@/lib/format';
import { Chip, ESTADO_MURO_META, ORDEN_ESTADOS, itemVencido } from '@/components/muro-especiales/ui';
import type { EstadoMuro, ItemMuroEspecial } from '@/types/optiflow';

export function KanbanMuro({
  items,
  puedeGestionar,
  cambiandoId,
  onEditar,
  onCambiarEstado,
}: {
  items: ItemMuroEspecial[];
  puedeGestionar: boolean;
  cambiandoId: number | null;
  onEditar: (item: ItemMuroEspecial) => void;
  onCambiarEstado: (item: ItemMuroEspecial, estado: EstadoMuro) => void;
}) {
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      {ORDEN_ESTADOS.map((estado) => {
        const meta = ESTADO_MURO_META[estado];
        const Icon = meta.icon;
        const columna = items.filter((item) => item.estado_muro === estado);

        return (
          <section
            key={estado}
            className="flex min-h-[240px] flex-col rounded-xl border border-white/10 bg-white/[0.02]"
            aria-label={`Columna ${meta.etiqueta}`}
          >
            <header className="flex items-center justify-between gap-2 border-b border-white/10 px-3 py-2.5">
              <div className="flex items-center gap-2">
                <span className="text-slate-400">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <h3 className="text-sm font-semibold text-white">{meta.etiqueta}</h3>
              </div>
              <Badge tone={meta.tone}>{columna.length}</Badge>
            </header>

            <div className="flex flex-1 flex-col gap-2 p-3">
              {columna.length === 0 ? (
                <p className="rounded-lg border border-dashed border-white/10 px-3 py-6 text-center text-xs text-slate-500">
                  Sin ítems en esta columna.
                </p>
              ) : (
                columna.map((item) => {
                  const vencido = itemVencido(item);
                  return (
                    <article
                      key={item.id}
                      className="flex flex-col gap-2 rounded-lg border border-white/10 bg-[#14171a] p-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-mono text-[11px] font-semibold text-cian">
                            {item.numero_ot ?? 'Sin OT'}
                          </p>
                          <p className="truncate text-xs text-slate-300">{item.cliente_nombre}</p>
                        </div>
                        <Badge tone={item.linea === 'Cocinas' ? 'cocinas' : 'placares'}>
                          {item.linea}
                        </Badge>
                      </div>

                      <p className="text-sm font-medium leading-5 text-slate-100">{item.tipo_pieza}</p>

                      <div className="flex flex-wrap gap-1">
                        {item.lleva_lustre ? <Chip tone="cian">{item.tipo_lustre}</Chip> : null}
                        {item.lleva_led ? <Chip tone="warning">LED</Chip> : null}
                        {item.enchapado_origen === 'Tercerizado' ? (
                          <Chip tone="danger">Tercerizado</Chip>
                        ) : null}
                      </div>

                      <div className="flex items-center justify-between text-[11px]">
                        <span className={vencido ? 'text-rose-300' : 'text-slate-400'}>
                          {item.fecha_limite_entrega
                            ? `Límite ${formatDate(item.fecha_limite_entrega)}`
                            : 'Sin fecha límite'}
                        </span>
                        <span className="text-slate-500">
                          {item.etapas_completadas}/{item.etapas_aplicadas || 0}
                        </span>
                      </div>

                      <div className="mt-1 flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => onEditar(item)}
                          className="focus-ring rounded-md border border-white/10 px-2 py-1 text-[11px] text-slate-200 hover:bg-white/5"
                        >
                          Editar
                        </button>
                        {puedeGestionar ? (
                          <>
                            {estado !== 'Pendiente' ? (
                              <button
                                type="button"
                                onClick={() => onCambiarEstado(item, 'Pendiente')}
                                disabled={cambiandoId === item.id}
                                className="focus-ring rounded-md border border-white/10 px-2 py-1 text-[11px] text-slate-300 hover:bg-white/5 disabled:opacity-50"
                              >
                                <ClockIcon className="mr-1 inline h-3 w-3" aria-hidden="true" />
                                Para hacer
                              </button>
                            ) : null}
                            {estado !== 'En Proceso' ? (
                              <button
                                type="button"
                                onClick={() => onCambiarEstado(item, 'En Proceso')}
                                disabled={cambiandoId === item.id}
                                className="focus-ring rounded-md border border-white/10 px-2 py-1 text-[11px] text-slate-300 hover:bg-white/5 disabled:opacity-50"
                              >
                                <ArrowUpRightIcon className="mr-1 inline h-3 w-3" aria-hidden="true" />
                                En proceso
                              </button>
                            ) : null}
                            {estado !== 'Completado' ? (
                              <button
                                type="button"
                                onClick={() => onCambiarEstado(item, 'Completado')}
                                disabled={cambiandoId === item.id}
                                className="focus-ring rounded-md border border-emerald-500/40 px-2 py-1 text-[11px] text-emerald-200 hover:bg-emerald-500/10 disabled:opacity-50"
                              >
                                <CheckIcon className="mr-1 inline h-3 w-3" aria-hidden="true" />
                                Completar
                              </button>
                            ) : null}
                          </>
                        ) : null}
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
