'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';

import { Badge } from '@/components/Badge';
import { AlertIcon, CheckIcon, SettingsIcon } from '@/components/icons';
import { browserApi, isApiError } from '@/lib/api';
import type {
  CatalogoOperativo,
  CatalogosResponse,
  ConfiguracionPlanta,
  TipoCatalogoOperativo,
} from '@/types/optiflow';

interface CatalogosPanelProps {
  tpmInicial: number;
}

type Feedback = { tone: 'success' | 'error' | 'warning'; texto: string } | null;

interface EdicionCatalogo {
  nombre: string;
  activo: boolean;
  aplica_reproceso: boolean;
}

interface NuevoCatalogo {
  nombre: string;
  aplica_reproceso: boolean;
}

const SECCIONES: {
  tipo: TipoCatalogoOperativo;
  titulo: string;
  descripcion: string;
  permiteReproceso: boolean;
  placeholder: string;
}[] = [
  {
    tipo: 'motivo_pausa',
    titulo: 'Motivos de pausa',
    descripcion:
      'Opciones que ve la terminal al pausar una etapa. Marcá cuáles cuentan como reproceso para FTT.',
    permiteReproceso: true,
    placeholder: 'Ej.: Falta de vidrio',
  },
  {
    tipo: 'tipo_falla_qms',
    titulo: 'Tipos de falla de QMS',
    descripcion: 'Clasificaciones disponibles para registrar no conformidades de calidad.',
    permiteReproceso: false,
    placeholder: 'Ej.: Rayado superficial',
  },
];

export function CatalogosPanel({ tpmInicial }: CatalogosPanelProps) {
  const [catalogos, setCatalogos] = useState<CatalogoOperativo[]>([]);
  const [persistido, setPersistido] = useState(true);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback>(null);

  const [tpmUmbral, setTpmUmbral] = useState(tpmInicial);
  const [guardandoTpm, setGuardandoTpm] = useState(false);

  const [nuevo, setNuevo] = useState<Record<TipoCatalogoOperativo, NuevoCatalogo>>({
    motivo_pausa: { nombre: '', aplica_reproceso: false },
    tipo_falla_qms: { nombre: '', aplica_reproceso: true },
  });
  const [creandoTipo, setCreandoTipo] = useState<TipoCatalogoOperativo | null>(null);

  const [editandoId, setEditandoId] = useState<number | null>(null);
  const [edicion, setEdicion] = useState<EdicionCatalogo | null>(null);
  const [guardandoId, setGuardandoId] = useState<number | null>(null);
  const [alternandoId, setAlternandoId] = useState<number | null>(null);
  const [eliminandoId, setEliminandoId] = useState<number | null>(null);
  const [confirmacion, setConfirmacion] = useState<CatalogoOperativo | null>(null);

  const cargar = useCallback(async (silencioso = false) => {
    if (!silencioso) setCargando(true);
    setErrorCarga(null);

    try {
      const [catalogosResult, configuracionResult] = await Promise.allSettled([
        browserApi<CatalogosResponse>('/api/catalogos?todos=1'),
        browserApi<{ configuracion: ConfiguracionPlanta }>('/api/configuracion'),
      ]);

      if (catalogosResult.status === 'fulfilled') {
        setCatalogos(catalogosResult.value.catalogos);
        setPersistido(catalogosResult.value.persistido);
      } else {
        setErrorCarga(
          isApiError(catalogosResult.reason)
            ? catalogosResult.reason.message
            : 'No se pudieron leer los catálogos operativos.',
        );
      }

      if (configuracionResult.status === 'fulfilled') {
        setTpmUmbral(configuracionResult.value.configuracion.tpm_umbral_advertencia_pct);
      }
    } finally {
      if (!silencioso) setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  useEffect(() => {
    if (!confirmacion) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setConfirmacion(null);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmacion]);

  async function guardarTpm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (guardandoTpm) return;
    setGuardandoTpm(true);
    setFeedback(null);

    try {
      const data = await browserApi<{ configuracion: ConfiguracionPlanta }>('/api/configuracion', {
        method: 'PATCH',
        body: JSON.stringify({ tpm_umbral_advertencia_pct: tpmUmbral }),
      });
      setTpmUmbral(data.configuracion.tpm_umbral_advertencia_pct);
      setFeedback({
        tone: 'success',
        texto: `Umbral preventivo de TPM guardado en ${data.configuracion.tpm_umbral_advertencia_pct}%.`,
      });
    } catch (error) {
      setFeedback({
        tone: 'error',
        texto: isApiError(error) ? error.message : 'No se pudo guardar el umbral de TPM.',
      });
    } finally {
      setGuardandoTpm(false);
    }
  }

  async function crearItem(event: FormEvent<HTMLFormElement>, tipo: TipoCatalogoOperativo) {
    event.preventDefault();
    if (creandoTipo !== null || !persistido) return;

    const datos = nuevo[tipo];
    if (!datos.nombre.trim()) return;

    setCreandoTipo(tipo);
    setFeedback(null);

    const orden = catalogos
      .filter((item) => item.tipo === tipo)
      .reduce((max, item) => Math.max(max, item.orden), -1) + 1;

    try {
      await browserApi<{ catalogo: CatalogoOperativo }>('/api/catalogos', {
        method: 'POST',
        body: JSON.stringify({
          tipo,
          nombre: datos.nombre,
          activo: true,
          aplica_reproceso: tipo === 'motivo_pausa' ? datos.aplica_reproceso : true,
          orden,
        }),
      });
      setNuevo((prev) => ({
        ...prev,
        [tipo]: { nombre: '', aplica_reproceso: tipo === 'tipo_falla_qms' },
      }));
      setFeedback({ tone: 'success', texto: 'Ítem agregado al catálogo.' });
      await cargar(true);
    } catch (error) {
      setFeedback({
        tone: 'error',
        texto: isApiError(error) ? error.message : 'No se pudo agregar el ítem.',
      });
    } finally {
      setCreandoTipo(null);
    }
  }

  function comenzarEdicion(item: CatalogoOperativo) {
    setEditandoId(item.id);
    setEdicion({
      nombre: item.nombre,
      activo: item.activo,
      aplica_reproceso: item.aplica_reproceso,
    });
    setFeedback(null);
  }

  async function guardarEdicion(event: FormEvent<HTMLFormElement>, item: CatalogoOperativo) {
    event.preventDefault();
    if (!edicion || guardandoId !== null) return;
    setGuardandoId(item.id);
    setFeedback(null);

    try {
      await browserApi<{ catalogo: CatalogoOperativo }>(`/api/catalogos/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify(edicion),
      });
      setEditandoId(null);
      setEdicion(null);
      setFeedback({ tone: 'success', texto: 'Ítem actualizado.' });
      await cargar(true);
    } catch (error) {
      setFeedback({
        tone: 'error',
        texto: isApiError(error) ? error.message : 'No se pudo actualizar el ítem.',
      });
    } finally {
      setGuardandoId(null);
    }
  }

  async function alternarActivo(item: CatalogoOperativo) {
    if (alternandoId !== null) return;
    setAlternandoId(item.id);
    setFeedback(null);

    try {
      await browserApi<{ catalogo: CatalogoOperativo }>(`/api/catalogos/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          nombre: item.nombre,
          activo: !item.activo,
          aplica_reproceso: item.aplica_reproceso,
        }),
      });
      setFeedback({
        tone: 'success',
        texto: item.activo ? 'Ítem desactivado.' : 'Ítem activado.',
      });
      await cargar(true);
    } catch (error) {
      setFeedback({
        tone: 'error',
        texto: isApiError(error) ? error.message : 'No se pudo cambiar el estado del ítem.',
      });
    } finally {
      setAlternandoId(null);
    }
  }

  async function eliminarItem(item: CatalogoOperativo) {
    setConfirmacion(null);
    setEliminandoId(item.id);
    setFeedback(null);

    try {
      await browserApi<{ ok: boolean }>(`/api/catalogos/${item.id}`, { method: 'DELETE' });
      setFeedback({ tone: 'success', texto: 'Ítem eliminado del catálogo.' });
      await cargar(true);
    } catch (error) {
      setFeedback({
        tone: 'error',
        texto: isApiError(error) ? error.message : 'No se pudo eliminar el ítem.',
      });
    } finally {
      setEliminandoId(null);
    }
  }

  return (
    <div className="space-y-4">
      {!persistido ? (
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-sm text-amber-100"
        >
          <AlertIcon className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
          <div>
            <p className="font-medium">Catálogos por defecto</p>
            <p className="mt-1 text-xs text-amber-200/80">
              La tabla de catálogos todavía no existe. Aplicá{' '}
              <code className="font-mono text-amber-100">npm run migrar:configuracion</code> para
              poder editarlos. Mientras tanto se muestran los valores históricos.
            </p>
          </div>
        </div>
      ) : null}

      {feedback ? (
        <p
          role="status"
          className={`flex items-start gap-2 rounded-xl border px-4 py-3 text-sm ${
            feedback.tone === 'success'
              ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200'
              : 'border-cocinas/40 bg-cocinas/15 text-red-200'
          }`}
        >
          {feedback.tone === 'success' ? (
            <CheckIcon className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <AlertIcon className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          {feedback.texto}
        </p>
      ) : null}

      {errorCarga ? (
        <p role="alert" className="rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm text-amber-200">
          {errorCarga}
        </p>
      ) : null}

      <section className="panel">
        <div className="panel-header">
          <div>
            <h2 className="text-sm font-semibold text-white">Alerta preventiva de TPM</h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Porcentaje de uso del intervalo de mantenimiento a partir del cual la máquina pasa a
              advertencia. El 100% sigue siendo crítico.
            </p>
          </div>
          <SettingsIcon className="h-5 w-5 text-slate-400" />
        </div>

        <form onSubmit={guardarTpm} className="panel-body flex flex-wrap items-end gap-3">
          <label className="block w-full max-w-[220px]">
            <span className="label">Umbral de advertencia (%)</span>
            <input
              type="number"
              min={1}
              max={99}
              step={1}
              value={tpmUmbral}
              onChange={(event) =>
                setTpmUmbral(
                  Math.min(99, Math.max(1, Math.trunc(Number(event.target.value) || 1))),
                )
              }
              className="input mt-1.5 font-mono"
              required
            />
          </label>
          <button type="submit" disabled={guardandoTpm} className="btn btn-primary">
            {guardandoTpm ? 'Guardando…' : 'Guardar umbral'}
          </button>
          <span className="text-xs text-slate-500">
            Por defecto 85%. Se aplica al estado de todas las máquinas activas.
          </span>
        </form>
      </section>

      <div className="grid gap-4 xl:grid-cols-2">
        {SECCIONES.map((seccion) => {
          const items = catalogos.filter((item) => item.tipo === seccion.tipo);
          const activos = items.filter((item) => item.activo).length;
          const datosNuevos = nuevo[seccion.tipo];

          return (
            <section key={seccion.tipo} className="panel">
              <div className="panel-header">
                <div>
                  <h2 className="text-sm font-semibold text-white">{seccion.titulo}</h2>
                  <p className="mt-0.5 text-xs text-slate-400">{seccion.descripcion}</p>
                </div>
                <Badge tone={activos > 0 ? 'success' : 'muted'}>
                  {activos}/{items.length} activos
                </Badge>
              </div>

              <div className="panel-body space-y-4">
                <form
                  onSubmit={(event) => void crearItem(event, seccion.tipo)}
                  className="space-y-3 rounded-xl border border-white/10 bg-white/[0.02] p-3"
                >
                  <label className="block">
                    <span className="label">Nuevo ítem</span>
                    <input
                      type="text"
                      value={datosNuevos.nombre}
                      onChange={(event) =>
                        setNuevo((prev) => ({
                          ...prev,
                          [seccion.tipo]: { ...prev[seccion.tipo], nombre: event.target.value },
                        }))
                      }
                      maxLength={120}
                      required
                      disabled={!persistido || creandoTipo !== null}
                      className="input mt-1.5"
                      placeholder={seccion.placeholder}
                    />
                  </label>

                  {seccion.permiteReproceso ? (
                    <label className="flex items-center gap-2 text-xs text-slate-300">
                      <input
                        type="checkbox"
                        checked={datosNuevos.aplica_reproceso}
                        onChange={(event) =>
                          setNuevo((prev) => ({
                            ...prev,
                            [seccion.tipo]: {
                              ...prev[seccion.tipo],
                              aplica_reproceso: event.target.checked,
                            },
                          }))
                        }
                        disabled={!persistido || creandoTipo !== null}
                        className="focus-ring h-4 w-4 rounded border-white/20 bg-antracita accent-cian"
                      />
                      Cuenta como reproceso / FTT
                    </label>
                  ) : null}

                  <button
                    type="submit"
                    disabled={!persistido || creandoTipo !== null || !datosNuevos.nombre.trim()}
                    className="btn btn-primary min-h-9 px-3 text-xs"
                  >
                    {creandoTipo === seccion.tipo ? 'Agregando…' : 'Agregar ítem'}
                  </button>
                </form>

                {cargando ? (
                  <p className="text-sm text-slate-500">Cargando catálogo…</p>
                ) : items.length === 0 ? (
                  <p className="text-sm text-slate-500">Sin ítems en este catálogo.</p>
                ) : (
                  <ul className="space-y-2">
                    {items.map((item) => {
                      const editando = editandoId === item.id && edicion !== null;

                      return (
                        <li
                          key={item.id}
                          className="rounded-xl border border-white/10 bg-white/[0.02] px-3 py-3"
                        >
                          {editando ? (
                            <form
                              onSubmit={(event) => void guardarEdicion(event, item)}
                              className="space-y-3"
                            >
                              <label className="block">
                                <span className="label">Nombre</span>
                                <input
                                  type="text"
                                  value={edicion.nombre}
                                  onChange={(event) =>
                                    setEdicion({ ...edicion, nombre: event.target.value })
                                  }
                                  maxLength={120}
                                  required
                                  className="input mt-1.5"
                                />
                              </label>

                              <div className="flex flex-wrap items-center gap-4">
                                <label className="flex items-center gap-2 text-xs text-slate-300">
                                  <input
                                    type="checkbox"
                                    checked={edicion.activo}
                                    onChange={(event) =>
                                      setEdicion({ ...edicion, activo: event.target.checked })
                                    }
                                    className="focus-ring h-4 w-4 rounded border-white/20 bg-antracita accent-cian"
                                  />
                                  Activo
                                </label>
                                {seccion.permiteReproceso ? (
                                  <label className="flex items-center gap-2 text-xs text-slate-300">
                                    <input
                                      type="checkbox"
                                      checked={edicion.aplica_reproceso}
                                      onChange={(event) =>
                                        setEdicion({
                                          ...edicion,
                                          aplica_reproceso: event.target.checked,
                                        })
                                      }
                                      className="focus-ring h-4 w-4 rounded border-white/20 bg-antracita accent-cian"
                                    />
                                    Reproceso / FTT
                                  </label>
                                ) : null}
                              </div>

                              <div className="flex flex-wrap gap-2">
                                <button
                                  type="submit"
                                  disabled={guardandoId === item.id}
                                  className="btn btn-primary min-h-8 px-2.5 text-[11px]"
                                >
                                  {guardandoId === item.id ? 'Guardando…' : 'Guardar'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditandoId(null);
                                    setEdicion(null);
                                  }}
                                  className="btn btn-ghost min-h-8 px-2.5 text-[11px]"
                                >
                                  Cancelar
                                </button>
                              </div>
                            </form>
                          ) : (
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <div className="min-w-0">
                                <p className="truncate text-sm text-slate-200" title={item.nombre}>
                                  {item.nombre}
                                </p>
                                <div className="mt-1 flex flex-wrap gap-1.5">
                                  <Badge tone={item.activo ? 'success' : 'muted'} dot>
                                    {item.activo ? 'Activo' : 'Inactivo'}
                                  </Badge>
                                  {seccion.permiteReproceso && item.aplica_reproceso ? (
                                    <Badge tone="warning">Reproceso / FTT</Badge>
                                  ) : null}
                                </div>
                              </div>

                              <div className="flex flex-wrap gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => comenzarEdicion(item)}
                                  disabled={!persistido}
                                  className="btn btn-ghost min-h-8 px-2.5 text-[11px]"
                                >
                                  Editar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void alternarActivo(item)}
                                  disabled={!persistido || alternandoId === item.id}
                                  className="btn btn-ghost min-h-8 px-2.5 text-[11px]"
                                >
                                  {alternandoId === item.id
                                    ? 'Guardando…'
                                    : item.activo
                                      ? 'Desactivar'
                                      : 'Activar'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmacion(item)}
                                  disabled={!persistido || eliminandoId === item.id}
                                  className="btn btn-danger min-h-8 px-2.5 text-[11px]"
                                >
                                  {eliminandoId === item.id ? 'Eliminando…' : 'Eliminar'}
                                </button>
                              </div>
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </section>
          );
        })}
      </div>

      {confirmacion ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-eliminar-catalogo"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-950 p-6 text-slate-100 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
              <div>
                <h2 id="modal-eliminar-catalogo" className="text-base font-semibold text-white">
                  Eliminar ítem
                </h2>
                <p className="mt-1 text-sm text-slate-300">
                  Se eliminará &quot;{confirmacion.nombre}&quot; del catálogo. Los registros
                  históricos que ya usan ese valor no se modifican.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setConfirmacion(null)}
                className="btn btn-ghost px-2.5 py-1 text-xs"
              >
                Cerrar
              </button>
            </div>
            <div className="mt-4 flex justify-end gap-2 border-t border-slate-800 pt-4">
              <button type="button" onClick={() => setConfirmacion(null)} className="btn btn-ghost">
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void eliminarItem(confirmacion)}
                className="btn btn-danger"
              >
                Eliminar
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
