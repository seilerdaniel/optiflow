'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { ArrowUpRightIcon, CheckIcon, CloseIcon, TerminalIcon } from '@/components/icons';
import { pasosParaRol, type VarianteTutorial } from '@/lib/tutorial/pasos';
import { borrarProgreso, guardarProgreso, leerProgreso } from '@/lib/tutorial/progreso';
import type { RolUsuario } from '@/types/optiflow';

interface TutorialGuiadoProps {
  rol: RolUsuario;
  usuarioId: number;
  variante: VarianteTutorial;
}

interface Banderas {
  completado?: boolean;
  omitido?: boolean;
}

export function TutorialGuiado({ rol, usuarioId, variante }: TutorialGuiadoProps) {
  const router = useRouter();
  const tarjetaRef = useRef<HTMLDivElement>(null);

  const [montado, setMontado] = useState(false);
  const [abierto, setAbierto] = useState(false);
  const [paso, setPaso] = useState(0);
  const [completado, setCompletado] = useState(false);
  const [omitido, setOmitido] = useState(false);

  const pasos = useMemo(() => pasosParaRol(rol, variante), [rol, variante]);
  const total = pasos.length;
  const indiceSeguro = Math.min(Math.max(paso, 0), Math.max(total - 1, 0));
  const actual = pasos[indiceSeguro];
  const esUltimo = indiceSeguro === total - 1;
  const progresoPorcentaje = total > 0 ? Math.round(((indiceSeguro + 1) / total) * 100) : 0;

  const persistir = useCallback(
    (nextPaso: number, flags: Banderas = {}) => {
      const estado = guardarProgreso(variante, usuarioId, {
        paso: nextPaso,
        completado: flags.completado ?? false,
        omitido: flags.omitido ?? false,
      });
      setPaso(estado.paso);
      setCompletado(estado.completado);
      setOmitido(estado.omitido);
    },
    [usuarioId, variante],
  );

  useEffect(() => {
    const guardado = leerProgreso(variante, usuarioId);
    setMontado(true);

    if (!guardado) {
      setAbierto(true);
      return;
    }

    setCompletado(guardado.completado);
    setOmitido(guardado.omitido);
    setPaso(Math.min(Math.max(guardado.paso, 0), Math.max(total - 1, 0)));
  }, [total, usuarioId, variante]);

  const cerrar = useCallback(() => {
    guardarProgreso(variante, usuarioId, { paso, completado, omitido });
    setAbierto(false);
  }, [completado, omitido, paso, usuarioId, variante]);

  useEffect(() => {
    if (!abierto) return undefined;

    function alPresionarTecla(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        cerrar();
      }
    }

    window.addEventListener('keydown', alPresionarTecla);
    return () => window.removeEventListener('keydown', alPresionarTecla);
  }, [abierto, cerrar]);

  useEffect(() => {
    if (abierto) tarjetaRef.current?.focus();
  }, [abierto]);

  function abrirGuia() {
    if (completado || omitido) {
      persistir(0);
    }
    setAbierto(true);
  }

  function irAPaso(indice: number) {
    const destino = Math.min(Math.max(indice, 0), Math.max(total - 1, 0));
    persistir(destino);
  }

  function reiniciar() {
    borrarProgreso(variante, usuarioId);
    setPaso(0);
    setCompletado(false);
    setOmitido(false);
    setAbierto(true);
  }

  function finalizar() {
    persistir(Math.max(total - 1, 0), { completado: true, omitido: false });
    setAbierto(false);
  }

  function omitir() {
    persistir(indiceSeguro, { completado: false, omitido: true });
    setAbierto(false);
  }

  function irALaPantalla() {
    if (!actual?.destino) return;
    persistir(indiceSeguro);
    router.push(actual.destino.href);
  }

  function siguiente() {
    if (esUltimo) {
      finalizar();
      return;
    }
    irAPaso(indiceSeguro + 1);
  }

  const etiquetaLanzador = completado
    ? 'Guía completada · reiniciar'
    : omitido
      ? 'Retomar guía'
      : 'Abrir guía';

  return (
    <>
      {montado && abierto && actual ? (
        <div
          ref={tarjetaRef}
          role="dialog"
          aria-modal="false"
          aria-labelledby="tutorial-titulo"
          aria-describedby="tutorial-descripcion"
          tabIndex={-1}
          className="fixed inset-x-3 bottom-24 z-[80] max-h-[75vh] overflow-y-auto rounded-2xl border border-cian/40 bg-slate-950/95 p-4 text-slate-200 shadow-[0_28px_80px_-20px_rgba(0,0,0,0.9)] backdrop-blur scrollbar-thin focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cian sm:inset-x-auto sm:bottom-24 sm:right-6 sm:w-[26rem] sm:p-5"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-cian">
                <TerminalIcon className="h-3.5 w-3.5" aria-hidden="true" />
                {variante === 'terminal' ? 'Terminal de planta' : 'Gestión de planta'}
              </p>
              <p
                className="mt-1 font-mono text-[10px] uppercase tracking-[0.14em] text-slate-500"
                aria-live="polite"
              >
                Paso {indiceSeguro + 1} de {total}
              </p>
            </div>
            <button
              type="button"
              onClick={cerrar}
              className="focus-ring -m-1 rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
              aria-label="Cerrar la guía (Esc)"
              title="Cerrar (Esc)"
            >
              <CloseIcon className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div
            className="mt-3 h-1 w-full overflow-hidden rounded-full bg-white/10"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progresoPorcentaje}
            aria-label={`Avance del tutorial: ${progresoPorcentaje}%`}
          >
            <div className="h-full rounded-full bg-cian transition-all" style={{ width: `${progresoPorcentaje}%` }} />
          </div>

          <h2 id="tutorial-titulo" className="mt-3 text-base font-semibold text-white">
            {actual.titulo}
          </h2>
          <p id="tutorial-descripcion" className="mt-1.5 text-sm leading-6 text-slate-300">
            {actual.descripcion}
          </p>

          {actual.puntos?.length ? (
            <ul className="mt-3 space-y-2">
              {actual.puntos.map((punto) => (
                <li key={punto} className="flex gap-2 text-[13px] leading-5 text-slate-300">
                  <CheckIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300" aria-hidden="true" />
                  <span>{punto}</span>
                </li>
              ))}
            </ul>
          ) : null}

          {actual.destino ? (
            <div className="mt-4 rounded-xl border border-white/10 bg-white/[0.03] p-3">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate-500">
                Pantalla de este paso
              </p>
              <p className="mt-1 truncate font-mono text-xs text-slate-300">{actual.destino.href}</p>
              <button
                type="button"
                onClick={irALaPantalla}
                className="focus-ring mt-2 inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-cian/40 px-3 text-sm font-medium text-cian transition hover:bg-cian/10"
              >
                <ArrowUpRightIcon className="h-4 w-4" aria-hidden="true" />
                Ir a la pantalla
              </button>
            </div>
          ) : null}

          <div className="mt-4 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => irAPaso(indiceSeguro - 1)}
              disabled={indiceSeguro === 0}
              className="focus-ring min-h-11 rounded-lg border border-white/15 px-3 text-sm font-medium text-slate-200 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Anterior
            </button>
            <button
              type="button"
              onClick={siguiente}
              className="focus-ring min-h-11 flex-1 rounded-lg bg-cian px-4 text-sm font-semibold text-slate-950 transition hover:bg-cyan-300 sm:flex-none"
            >
              {esUltimo ? 'Finalizar' : 'Siguiente'}
            </button>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3 text-[11px]">
            <button
              type="button"
              onClick={omitir}
              className="focus-ring rounded px-1 py-1 text-slate-400 underline-offset-4 transition hover:text-slate-200 hover:underline"
            >
              Omitir tutorial
            </button>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={reiniciar}
                className="focus-ring rounded px-1 py-1 text-slate-400 underline-offset-4 transition hover:text-slate-200 hover:underline"
              >
                Reiniciar guía
              </button>
              <span className="font-mono text-slate-600">Esc cierra y guarda</span>
            </div>
          </div>
        </div>
      ) : null}

      <div className="fixed bottom-4 right-4 z-[80] sm:bottom-6 sm:right-6">
        <button
          type="button"
          onClick={abrirGuia}
          aria-expanded={montado && abierto}
          aria-label={etiquetaLanzador}
          title={etiquetaLanzador}
          className={`focus-ring flex min-h-12 items-center gap-2 rounded-full border px-4 py-3 text-sm font-semibold shadow-[0_16px_40px_-12px_rgba(0,0,0,0.9)] transition ${
            completado
              ? 'border-emerald-400/40 bg-slate-950/95 text-emerald-200 hover:bg-emerald-400/10'
              : omitido
                ? 'border-amber-400/40 bg-slate-950/95 text-amber-200 hover:bg-amber-400/10'
                : 'border-cian/50 bg-cian text-slate-950 hover:bg-cyan-300'
          }`}
        >
          {completado ? (
            <CheckIcon className="h-4 w-4" aria-hidden="true" />
          ) : (
            <TerminalIcon className="h-4 w-4" aria-hidden="true" />
          )}
          <span>{completado ? 'Guía ✓' : omitido ? 'Retomar guía' : 'Guía'}</span>
        </button>
      </div>
    </>
  );
}
