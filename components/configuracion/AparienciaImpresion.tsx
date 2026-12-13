'use client';

import { useEffect, useState } from 'react';

import { AlertIcon, CheckIcon } from '@/components/icons';
import { browserApi, isApiError } from '@/lib/api';
import { borrarProgreso } from '@/lib/tutorial/progreso';
import type { ConfiguracionPlanta, DensidadTactil } from '@/types/optiflow';

const DENSIDADES: { valor: DensidadTactil; etiqueta: string; ayuda: string }[] = [
  {
    valor: 'compacta',
    etiqueta: 'Compacta',
    ayuda: 'Objetivos de 44 px. Útil en tablets con pantalla chica.',
  },
  {
    valor: 'comoda',
    etiqueta: 'Cómoda',
    ayuda: 'Objetivos de 56 px. Recomendada para operación con guantes.',
  },
  {
    valor: 'amplia',
    etiqueta: 'Amplia',
    ayuda: 'Objetivos de 64 px. Máxima separación para terminales fijas.',
  },
];

interface Props {
  inicial: ConfiguracionPlanta;
  puedeEditar: boolean;
  usuarioActualId: number;
}

export function AparienciaImpresion({ inicial, puedeEditar, usuarioActualId }: Props) {
  const [densidad, setDensidad] = useState<DensidadTactil>(inicial.densidad_tactil);
  const [autoRefresco, setAutoRefresco] = useState(inicial.auto_refresco_segundos);
  const [etiquetaAncho, setEtiquetaAncho] = useState(inicial.etiqueta_ancho_mm);
  const [etiquetaAlto, setEtiquetaAlto] = useState(inicial.etiqueta_alto_mm);
  const [copias, setCopias] = useState(inicial.copias_hoja_ruta);
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tutorial, setTutorial] = useState<string | null>(null);

  useEffect(() => {
    setDensidad(inicial.densidad_tactil);
    setAutoRefresco(inicial.auto_refresco_segundos);
    setEtiquetaAncho(inicial.etiqueta_ancho_mm);
    setEtiquetaAlto(inicial.etiqueta_alto_mm);
    setCopias(inicial.copias_hoja_ruta);
  }, [
    inicial.densidad_tactil,
    inicial.auto_refresco_segundos,
    inicial.etiqueta_ancho_mm,
    inicial.etiqueta_alto_mm,
    inicial.copias_hoja_ruta,
  ]);

  const hayCambios =
    densidad !== inicial.densidad_tactil ||
    autoRefresco !== inicial.auto_refresco_segundos ||
    etiquetaAncho !== inicial.etiqueta_ancho_mm ||
    etiquetaAlto !== inicial.etiqueta_alto_mm ||
    copias !== inicial.copias_hoja_ruta;

  async function guardar() {
    if (!puedeEditar || guardando || !hayCambios) return;
    setGuardando(true);
    setMensaje(null);
    setError(null);

    try {
      const data = await browserApi<{ configuracion: ConfiguracionPlanta }>('/api/configuracion', {
        method: 'PATCH',
        body: JSON.stringify({
          densidad_tactil: densidad,
          auto_refresco_segundos: autoRefresco,
          etiqueta_ancho_mm: etiquetaAncho,
          etiqueta_alto_mm: etiquetaAlto,
          copias_hoja_ruta: copias,
        }),
      });

      setDensidad(data.configuracion.densidad_tactil);
      setAutoRefresco(data.configuracion.auto_refresco_segundos);
      setEtiquetaAncho(data.configuracion.etiqueta_ancho_mm);
      setEtiquetaAlto(data.configuracion.etiqueta_alto_mm);
      setCopias(data.configuracion.copias_hoja_ruta);
      setMensaje('Apariencia e impresión guardadas.');
    } catch (err) {
      setError(
        isApiError(err)
          ? err.message
          : 'No se pudieron guardar las preferencias de apariencia.',
      );
    } finally {
      setGuardando(false);
    }
  }

  function reiniciarTutorial(variante: 'oficina' | 'terminal') {
    borrarProgreso(variante, usuarioActualId);
    setTutorial(
      variante === 'oficina'
        ? 'Guía de oficina reiniciada. Se mostrará desde el paso 1 al recargar.'
        : 'Guía de terminal reiniciada. Se mostrará desde el paso 1 al recargar.',
    );
  }

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <section className="panel">
        <div className="panel-header">
          <div>
            <h2 className="text-sm font-semibold text-white">Apariencia de la terminal</h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Densidad de los controles táctiles y frecuencia con la que la terminal refresca los
              datos de planta.
            </p>
          </div>
          <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-slate-500">
            Apariencia
          </span>
        </div>

        <div className="panel-body space-y-5">
          <div>
            <span className="label">Densidad táctil</span>
            <div className="mt-2 grid gap-2 sm:grid-cols-3">
              {DENSIDADES.map((opcion) => {
                const activo = densidad === opcion.valor;
                return (
                  <button
                    key={opcion.valor}
                    type="button"
                    onClick={() => setDensidad(opcion.valor)}
                    disabled={!puedeEditar}
                    aria-pressed={activo}
                    className={`focus-ring rounded-xl border px-3 py-3 text-left transition ${
                      activo
                        ? 'border-cian/50 bg-cian/10 text-white'
                        : 'border-white/10 bg-white/[0.02] text-slate-300 hover:bg-white/5'
                    }`}
                  >
                    <span className="block text-sm font-medium">{opcion.etiqueta}</span>
                    <span className="mt-1 block text-xs text-slate-400">{opcion.ayuda}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="label">Auto-refresco de la terminal (segundos)</span>
              <input
                type="number"
                min={5}
                max={600}
                step={5}
                value={autoRefresco}
                onChange={(event) =>
                  setAutoRefresco(Math.max(5, Math.trunc(Number(event.target.value) || 5)))
                }
                disabled={!puedeEditar}
                className="input mt-1.5 font-mono"
              />
              <span className="mt-1.5 block text-xs text-slate-500">
                Entre 5 y 600 segundos. Actualiza OTs, etapas y estado de planta.
              </span>
            </label>

            <div className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-3">
              <p className="text-sm font-medium text-white">Vista previa</p>
              <p className="mt-1 text-xs text-slate-400">
                {DENSIDADES.find((d) => d.valor === densidad)?.etiqueta} · refresco cada{' '}
                {autoRefresco} s
              </p>
              <button type="button" className="btn btn-ghost mt-3 w-full" disabled>
                Botón de referencia
              </button>
            </div>
          </div>
        </div>
      </section>

      <div className="space-y-4">
        <section className="panel">
          <div className="panel-header">
            <div>
              <h2 className="text-sm font-semibold text-white">Impresión y etiquetas</h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Perfil que acompaña la hoja de ruta y las etiquetas de bulto.
              </p>
            </div>
          </div>

          <div className="panel-body space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="label">Ancho etiqueta (mm)</span>
                <input
                  type="number"
                  min={30}
                  max={300}
                  step={1}
                  value={etiquetaAncho}
                  onChange={(event) =>
                    setEtiquetaAncho(Math.max(30, Math.trunc(Number(event.target.value) || 30)))
                  }
                  disabled={!puedeEditar}
                  className="input mt-1.5 font-mono"
                />
              </label>

              <label className="block">
                <span className="label">Alto etiqueta (mm)</span>
                <input
                  type="number"
                  min={20}
                  max={300}
                  step={1}
                  value={etiquetaAlto}
                  onChange={(event) =>
                    setEtiquetaAlto(Math.max(20, Math.trunc(Number(event.target.value) || 20)))
                  }
                  disabled={!puedeEditar}
                  className="input mt-1.5 font-mono"
                />
              </label>
            </div>

            <label className="block">
              <span className="label">Copias de hoja de ruta</span>
              <input
                type="number"
                min={1}
                max={5}
                step={1}
                value={copias}
                onChange={(event) =>
                  setCopias(Math.max(1, Math.trunc(Number(event.target.value) || 1)))
                }
                disabled={!puedeEditar}
                className="input mt-1.5 font-mono"
              />
            </label>

            <p className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-xs text-slate-400">
              El perfil se muestra en la barra de impresión de la hoja de ruta: etiqueta{' '}
              {etiquetaAncho}×{etiquetaAlto} mm y {copias} copia/s.
            </p>

            <div className="flex flex-wrap gap-2 border-t border-white/10 pt-4">
              <button
                type="button"
                onClick={guardar}
                disabled={!puedeEditar || !hayCambios || guardando}
                className="btn btn-primary flex-1"
              >
                {guardando ? 'Guardando…' : 'Guardar apariencia'}
              </button>
            </div>

            {mensaje ? (
              <p className="flex items-center gap-2 rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-3 py-2 text-xs text-emerald-200">
                <CheckIcon className="h-4 w-4" />
                {mensaje}
              </p>
            ) : null}
            {error ? (
              <p className="flex items-start gap-2 rounded-lg border border-cocinas/40 bg-cocinas/15 px-3 py-2 text-xs text-red-200">
                <AlertIcon className="mt-0.5 h-4 w-4 shrink-0" />
                {error}
              </p>
            ) : null}
            {!puedeEditar ? (
              <p className="text-xs text-slate-500">
                Tu rol puede consultar la apariencia, pero no modificarla.
              </p>
            ) : null}
          </div>
        </section>

        <section className="panel">
          <div className="panel-header">
            <h2 className="text-sm font-semibold text-white">Tutorial guiado</h2>
          </div>
          <div className="panel-body space-y-3">
            <p className="text-xs leading-5 text-slate-400">
              Reiniciá la guía para este usuario. El progreso se guarda en el navegador y se borra
              en el próximo acceso.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => reiniciarTutorial('oficina')}
                className="btn btn-ghost min-h-9 px-3 text-xs"
              >
                Reiniciar guía de oficina
              </button>
              <button
                type="button"
                onClick={() => reiniciarTutorial('terminal')}
                className="btn btn-ghost min-h-9 px-3 text-xs"
              >
                Reiniciar guía de terminal
              </button>
            </div>
            {tutorial ? (
              <p className="rounded-lg border border-cian/30 bg-cian/10 px-3 py-2 text-xs text-cian">
                {tutorial}
              </p>
            ) : null}
          </div>
        </section>
      </div>
    </div>
  );
}
