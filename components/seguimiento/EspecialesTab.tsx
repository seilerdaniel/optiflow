'use client';

import { useMemo, useState } from 'react';

import { Badge, type BadgeTone } from '@/components/Badge';
import { EmptyState } from '@/components/EmptyState';
import { Panel } from '@/components/Panel';
import {
  ETAPAS_ESPECIALES,
  TOTAL_MAQUINAS_ESPECIALES,
  contarEtapasHechas,
  etapasEspecialesConDefaults,
} from '@/lib/seguimiento/especiales';
import { fetchJson } from '@/lib/seguimiento/cliente';
import type { Operario, OrdenTrabajo } from '@/types/optiflow';
import type { PiezaSeguimientoItem } from './ModalNuevaPieza';

const hoyIso = () => new Date().toISOString().slice(0, 10);

const TONE_ESTADO: Record<string, BadgeTone> = {
  pendiente: 'warning',
  'en proceso': 'cian',
  completado: 'success',
};

interface FormState {
  id: number | null;
  numeroOt: string;
  otCliente: string;
  clienteNombre: string;
  lineaArea: string;
  tipoPieza: string;
  detalles: string;
  medidas: string;
  especificaciones: string;
  operarioResponsableId: string;
  fechaEntrega: string;
  fechaRegistro: string;
  estadoEspecial: string;
  fechaReal: string;
  etapas: Record<string, { hecho: boolean; fecha: string | null }>;
}

const FORM_VACIO: FormState = {
  id: null,
  numeroOt: '',
  otCliente: '',
  clienteNombre: '',
  lineaArea: '',
  tipoPieza: '',
  detalles: '',
  medidas: '',
  especificaciones: '',
  operarioResponsableId: '',
  fechaEntrega: '',
  fechaRegistro: hoyIso(),
  estadoEspecial: 'pendiente',
  fechaReal: '',
  etapas: etapasEspecialesConDefaults(null),
};

function formDesdePieza(pieza: PiezaSeguimientoItem): FormState {
  return {
    id: pieza.id,
    numeroOt: pieza.numeroOt,
    otCliente: pieza.otCliente ?? '',
    clienteNombre: pieza.clienteNombre,
    lineaArea: pieza.lineaArea ?? '',
    tipoPieza: pieza.tipoPieza,
    detalles: pieza.detalles ?? '',
    medidas: pieza.medidas ?? '',
    especificaciones: pieza.especificaciones ?? '',
    operarioResponsableId: pieza.operarioResponsableId ? String(pieza.operarioResponsableId) : '',
    fechaEntrega: pieza.fechaEntrega ?? '',
    fechaRegistro: pieza.fechaRegistro || hoyIso(),
    estadoEspecial: pieza.estadoEspecial ?? 'pendiente',
    fechaReal: pieza.fechaReal ?? '',
    etapas: etapasEspecialesConDefaults(pieza.etapasEspeciales),
  };
}

function diasHasta(fecha: string | null): number | null {
  if (!fecha) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(fecha);
  if (!match) return null;
  const objetivo = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const hoy = new Date();
  return Math.round((objetivo - Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate())) / 86_400_000);
}

export function EspecialesTab({
  piezas,
  operarios,
  ordenes,
  onRefrescar,
}: {
  piezas: PiezaSeguimientoItem[];
  operarios: Operario[];
  ordenes: OrdenTrabajo[];
  onRefrescar: () => Promise<void>;
}) {
  const [form, setForm] = useState<FormState | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState('');

  const filtradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return piezas
      .filter((p) => {
        if (!q) return true;
        const texto = `${p.numeroOt} ${p.clienteNombre} ${p.tipoPieza} ${p.operario_responsable_nombre ?? ''}`.toLowerCase();
        return texto.includes(q);
      })
      .sort((a, b) => {
        const orden = { pendiente: 0, 'en proceso': 1, completado: 2 } as Record<string, number>;
        const diff = (orden[a.estadoEspecial ?? 'pendiente'] ?? 0) - (orden[b.estadoEspecial ?? 'pendiente'] ?? 0);
        if (diff !== 0) return diff;
        return (a.fechaEntrega ?? '9999').localeCompare(b.fechaEntrega ?? '9999');
      });
  }, [piezas, busqueda]);

  const resumen = useMemo(() => {
    const base = { total: piezas.length, pendiente: 0, enProceso: 0, completado: 0, vencidas: 0 };
    for (const p of piezas) {
      if (p.estadoEspecial === 'completado') base.completado += 1;
      else if (p.estadoEspecial === 'en proceso') base.enProceso += 1;
      else base.pendiente += 1;
      const dias = diasHasta(p.fechaEntrega);
      if (p.estadoEspecial !== 'completado' && dias !== null && dias < 0) base.vencidas += 1;
    }
    return base;
  }, [piezas]);

  async function toggleMaquina(pieza: PiezaSeguimientoItem, clave: string) {
    const actual = etapasEspecialesConDefaults(pieza.etapasEspeciales);
    const previo = actual[clave] ?? { hecho: false, fecha: null };
    const siguiente = {
      ...actual,
      [clave]: { hecho: !previo.hecho, fecha: !previo.hecho ? hoyIso() : null },
    };
    setTogglingId(pieza.id);
    setError(null);
    try {
      await fetchJson(`/api/seguimiento-piezas/${pieza.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ etapas_especiales: siguiente }),
      });
      await onRefrescar();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo actualizar la máquina.');
    } finally {
      setTogglingId(null);
    }
  }

  function alCambiarOt(numeroOt: string) {
    if (!form) return;
    const ot = ordenes.find((o) => o.numero_ot.toLowerCase() === numeroOt.trim().toLowerCase());
    setForm({
      ...form,
      numeroOt,
      ...(ot
        ? {
            clienteNombre: form.clienteNombre || ot.cliente,
            lineaArea: form.lineaArea || ot.linea_area,
            otCliente: form.otCliente || ot.cliente,
          }
        : {}),
    });
  }

  async function guardar() {
    if (!form) return;
    if (!form.numeroOt.trim() || !form.clienteNombre.trim() || !form.tipoPieza.trim()) {
      setError('OT, cliente y nombre de la pieza son obligatorios.');
      return;
    }
    setGuardando(true);
    setError(null);
    try {
      const body = {
        numero_ot: form.numeroOt.trim(),
        ot_cliente: form.otCliente.trim() || null,
        cliente_nombre: form.clienteNombre.trim(),
        linea_area: form.lineaArea || null,
        tipo_pieza: form.tipoPieza.trim(),
        detalles: form.detalles.trim() || null,
        medidas: form.medidas.trim() || null,
        especificaciones: form.especificaciones.trim() || null,
        operario_responsable_id: form.operarioResponsableId || null,
        fecha_entrega: form.fechaEntrega || null,
        fecha_registro: form.fechaRegistro || hoyIso(),
        estado_especial: form.estadoEspecial,
        fecha_real: form.fechaReal || null,
        etapas_especiales: form.etapas,
      };
      if (form.id) {
        await fetchJson(`/api/seguimiento-piezas/${form.id}`, {
          method: 'PATCH',
          body: JSON.stringify(body),
        });
      } else {
        await fetchJson('/api/seguimiento-piezas/especiales', {
          method: 'POST',
          body: JSON.stringify(body),
        });
      }
      await onRefrescar();
      setForm(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la pieza especial.');
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="space-y-4">
      {error ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-950/50 px-4 py-3 text-sm text-rose-100"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="rounded-lg border border-rose-300/30 px-3 py-1.5 text-xs font-medium hover:bg-rose-300/10"
          >
            Cerrar
          </button>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
          <p className="text-xs text-zinc-400">Piezas especiales</p>
          <p className="mt-1 text-2xl font-bold text-zinc-100">{resumen.total}</p>
        </div>
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
          <p className="text-xs text-zinc-400">Pendientes</p>
          <p className="mt-1 text-2xl font-bold text-amber-400">{resumen.pendiente}</p>
        </div>
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
          <p className="text-xs text-zinc-400">En proceso</p>
          <p className="mt-1 text-2xl font-bold text-sky-400">{resumen.enProceso}</p>
        </div>
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
          <p className="text-xs text-zinc-400">Completadas</p>
          <p className="mt-1 text-2xl font-bold text-emerald-400">{resumen.completado}</p>
        </div>
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
          <p className="text-xs text-zinc-400">Vencidas sin completar</p>
          <p className="mt-1 text-2xl font-bold text-rose-400">{resumen.vencidas}</p>
        </div>
      </div>

      <Panel
        title="Piezas Especiales a medida"
        description="Cada pieza conserva su OT y su línea de origen. Las máquinas se marcan de forma independiente, sin orden obligatorio."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={busqueda}
              onChange={(event) => setBusqueda(event.target.value)}
              placeholder="Buscar OT, cliente, pieza…"
              className="input max-w-[220px]"
            />
            <button
              type="button"
              onClick={() => {
                setError(null);
                setForm({ ...FORM_VACIO, etapas: etapasEspecialesConDefaults(null) });
              }}
              className="btn btn-primary min-h-9 px-3 text-xs"
            >
              + Nueva pieza especial
            </button>
          </div>
        }
        bodyClassName="p-4"
      >
        {filtradas.length === 0 ? (
          <EmptyState
            title="No hay piezas especiales cargadas"
            description="Creá la primera pieza especial asociándola a una OT y a su línea de origen."
            className="border-0 bg-transparent"
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filtradas.map((pieza) => {
              const etapas = etapasEspecialesConDefaults(pieza.etapasEspeciales);
              const hechas = contarEtapasHechas(pieza.etapasEspeciales);
              const pct = Math.round((hechas / TOTAL_MAQUINAS_ESPECIALES) * 100);
              const estado = pieza.estadoEspecial ?? 'pendiente';
              const dias = diasHasta(pieza.fechaEntrega);
              const vencida = estado !== 'completado' && dias !== null && dias < 0;
              return (
                <article
                  key={pieza.id}
                  className="flex flex-col gap-3 rounded-xl border border-zinc-800 bg-zinc-950 p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-mono text-sm font-bold text-amber-400">{pieza.numeroOt}</p>
                      <p className="truncate text-xs text-zinc-400">{pieza.clienteNombre}</p>
                    </div>
                    <Badge tone={TONE_ESTADO[estado] ?? 'neutral'} dot>
                      {estado}
                    </Badge>
                  </div>

                  <div>
                    <p className="text-sm font-semibold text-zinc-100">{pieza.tipoPieza}</p>
                    <p className="mt-0.5 text-[11px] text-zinc-400">
                      {[pieza.medidas, pieza.lineaArea ? `Línea ${pieza.lineaArea}` : null]
                        .filter(Boolean)
                        .join(' · ') || 'Sin medidas'}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div>
                      <p className="text-zinc-500">Responsable</p>
                      <p className="truncate text-zinc-200">
                        {pieza.operario_responsable_nombre ?? 'Sin asignar'}
                      </p>
                    </div>
                    <div>
                      <p className="text-zinc-500">Entrega</p>
                      <p className={vencida ? 'font-medium text-rose-300' : 'text-zinc-200'}>
                        {pieza.fechaEntrega ?? 'Sin fecha'}
                        {vencida ? ` (${Math.abs(dias!)} d)` : null}
                      </p>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-[11px] text-zinc-400">
                      <span>
                        Máquinas {hechas}/{TOTAL_MAQUINAS_ESPECIALES}
                      </span>
                      <span>{pct}%</span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                      <div
                        className={`h-full ${pct === 100 ? 'bg-emerald-500' : 'bg-sky-500'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    {ETAPAS_ESPECIALES.filter((etapa) => etapa.tipo === 'maquina').map((etapa) => {
                      const hecho = etapas[etapa.clave]?.hecho ?? false;
                      return (
                        <button
                          key={etapa.clave}
                          type="button"
                          disabled={togglingId === pieza.id}
                          onClick={() => toggleMaquina(pieza, etapa.clave)}
                          className={`rounded-md border px-1.5 py-1 text-left text-[10px] transition ${
                            hecho
                              ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                              : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:border-zinc-700'
                          }`}
                          title={etapas[etapa.clave]?.fecha ?? 'Marcar como hecha'}
                        >
                          {hecho ? '✓ ' : ''}
                          {etapa.nombre}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap gap-1.5 text-[10px] text-zinc-400">
                    <span className="rounded bg-zinc-900 px-1.5 py-0.5">
                      Inicio: {etapas.fecha_inicio?.fecha ?? '—'}
                    </span>
                    <span className="rounded bg-zinc-900 px-1.5 py-0.5">
                      Fin: {etapas.fecha_fin?.fecha ?? '—'}
                    </span>
                    <span className="rounded bg-zinc-900 px-1.5 py-0.5">
                      Real: {pieza.fechaReal ?? '—'}
                    </span>
                  </div>

                  <div className="mt-auto flex justify-end gap-2 border-t border-zinc-800/80 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setForm(formDesdePieza(pieza));
                      }}
                      className="rounded-lg border border-zinc-700 px-2.5 py-1 text-xs text-zinc-200 hover:bg-zinc-800"
                    >
                      Editar / renombrar
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </Panel>

      {form ? (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={form.id ? 'Editar pieza especial' : 'Nueva pieza especial'}
        >
          <div className="my-6 w-full max-w-3xl rounded-2xl border border-white/10 bg-slate-950 p-5 shadow-2xl">
            <h2 className="text-lg font-semibold text-white">
              {form.id ? 'Editar pieza especial' : 'Nueva pieza especial'}
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              La pieza pertenece a una OT y conserva su línea de origen. Podés renombrarla y corregir cualquier campo en
              cualquier momento.
            </p>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="label">N° de OT</span>
                <input
                  list="ordenes-especiales"
                  value={form.numeroOt}
                  onChange={(event) => alCambiarOt(event.target.value)}
                  className="input mt-1.5"
                  autoFocus
                />
                <datalist id="ordenes-especiales">
                  {ordenes.map((ot) => (
                    <option key={ot.id} value={ot.numero_ot}>
                      {ot.cliente}
                    </option>
                  ))}
                </datalist>
              </label>

              <label className="block">
                <span className="label">OT del cliente</span>
                <input
                  value={form.otCliente}
                  onChange={(event) => setForm({ ...form, otCliente: event.target.value })}
                  className="input mt-1.5"
                />
              </label>

              <label className="block">
                <span className="label">Nombre del cliente</span>
                <input
                  value={form.clienteNombre}
                  onChange={(event) => setForm({ ...form, clienteNombre: event.target.value })}
                  className="input mt-1.5"
                />
              </label>

              <label className="block">
                <span className="label">Línea de origen</span>
                <select
                  value={form.lineaArea}
                  onChange={(event) => setForm({ ...form, lineaArea: event.target.value })}
                  className="select mt-1.5"
                >
                  <option value="">Sin definir</option>
                  <option value="Placares">Placares</option>
                  <option value="Cocinas">Cocinas</option>
                </select>
              </label>

              <label className="block sm:col-span-2">
                <span className="label">Nombre de la pieza</span>
                <input
                  value={form.tipoPieza}
                  onChange={(event) => setForm({ ...form, tipoPieza: event.target.value })}
                  className="input mt-1.5"
                  placeholder="Ej. Panel curvo, moldura especial, tapa tallada…"
                />
              </label>

              <label className="block sm:col-span-2">
                <span className="label">Detalles</span>
                <textarea
                  value={form.detalles}
                  onChange={(event) => setForm({ ...form, detalles: event.target.value })}
                  className="input mt-1.5 min-h-20"
                />
              </label>

              <label className="block">
                <span className="label">Medidas</span>
                <input
                  value={form.medidas}
                  onChange={(event) => setForm({ ...form, medidas: event.target.value })}
                  className="input mt-1.5"
                  placeholder="Ej. 900 x 450 x 18 mm"
                />
              </label>

              <label className="block">
                <span className="label">Operario responsable</span>
                <select
                  value={form.operarioResponsableId}
                  onChange={(event) => setForm({ ...form, operarioResponsableId: event.target.value })}
                  className="select mt-1.5"
                >
                  <option value="">Sin asignar</option>
                  {operarios.map((op) => (
                    <option key={op.id} value={op.id}>
                      {op.nombre}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block sm:col-span-2">
                <span className="label">Especificaciones</span>
                <textarea
                  value={form.especificaciones}
                  onChange={(event) => setForm({ ...form, especificaciones: event.target.value })}
                  className="input mt-1.5 min-h-20"
                />
              </label>

              <label className="block">
                <span className="label">Fecha límite de entrega</span>
                <input
                  type="date"
                  value={form.fechaEntrega}
                  onChange={(event) => setForm({ ...form, fechaEntrega: event.target.value })}
                  className="input mt-1.5"
                />
              </label>

              <label className="block">
                <span className="label">Estado</span>
                <select
                  value={form.estadoEspecial}
                  onChange={(event) => setForm({ ...form, estadoEspecial: event.target.value })}
                  className="select mt-1.5"
                >
                  <option value="pendiente">Pendiente</option>
                  <option value="en proceso">En proceso</option>
                  <option value="completado">Completado</option>
                </select>
              </label>

              <label className="block">
                <span className="label">Fecha real</span>
                <input
                  type="date"
                  value={form.fechaReal}
                  onChange={(event) => setForm({ ...form, fechaReal: event.target.value })}
                  className="input mt-1.5"
                />
              </label>

              <label className="block">
                <span className="label">Fecha de registro</span>
                <input
                  type="date"
                  value={form.fechaRegistro}
                  onChange={(event) => setForm({ ...form, fechaRegistro: event.target.value })}
                  className="input mt-1.5"
                />
              </label>
            </div>

            <div className="mt-5">
              <p className="label mb-2">Etapas y máquinas (independientes)</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {ETAPAS_ESPECIALES.map((etapa) => {
                  const registro = form.etapas[etapa.clave] ?? { hecho: false, fecha: null };
                  return (
                    <div
                      key={etapa.clave}
                      className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.02] px-2.5 py-2"
                    >
                      <input
                        type="checkbox"
                        checked={registro.hecho}
                        onChange={(event) =>
                          setForm({
                            ...form,
                            etapas: {
                              ...form.etapas,
                              [etapa.clave]: {
                                hecho: event.target.checked,
                                fecha: event.target.checked
                                  ? (registro.fecha ?? hoyIso())
                                  : null,
                              },
                            },
                          })
                        }
                        className="h-4 w-4 accent-cyan-400"
                      />
                      <span className="flex-1 text-xs text-slate-200">{etapa.nombre}</span>
                      <input
                        type="date"
                        value={registro.fecha ?? ''}
                        onChange={(event) =>
                          setForm({
                            ...form,
                            etapas: {
                              ...form.etapas,
                              [etapa.clave]: {
                                hecho: event.target.value ? true : registro.hecho,
                                fecha: event.target.value || null,
                              },
                            },
                          })
                        }
                        className="w-32 rounded border border-white/10 bg-slate-900 px-1.5 py-1 text-[11px] text-slate-200"
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setForm(null)}
                className="btn btn-ghost min-h-9 px-3 text-xs"
                disabled={guardando}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={guardar}
                className="btn btn-primary min-h-9 px-3 text-xs"
                disabled={guardando}
              >
                {guardando ? 'Guardando…' : form.id ? 'Guardar cambios' : 'Crear pieza especial'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
