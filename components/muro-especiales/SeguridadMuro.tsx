'use client';

import { useState } from 'react';

import { AlertIcon, CheckIcon } from '@/components/icons';
import { Panel } from '@/components/Panel';
import { fetchJson } from '@/lib/seguimiento/cliente';
import { formatDate, formatInteger } from '@/lib/format';
import type { SeguridadMuro as SeguridadMuroTipo } from '@/types/optiflow';

interface FormSeguridad {
  diasSinAccidentes: string;
  fechaInicioRacha: string;
  ultimoIncidenteFecha: string;
  maquinasRiesgo: string;
  notasSeguridad: string;
}

function formDesdeSeguridad(seguridad: SeguridadMuroTipo | null): FormSeguridad {
  return {
    diasSinAccidentes: String(seguridad?.dias_sin_accidentes ?? 0),
    fechaInicioRacha: seguridad?.fecha_inicio_racha ?? '',
    ultimoIncidenteFecha: seguridad?.ultimo_incidente_fecha ?? '',
    maquinasRiesgo: seguridad?.maquinas_riesgo ?? '',
    notasSeguridad: seguridad?.notas_seguridad ?? '',
  };
}

export function SeguridadMuro({
  seguridad,
  puedeGestionar,
  onRefresh,
}: {
  seguridad: SeguridadMuroTipo | null;
  puedeGestionar: boolean;
  onRefresh: () => Promise<void> | void;
}) {
  const [form, setForm] = useState<FormSeguridad | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function guardar() {
    if (!form) return;
    setGuardando(true);
    setError(null);
    try {
      await fetchJson('/api/muro-especiales/seguridad', {
        method: 'PATCH',
        body: JSON.stringify({
          dias_sin_accidentes: Number(form.diasSinAccidentes) || 0,
          fecha_inicio_racha: form.fechaInicioRacha || null,
          ultimo_incidente_fecha: form.ultimoIncidenteFecha || null,
          maquinas_riesgo: form.maquinasRiesgo.trim() || null,
          notas_seguridad: form.notasSeguridad.trim() || null,
        }),
      });
      await onRefresh();
      setForm(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la Cruz de Seguridad.');
    } finally {
      setGuardando(false);
    }
  }

  const dias = seguridad?.dias_sin_accidentes ?? 0;
  const maquinas = (seguridad?.maquinas_riesgo ?? '')
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean);

  return (
    <Panel
      title="Cruz de Seguridad"
      description="Racha del sector Especiales, último incidente y máquinas de riesgo."
      actions={
        puedeGestionar && !form ? (
          <button
            type="button"
            onClick={() => {
              setError(null);
              setForm(formDesdeSeguridad(seguridad));
            }}
            className="btn btn-ghost min-h-9 px-3 text-xs"
          >
            Actualizar
          </button>
        ) : undefined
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

      {form ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="label">Días sin accidentes</span>
            <input
              type="number"
              min={0}
              value={form.diasSinAccidentes}
              onChange={(event) => setForm({ ...form, diasSinAccidentes: event.target.value })}
              className="input mt-1.5"
            />
          </label>
          <label className="block">
            <span className="label">Inicio de la racha</span>
            <input
              type="date"
              value={form.fechaInicioRacha}
              onChange={(event) => setForm({ ...form, fechaInicioRacha: event.target.value })}
              className="input mt-1.5"
            />
          </label>
          <label className="block">
            <span className="label">Último incidente</span>
            <input
              type="date"
              value={form.ultimoIncidenteFecha}
              onChange={(event) =>
                setForm({ ...form, ultimoIncidenteFecha: event.target.value })
              }
              className="input mt-1.5"
            />
          </label>
          <label className="block">
            <span className="label">Máquinas de riesgo (separadas por coma)</span>
            <input
              value={form.maquinasRiesgo}
              onChange={(event) => setForm({ ...form, maquinasRiesgo: event.target.value })}
              className="input mt-1.5"
            />
          </label>
          <label className="block sm:col-span-2">
            <span className="label">Notas de seguridad</span>
            <textarea
              value={form.notasSeguridad}
              onChange={(event) => setForm({ ...form, notasSeguridad: event.target.value })}
              className="input mt-1.5 min-h-20"
            />
          </label>
          <div className="flex justify-end gap-2 sm:col-span-2">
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
              {guardando ? 'Guardando…' : 'Guardar'}
            </button>
          </div>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[220px_1fr]">
          {/* Cruz visual */}
          <div className="relative overflow-hidden rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-5 text-center">
            <div
              className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-[0.08]"
              aria-hidden="true"
            >
              <span className="h-2 w-full bg-emerald-300" />
              <span className="absolute h-full w-2 bg-emerald-300" />
            </div>
            <div className="relative">
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-emerald-300">
                Días sin accidentes
              </p>
              <p className="mt-2 text-5xl font-bold tabular-nums text-emerald-200">
                {formatInteger(dias)}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                {seguridad?.fecha_inicio_racha
                  ? `Racha desde ${formatDate(seguridad.fecha_inicio_racha)}`
                  : 'Sin racha registrada'}
              </p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4">
              <p className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide text-slate-400">
                <AlertIcon className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                Último incidente
              </p>
              <p className="mt-1 text-sm font-medium text-slate-100">
                {seguridad?.ultimo_incidente_fecha
                  ? formatDate(seguridad.ultimo_incidente_fecha)
                  : 'Sin incidentes registrados'}
              </p>
            </div>

            <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4">
              <p className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide text-slate-400">
                <CheckIcon className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                Sector
              </p>
              <p className="mt-1 text-sm font-medium text-slate-100">
                {seguridad?.sector_nombre ?? 'Especiales'}
              </p>
              {seguridad?.actualizado_por ? (
                <p className="text-[10px] text-slate-500">
                  Actualizado por {seguridad.actualizado_por}
                </p>
              ) : null}
            </div>

            <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4 sm:col-span-2">
              <p className="text-[11px] uppercase tracking-wide text-slate-400">
                Máquinas de riesgo
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {maquinas.length === 0 ? (
                  <span className="text-xs text-slate-500">Sin máquinas cargadas.</span>
                ) : (
                  maquinas.map((maquina) => (
                    <span
                      key={maquina}
                      className="rounded-md border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide text-amber-200"
                    >
                      {maquina}
                    </span>
                  ))
                )}
              </div>
              {seguridad?.notas_seguridad ? (
                <p className="mt-3 text-xs leading-5 text-slate-400">{seguridad.notas_seguridad}</p>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </Panel>
  );
}
