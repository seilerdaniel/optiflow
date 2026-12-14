'use client';

import { useState } from 'react';

import { Badge, type BadgeTone } from '@/components/Badge';
import { EmptyState } from '@/components/EmptyState';
import { ModalMuro } from '@/components/muro-especiales/ModalMuro';
import { hoyLocal } from '@/components/muro-especiales/ui';
import { fetchJson } from '@/lib/seguimiento/cliente';
import { formatDate } from '@/lib/format';
import {
  ESTADOS_REPROCESO_MURO,
  MOTIVOS_REPROCESO_MURO,
  hoyISO,
} from '@/lib/muro-especiales/dominio';
import type {
  EstadoReprocesoMuro,
  ItemMuroEspecial,
  MotivoReprocesoMuro,
  ReprocesoMuro,
} from '@/types/optiflow';

const TONE_ESTADO: Record<EstadoReprocesoMuro, BadgeTone> = {
  Abierto: 'danger',
  'En Reposicion': 'warning',
  Resuelto: 'success',
};

interface FormReproceso {
  id: number | null;
  itemId: string;
  numeroOt: string;
  clienteNombre: string;
  piezaAfectada: string;
  cantidadAfectada: string;
  motivo: MotivoReprocesoMuro;
  detalleMotivo: string;
  estadoResolucion: EstadoReprocesoMuro;
  fechaRegistro: string;
  fechaResolucion: string;
}

function formVacio(): FormReproceso {
  return {
    id: null,
    itemId: '',
    numeroOt: '',
    clienteNombre: '',
    piezaAfectada: '',
    cantidadAfectada: '1',
    motivo: 'No se corto',
    detalleMotivo: '',
    estadoResolucion: 'Abierto',
    fechaRegistro: hoyLocal(),
    fechaResolucion: '',
  };
}

function formDesdeReproceso(reproceso: ReprocesoMuro): FormReproceso {
  return {
    id: reproceso.id,
    itemId: reproceso.item_id ? String(reproceso.item_id) : '',
    numeroOt: reproceso.numero_ot ?? '',
    clienteNombre: reproceso.cliente_nombre ?? '',
    piezaAfectada: reproceso.pieza_afectada,
    cantidadAfectada: String(reproceso.cantidad_afectada),
    motivo: reproceso.motivo,
    detalleMotivo: reproceso.detalle_motivo ?? '',
    estadoResolucion: reproceso.estado_resolucion,
    fechaRegistro: reproceso.fecha_registro,
    fechaResolucion: reproceso.fecha_resolucion ?? '',
  };
}

export function ReprocesosMuro({
  reprocesos,
  items,
  puedeGestionar,
  onRefresh,
}: {
  reprocesos: ReprocesoMuro[];
  items: ItemMuroEspecial[];
  puedeGestionar: boolean;
  onRefresh: () => Promise<void> | void;
}) {
  const [form, setForm] = useState<FormReproceso | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function alCambiarItem(itemId: string) {
    if (!form) return;
    const item = items.find((i) => String(i.id) === itemId);
    setForm({
      ...form,
      itemId,
      piezaAfectada: form.piezaAfectada || item?.tipo_pieza || '',
      numeroOt: form.numeroOt || item?.numero_ot || '',
      clienteNombre: form.clienteNombre || item?.cliente_nombre || '',
    });
  }

  async function guardar() {
    if (!form) return;
    if (!form.piezaAfectada.trim() && !form.itemId) {
      setError('La pieza afectada es obligatoria.');
      return;
    }

    const body = {
      item_id: form.itemId || null,
      numero_ot: form.numeroOt.trim() || null,
      cliente_nombre: form.clienteNombre.trim() || null,
      pieza_afectada: form.piezaAfectada.trim(),
      cantidad_afectada: Number(form.cantidadAfectada) || 1,
      motivo: form.motivo,
      detalle_motivo: form.detalleMotivo.trim() || null,
      estado_resolucion: form.estadoResolucion,
      fecha_registro: form.fechaRegistro || hoyISO(),
      fecha_resolucion: form.fechaResolucion || null,
    };

    setGuardando(true);
    setError(null);
    try {
      if (form.id) {
        await fetchJson(`/api/muro-especiales/reprocesos/${form.id}`, {
          method: 'PATCH',
          body: JSON.stringify(body),
        });
      } else {
        await fetchJson('/api/muro-especiales/reprocesos', {
          method: 'POST',
          body: JSON.stringify(body),
        });
      }
      await onRefresh();
      setForm(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el reproceso.');
    } finally {
      setGuardando(false);
    }
  }

  async function resolver(reproceso: ReprocesoMuro) {
    setGuardando(true);
    setError(null);
    try {
      await fetchJson(`/api/muro-especiales/reprocesos/${reproceso.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ estado_resolucion: 'Resuelto' }),
      });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo resolver el reproceso.');
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="space-y-3">
      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-950/50 px-4 py-3 text-sm text-rose-100"
        >
          {error}
        </div>
      ) : null}

      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-slate-400">
          {reprocesos.filter((r) => r.estado_resolucion !== 'Resuelto').length} abiertos de{' '}
          {reprocesos.length} registrados.
        </p>
        {puedeGestionar ? (
          <button
            type="button"
            onClick={() => {
              setError(null);
              setForm(formVacio());
            }}
            className="btn btn-primary min-h-9 px-3 text-xs"
          >
            + Registrar reproceso
          </button>
        ) : null}
      </div>

      {reprocesos.length === 0 ? (
        <EmptyState
          title="Sin reprocesos registrados"
          description="Cuando una pieza no se cortó, se usó para otro cliente o vino dañada, registralo acá."
          className="border-0 bg-transparent"
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="data-table min-w-[860px]">
            <thead>
              <tr>
                <th scope="col">Fecha</th>
                <th scope="col">Pieza · Cliente</th>
                <th scope="col">Motivo</th>
                <th scope="col">Cant.</th>
                <th scope="col">Estado</th>
                <th scope="col" className="text-right">
                  Acciones
                </th>
              </tr>
            </thead>
            <tbody>
              {reprocesos.map((reproceso) => (
                <tr key={reproceso.id}>
                  <td className="whitespace-nowrap text-xs text-slate-400">
                    {formatDate(reproceso.fecha_registro)}
                    {reproceso.fecha_resolucion ? (
                      <span className="block text-[10px] text-emerald-300">
                        Resuelto {formatDate(reproceso.fecha_resolucion)}
                      </span>
                    ) : null}
                  </td>
                  <td>
                    <p className="text-sm text-slate-100">{reproceso.pieza_afectada}</p>
                    <p className="text-[11px] text-slate-500">
                      {[reproceso.numero_ot, reproceso.cliente_nombre].filter(Boolean).join(' · ') ||
                        'Sin OT'}
                    </p>
                  </td>
                  <td>
                    <p className="text-xs text-slate-200">{reproceso.motivo}</p>
                    {reproceso.detalle_motivo ? (
                      <p className="max-w-[240px] truncate text-[10px] text-slate-500">
                        {reproceso.detalle_motivo}
                      </p>
                    ) : null}
                  </td>
                  <td className="text-xs text-slate-300">×{reproceso.cantidad_afectada}</td>
                  <td>
                    <Badge tone={TONE_ESTADO[reproceso.estado_resolucion]} dot>
                      {reproceso.estado_resolucion}
                    </Badge>
                  </td>
                  <td>
                    <div className="flex flex-wrap justify-end gap-1.5">
                      {puedeGestionar && reproceso.estado_resolucion !== 'Resuelto' ? (
                        <button
                          type="button"
                          onClick={() => resolver(reproceso)}
                          disabled={guardando}
                          className="focus-ring rounded-lg border border-emerald-500/40 px-2 py-1 text-[11px] text-emerald-200 hover:bg-emerald-500/10 disabled:opacity-50"
                        >
                          Resolver
                        </button>
                      ) : null}
                      {puedeGestionar ? (
                        <button
                          type="button"
                          onClick={() => {
                            setError(null);
                            setForm(formDesdeReproceso(reproceso));
                          }}
                          className="focus-ring rounded-lg border border-white/10 px-2 py-1 text-[11px] text-slate-200 hover:bg-white/5"
                        >
                          Editar
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {form ? (
        <ModalMuro
          open
          onClose={() => setForm(null)}
          title={form.id ? 'Editar reproceso' : 'Registrar reproceso'}
          description="El reproceso queda vinculado a la pieza afectada y se puede seguir hasta su resolución."
          footer={
            <>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setForm(null)}
                disabled={guardando}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={guardar}
                disabled={guardando}
              >
                {guardando ? 'Guardando…' : form.id ? 'Guardar cambios' : 'Registrar'}
              </button>
            </>
          }
        >
          {error ? (
            <div
              role="alert"
              className="mb-4 rounded-xl border border-rose-500/40 bg-rose-950/50 px-4 py-3 text-sm text-rose-100"
            >
              {error}
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block sm:col-span-2">
              <span className="label">Pieza del muro (opcional)</span>
              <select
                value={form.itemId}
                onChange={(event) => alCambiarItem(event.target.value)}
                className="select mt-1.5"
              >
                <option value="">Sin vincular</option>
                {items.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.numero_ot ? `${item.numero_ot} · ` : ''}
                    {item.tipo_pieza} ({item.cliente_nombre})
                  </option>
                ))}
              </select>
            </label>

            <label className="block sm:col-span-2">
              <span className="label">Pieza afectada</span>
              <input
                value={form.piezaAfectada}
                onChange={(event) =>
                  setForm({ ...form, piezaAfectada: event.target.value })
                }
                className="input mt-1.5"
              />
            </label>

            <label className="block">
              <span className="label">Cantidad afectada</span>
              <input
                type="number"
                min={1}
                value={form.cantidadAfectada}
                onChange={(event) =>
                  setForm({ ...form, cantidadAfectada: event.target.value })
                }
                className="input mt-1.5"
              />
            </label>

            <label className="block">
              <span className="label">Motivo</span>
              <select
                value={form.motivo}
                onChange={(event) =>
                  setForm({ ...form, motivo: event.target.value as MotivoReprocesoMuro })
                }
                className="select mt-1.5"
              >
                {MOTIVOS_REPROCESO_MURO.map((motivo) => (
                  <option key={motivo} value={motivo}>
                    {motivo}
                  </option>
                ))}
              </select>
            </label>

            <label className="block sm:col-span-2">
              <span className="label">Detalle del motivo</span>
              <textarea
                value={form.detalleMotivo}
                onChange={(event) =>
                  setForm({ ...form, detalleMotivo: event.target.value })
                }
                className="input mt-1.5 min-h-16"
              />
            </label>

            <label className="block">
              <span className="label">Estado</span>
              <select
                value={form.estadoResolucion}
                onChange={(event) =>
                  setForm({
                    ...form,
                    estadoResolucion: event.target.value as EstadoReprocesoMuro,
                  })
                }
                className="select mt-1.5"
              >
                {ESTADOS_REPROCESO_MURO.map((estado) => (
                  <option key={estado} value={estado}>
                    {estado}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="label">Fecha de registro</span>
              <input
                type="date"
                value={form.fechaRegistro}
                onChange={(event) =>
                  setForm({ ...form, fechaRegistro: event.target.value })
                }
                className="input mt-1.5"
              />
            </label>

            <label className="block">
              <span className="label">Fecha de resolución</span>
              <input
                type="date"
                value={form.fechaResolucion}
                onChange={(event) =>
                  setForm({ ...form, fechaResolucion: event.target.value })
                }
                className="input mt-1.5"
              />
            </label>
          </div>
        </ModalMuro>
      ) : null}
    </div>
  );
}
