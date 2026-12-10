'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

interface EditarMetaModalProps {
  periodo: string;
  metaPlacaresInicial: number;
  metaCocinasInicial: number;
  metaTotalesInicial: number;
}

export function EditarMetaModal({
  periodo,
  metaPlacaresInicial,
  metaCocinasInicial,
  metaTotalesInicial,
}: EditarMetaModalProps) {
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [placares, setPlacares] = useState(String(metaPlacaresInicial || 800));
  const [cocinas, setCocinas] = useState(String(metaCocinasInicial || 400));
  const [totalesManual, setTotalesManual] = useState<string>('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setPlacares(String(metaPlacaresInicial || 0));
    setCocinas(String(metaCocinasInicial || 0));
    const suma = (metaPlacaresInicial || 0) + (metaCocinasInicial || 0);
    setTotalesManual(
      metaTotalesInicial && metaTotalesInicial !== suma ? String(metaTotalesInicial) : '',
    );
  }, [metaPlacaresInicial, metaCocinasInicial, metaTotalesInicial, abierto]);

  useEffect(() => {
    if (!abierto) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && !guardando) {
        setAbierto(false);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [abierto, guardando]);

  const sumaCalculada =
    Math.max(0, Number(placares) || 0) + Math.max(0, Number(cocinas) || 0);
  const totalFinal =
    totalesManual.trim() !== '' ? Math.max(0, Number(totalesManual) || 0) : sumaCalculada;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setGuardando(true);
    setError(null);

    try {
      const res = await fetch('/api/metricas/objetivo-corte', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          periodo,
          meta_metros_placares: Math.max(0, Number(placares) || 0),
          meta_metros_cocinas: Math.max(0, Number(cocinas) || 0),
          meta_metros_totales: totalFinal,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo guardar la meta del mes.');
      }
      setAbierto(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al guardar la meta.');
    } finally {
      setGuardando(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setError(null);
          setAbierto(true);
        }}
        className="btn btn-ghost min-h-[36px] px-3 py-1.5 text-xs"
      >
        Editar meta
      </button>

      {abierto ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-meta-corte-titulo"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-950 p-6 text-slate-100 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
              <div>
                <h2 id="modal-meta-corte-titulo" className="text-base font-semibold text-white">
                  Editar meta de corte · {periodo}
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  Definí los metros lineales objetivo por línea para el período seleccionado.
                </p>
              </div>
              <button
                type="button"
                onClick={() => !guardando && setAbierto(false)}
                className="btn btn-ghost px-2.5 py-1 text-xs"
              >
                Cerrar
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              {error ? (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-500/40 bg-rose-950/50 px-3 py-2 text-xs text-rose-200"
                >
                  {error}
                </div>
              ) : null}

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="label">Meta Placares (m)</span>
                  <input
                    type="number"
                    step="1"
                    min="0"
                    value={placares}
                    onChange={(e) => setPlacares(e.target.value)}
                    className="input mt-1.5 font-mono"
                    required
                  />
                </label>

                <label className="block">
                  <span className="label">Meta Cocinas (m)</span>
                  <input
                    type="number"
                    step="1"
                    min="0"
                    value={cocinas}
                    onChange={(e) => setCocinas(e.target.value)}
                    className="input mt-1.5 font-mono"
                    required
                  />
                </label>

                <label className="block sm:col-span-2">
                  <span className="label">
                    Meta total del mes (m) ·{' '}
                    <span className="font-normal text-slate-400">
                      automático: {sumaCalculada} m
                    </span>
                  </span>
                  <input
                    type="number"
                    step="1"
                    min="0"
                    value={totalesManual}
                    placeholder={String(sumaCalculada)}
                    onChange={(e) => setTotalesManual(e.target.value)}
                    className="input mt-1.5 font-mono"
                  />
                </label>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-900/60 px-3.5 py-2.5 text-xs text-slate-300">
                Total que se aplicará al período <span className="font-mono text-white">{periodo}</span>:{' '}
                <strong className="font-mono text-cyan-300">{totalFinal} m</strong>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-800 pt-4">
                <button
                  type="button"
                  disabled={guardando}
                  onClick={() => setAbierto(false)}
                  className="btn btn-ghost"
                >
                  Cancelar
                </button>
                <button type="submit" disabled={guardando} className="btn btn-primary">
                  {guardando ? 'Guardando...' : 'Guardar meta'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </>
  );
}