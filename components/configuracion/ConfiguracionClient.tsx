'use client';

import Link from 'next/link';
import type { FormEvent } from 'react';
import { useEffect, useMemo, useState } from 'react';

import { AlertIcon, CheckIcon, ClockIcon } from '@/components/icons';
import { AparienciaImpresion } from '@/components/configuracion/AparienciaImpresion';
import { AuditoriaPanel } from '@/components/configuracion/AuditoriaPanel';
import { CatalogosPanel } from '@/components/configuracion/CatalogosPanel';
import { UsuariosSesiones } from '@/components/configuracion/UsuariosSesiones';
import { browserApi, isApiError } from '@/lib/api';
import type {
  AccionNCQms,
  ConfiguracionPlanta,
  DestinoQR,
  PermisosConfiguracion,
  PoliticaEtapaConcurrente,
} from '@/types/optiflow';

const ZONAS_HORARIAS = [
  'America/Argentina/Buenos_Aires',
  'America/Argentina/Cordoba',
  'America/Argentina/Mendoza',
  'America/Montevideo',
  'America/Santiago',
  'America/Sao_Paulo',
  'UTC',
] as const;

const DESTINOS: { valor: DestinoQR; etiqueta: string }[] = [
  { valor: '/terminal', etiqueta: 'Terminal de planta (fichado táctil)' },
  { valor: '/admin/oficina-tecnica/despiece', etiqueta: 'Oficina Técnica · Despiece' },
];

const POLITICAS: { valor: PoliticaEtapaConcurrente; etiqueta: string; ayuda: string }[] = [
  {
    valor: 'permitir_con_aviso',
    etiqueta: 'Permitir con aviso',
    ayuda: 'Se puede abrir otra etapa de la misma OT mostrando una advertencia.',
  },
  {
    valor: 'bloquear',
    etiqueta: 'Bloquear',
    ayuda: 'La terminal impide abrir una segunda etapa hasta cerrar la anterior.',
  },
];

const ACCIONES_NC: { valor: AccionNCQms; etiqueta: string; ayuda: string }[] = [
  {
    valor: 'alertar',
    etiqueta: 'Alertar',
    ayuda: 'Registra la NC y notifica, sin detener la OT.',
  },
  {
    valor: 'pausar_y_detener',
    etiqueta: 'Pausar y detener',
    ayuda: 'Pausa la etapa abierta y deja la OT detenida hasta resolver la NC.',
  },
];

interface ConfiguracionClientProps {
  inicial: ConfiguracionPlanta;
  persistido: boolean;
  permisos: PermisosConfiguracion;
  usuarioActualId: number;
}

type EstadoGuardado = 'idle' | 'guardando' | 'guardado' | 'error';
type SeccionConfiguracion = 'planta' | 'apariencia' | 'usuarios' | 'catalogos' | 'auditoria';

function fechaLegible(iso: string | null): string {
  if (!iso) return 'Sin guardados todavía';
  return iso.replace('T', ' ').slice(0, 16);
}

export function ConfiguracionClient({
  inicial,
  persistido,
  permisos,
  usuarioActualId,
}: ConfiguracionClientProps) {
  const [form, setForm] = useState<ConfiguracionPlanta>(inicial);
  const [guardado, setGuardado] = useState<ConfiguracionPlanta>(inicial);
  const [persistidoLocal, setPersistidoLocal] = useState(persistido);
  const [estado, setEstado] = useState<EstadoGuardado>('idle');
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [modalDescartar, setModalDescartar] = useState(false);
  const [seccion, setSeccion] = useState<SeccionConfiguracion>('planta');

  const tabs: { id: SeccionConfiguracion; etiqueta: string; visible: boolean }[] = [
    { id: 'planta', etiqueta: 'Planta y flujo', visible: true },
    { id: 'apariencia', etiqueta: 'Apariencia e impresión', visible: permisos.flujo },
    {
      id: 'usuarios',
      etiqueta: 'Usuarios y sesiones',
      visible: permisos.usuarios || permisos.sesiones,
    },
    { id: 'catalogos', etiqueta: 'Catálogos', visible: permisos.catalogos },
    { id: 'auditoria', etiqueta: 'Auditoría y sistema', visible: permisos.auditoria },
  ];

  const cambiosPendientes = useMemo(
    () => JSON.stringify(form) !== JSON.stringify(guardado),
    [form, guardado],
  );

  const zonasDisponibles = useMemo(() => {
    const base = ZONAS_HORARIAS as readonly string[];
    return base.includes(form.zona_horaria)
      ? base
      : [form.zona_horaria, ...base].filter(Boolean);
  }, [form.zona_horaria]);

  useEffect(() => {
    if (!modalDescartar) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setModalDescartar(false);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalDescartar]);

  function cambiar<K extends keyof ConfiguracionPlanta>(campo: K, valor: ConfiguracionPlanta[K]) {
    setForm((prev) => ({ ...prev, [campo]: valor }));
    if (estado !== 'guardando') {
      setEstado('idle');
      setMensaje(null);
    }
  }

  function descartar() {
    setForm(guardado);
    setEstado('idle');
    setMensaje(null);
    setModalDescartar(false);
  }

  async function guardar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!permisos.flujo || !cambiosPendientes || estado === 'guardando') return;

    const payload = permisos.planta
      ? {
          nombre_planta: form.nombre_planta,
          zona_horaria: form.zona_horaria,
          leyenda_hoja_ruta: form.leyenda_hoja_ruta,
          destino_qr: form.destino_qr,
          umbral_alerta_default_minutos: form.umbral_alerta_default_minutos,
          politica_etapa_concurrente: form.politica_etapa_concurrente,
          autocerrar_ot: form.autocerrar_ot,
          accion_nc_qms: form.accion_nc_qms,
          tpm_umbral_advertencia_pct: form.tpm_umbral_advertencia_pct,
          placa_ancho_estandar_mm: form.placa_ancho_estandar_mm,
          placa_alto_estandar_mm: form.placa_alto_estandar_mm,
          desperdicio_placa_pct: form.desperdicio_placa_pct,
          exigir_panol_antes_herrajes: form.exigir_panol_antes_herrajes,
          exigir_bultos_y_nc_para_entregado: form.exigir_bultos_y_nc_para_entregado,
        }
      : {
          umbral_alerta_default_minutos: form.umbral_alerta_default_minutos,
          politica_etapa_concurrente: form.politica_etapa_concurrente,
          autocerrar_ot: form.autocerrar_ot,
          accion_nc_qms: form.accion_nc_qms,
          placa_ancho_estandar_mm: form.placa_ancho_estandar_mm,
          placa_alto_estandar_mm: form.placa_alto_estandar_mm,
          desperdicio_placa_pct: form.desperdicio_placa_pct,
          exigir_panol_antes_herrajes: form.exigir_panol_antes_herrajes,
          exigir_bultos_y_nc_para_entregado: form.exigir_bultos_y_nc_para_entregado,
        };

    setEstado('guardando');
    setMensaje(null);

    try {
      const data = await browserApi<{ configuracion: ConfiguracionPlanta }>('/api/configuracion', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      setForm(data.configuracion);
      setGuardado(data.configuracion);
      setPersistidoLocal(true);
      setEstado('guardado');
    } catch (error) {
      setEstado('error');
      setMensaje(
        isApiError(error)
          ? error.message
          : 'No se pudo guardar la configuración. Intentá nuevamente.',
      );
    }
  }

  return (
    <div className="space-y-4">
      <div
        role="tablist"
        aria-label="Secciones de configuración"
        className="flex flex-wrap gap-2 rounded-xl border border-white/10 bg-white/[0.02] p-1.5"
      >
        {tabs
          .filter((tab) => tab.visible)
          .map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={seccion === tab.id}
              onClick={() => setSeccion(tab.id)}
              className={`focus-ring rounded-lg px-3 py-2 text-sm transition ${
                seccion === tab.id
                  ? 'bg-cian/15 text-cian shadow-[inset_0_0_0_1px_rgba(34,211,238,0.35)]'
                  : 'text-slate-300 hover:bg-white/5'
              }`}
            >
              {tab.etiqueta}
            </button>
          ))}
      </div>

      {seccion === 'planta' ? (
        <form onSubmit={guardar} className="space-y-4">
      {!persistidoLocal ? (
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-sm text-amber-100"
        >
          <AlertIcon className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
          <div>
            <p className="font-medium">Configuración por defecto</p>
            <p className="mt-1 text-xs text-amber-200/80">
              La fila de configuración todavía no existe en la base. Aplicá{' '}
              <code className="font-mono text-amber-100">npm run migrar:configuracion</code> o guardá
              una vez para crearla.
            </p>
          </div>
        </div>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <section className="panel">
            <div className="panel-header">
              <div>
                <h2 className="text-sm font-semibold text-white">Identidad de planta</h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  Nombre operativo, zona horaria y datos impresos en la hoja de ruta.
                </p>
              </div>
              <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-slate-500">
                Parámetros
              </span>
            </div>

            <div className="panel-body space-y-4">
              {!permisos.planta ? (
                <p className="flex items-start gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-xs text-slate-400">
                  <AlertIcon className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                  Sólo un administrador puede editar la identidad de planta y la hoja de ruta. Podés
                  consultar los valores vigentes.
                </p>
              ) : null}

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="label">Nombre de la planta</span>
                  <input
                    type="text"
                    value={form.nombre_planta}
                    onChange={(event) => cambiar('nombre_planta', event.target.value)}
                    maxLength={120}
                    required
                    disabled={!permisos.planta}
                    className="input mt-1.5"
                  />
                </label>

                <label className="block">
                  <span className="label">Zona horaria operativa</span>
                  <select
                    value={form.zona_horaria}
                    onChange={(event) => cambiar('zona_horaria', event.target.value)}
                    disabled={!permisos.planta}
                    className="select mt-1.5"
                  >
                    {zonasDisponibles.map((zona) => (
                      <option key={zona} value={zona}>
                        {zona}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block sm:col-span-2">
                  <span className="label">
                    Leyenda / pie de la hoja de ruta
                    <span className="ml-2 font-mono text-[10px] font-normal text-slate-500">
                      {form.leyenda_hoja_ruta.length}/300
                    </span>
                  </span>
                  <textarea
                    value={form.leyenda_hoja_ruta}
                    onChange={(event) => cambiar('leyenda_hoja_ruta', event.target.value)}
                    maxLength={300}
                    rows={3}
                    disabled={!permisos.planta}
                    className="input mt-1.5 min-h-24 py-2"
                    placeholder="Texto que se imprime al pie de cada hoja de ruta."
                  />
                </label>

                <label className="block sm:col-span-2">
                  <span className="label">Destino del QR de la hoja de ruta</span>
                  <select
                    value={form.destino_qr}
                    onChange={(event) => cambiar('destino_qr', event.target.value as DestinoQR)}
                    disabled={!permisos.planta}
                    className="select mt-1.5"
                  >
                    {DESTINOS.map((destino) => (
                      <option key={destino.valor} value={destino.valor}>
                        {destino.etiqueta}
                      </option>
                    ))}
                  </select>
                  <span className="mt-1.5 block text-xs text-slate-500">
                    El QR impreso abre esta pantalla al escanearse desde un dispositivo de planta.
                  </span>
                </label>
              </div>
            </div>
          </section>

          <section className="panel">
            <div className="panel-header">
              <div>
                <h2 className="text-sm font-semibold text-white">Flujo, terminal y QMS</h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  Reglas operativas que aplican al fichado de etapas y al cierre de órdenes.
                </p>
              </div>
              <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-slate-500">
                Parámetros
              </span>
            </div>

            <div className="panel-body space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="label">Umbral de alerta por defecto (min)</span>
                  <input
                    type="number"
                    min={0}
                    max={10080}
                    step={1}
                    value={form.umbral_alerta_default_minutos}
                    onChange={(event) =>
                      cambiar(
                        'umbral_alerta_default_minutos',
                        Math.max(0, Math.trunc(Number(event.target.value) || 0)),
                      )
                    }
                    className="input mt-1.5 font-mono"
                  />
                  <span className="mt-1.5 flex flex-wrap items-center gap-x-1 gap-y-1 text-xs text-slate-500">
                    <ClockIcon className="h-3.5 w-3.5" />
                    Se usa cuando un sector no define su propio umbral.
                    <Link
                      href="/admin/sectores"
                      className="focus-ring rounded text-cian underline-offset-2 hover:underline"
                    >
                      Ajustar por sector
                    </Link>
                  </span>
                </label>

                <label className="block">
                  <span className="label">Etapas concurrentes de la misma OT</span>
                  <select
                    value={form.politica_etapa_concurrente}
                    onChange={(event) =>
                      cambiar(
                        'politica_etapa_concurrente',
                        event.target.value as PoliticaEtapaConcurrente,
                      )
                    }
                    className="select mt-1.5"
                  >
                    {POLITICAS.map((politica) => (
                      <option key={politica.valor} value={politica.valor}>
                        {politica.etiqueta}
                      </option>
                    ))}
                  </select>
                  <span className="mt-1.5 block text-xs text-slate-500">
                    {
                      POLITICAS.find((p) => p.valor === form.politica_etapa_concurrente)?.ayuda
                    }
                  </span>
                </label>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="flex min-h-14 cursor-pointer items-start gap-3 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-3">
                  <input
                    type="checkbox"
                    checked={form.autocerrar_ot}
                    onChange={(event) => cambiar('autocerrar_ot', event.target.checked)}
                    className="focus-ring mt-0.5 h-5 w-5 shrink-0 rounded border-white/20 bg-antracita accent-cian"
                  />
                  <span>
                    <span className="block text-sm font-medium text-white">Auto-cerrar OT</span>
                    <span className="mt-0.5 block text-xs text-slate-400">
                      Finaliza la orden al completar el flujo y cargar todos los bultos.
                    </span>
                  </span>
                </label>

                <label className="block">
                  <span className="label">Acción ante una NC de QMS</span>
                  <select
                    value={form.accion_nc_qms}
                    onChange={(event) =>
                      cambiar('accion_nc_qms', event.target.value as AccionNCQms)
                    }
                    className="select mt-1.5"
                  >
                    {ACCIONES_NC.map((accion) => (
                      <option key={accion.valor} value={accion.valor}>
                        {accion.etiqueta}
                      </option>
                    ))}
                  </select>
                  <span className="mt-1.5 block text-xs text-slate-500">
                    {ACCIONES_NC.find((a) => a.valor === form.accion_nc_qms)?.ayuda}
                  </span>
                </label>
              </div>
            </div>
          </section>

          <section className="panel">
            <div className="panel-header">
              <div>
                <h2 className="text-sm font-semibold text-white">Despiece, pañol y logística</h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  Medidas de placa para estimar material y reglas que ordenan el pañol y la entrega
                  final.
                </p>
              </div>
              <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-slate-500">
                Operación
              </span>
            </div>

            <div className="panel-body space-y-5">
              <div className="grid gap-4 sm:grid-cols-3">
                <label className="block">
                  <span className="label">Ancho estándar de placa (mm)</span>
                  <input
                    type="number"
                    min={100}
                    max={5000}
                    step={1}
                    value={form.placa_ancho_estandar_mm}
                    onChange={(event) =>
                      cambiar(
                        'placa_ancho_estandar_mm',
                        Math.max(100, Math.trunc(Number(event.target.value) || 100)),
                      )
                    }
                    className="input mt-1.5 font-mono"
                  />
                </label>

                <label className="block">
                  <span className="label">Alto estándar de placa (mm)</span>
                  <input
                    type="number"
                    min={100}
                    max={5000}
                    step={1}
                    value={form.placa_alto_estandar_mm}
                    onChange={(event) =>
                      cambiar(
                        'placa_alto_estandar_mm',
                        Math.max(100, Math.trunc(Number(event.target.value) || 100)),
                      )
                    }
                    className="input mt-1.5 font-mono"
                  />
                </label>

                <label className="block">
                  <span className="label">Desperdicio por defecto (%)</span>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    step={1}
                    value={form.desperdicio_placa_pct}
                    onChange={(event) =>
                      cambiar(
                        'desperdicio_placa_pct',
                        Math.min(50, Math.max(0, Math.trunc(Number(event.target.value) || 0))),
                      )
                    }
                    className="input mt-1.5 font-mono"
                  />
                </label>
              </div>

              <p className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-xs text-slate-400">
                El despiece estima placas con una superficie de{' '}
                {(
                  (form.placa_ancho_estandar_mm * form.placa_alto_estandar_mm) /
                  1_000_000
                ).toFixed(2)}{' '}
                m² y {form.desperdicio_placa_pct}% de desperdicio.
              </p>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="flex min-h-14 cursor-pointer items-start gap-3 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-3">
                  <input
                    type="checkbox"
                    checked={form.exigir_panol_antes_herrajes}
                    onChange={(event) =>
                      cambiar('exigir_panol_antes_herrajes', event.target.checked)
                    }
                    className="focus-ring mt-0.5 h-5 w-5 shrink-0 rounded border-white/20 bg-antracita accent-cian"
                  />
                  <span>
                    <span className="block text-sm font-medium text-white">
                      Pañol antes de herrajes
                    </span>
                    <span className="mt-0.5 block text-xs text-slate-400">
                      Bloquea Colocación de Herrajes hasta que el pañol entregue todos los ítems.
                    </span>
                  </span>
                </label>

                <label className="flex min-h-14 cursor-pointer items-start gap-3 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-3">
                  <input
                    type="checkbox"
                    checked={form.exigir_bultos_y_nc_para_entregado}
                    onChange={(event) =>
                      cambiar('exigir_bultos_y_nc_para_entregado', event.target.checked)
                    }
                    className="focus-ring mt-0.5 h-5 w-5 shrink-0 rounded border-white/20 bg-antracita accent-cian"
                  />
                  <span>
                    <span className="block text-sm font-medium text-white">
                      Controlar entrega final
                    </span>
                    <span className="mt-0.5 block text-xs text-slate-400">
                      Exige bultos cargados y sin NC abiertas para marcar la OT como Entregada.
                    </span>
                  </span>
                </label>
              </div>
            </div>
          </section>
        </div>

        <div className="space-y-4">
          <section className="panel">
            <div className="panel-header">
              <h2 className="text-sm font-semibold text-white">Resumen operativo</h2>
            </div>
            <div className="panel-body space-y-3 text-sm">
              <ResumenFila etiqueta="Planta" valor={form.nombre_planta || '—'} />
              <ResumenFila etiqueta="Zona horaria" valor={form.zona_horaria} mono />
              <ResumenFila
                etiqueta="QR"
                valor={
                  form.destino_qr === '/terminal' ? 'Terminal de planta' : 'Oficina Técnica · Despiece'
                }
              />
              <ResumenFila
                etiqueta="Umbral por defecto"
                valor={`${form.umbral_alerta_default_minutos} min`}
                mono
              />
              <ResumenFila
                etiqueta="Etapas concurrentes"
                valor={
                  POLITICAS.find((p) => p.valor === form.politica_etapa_concurrente)?.etiqueta ??
                  form.politica_etapa_concurrente
                }
              />
              <ResumenFila
                etiqueta="Auto-cierre"
                valor={form.autocerrar_ot ? 'Activo' : 'Desactivado'}
              />
              <ResumenFila
                etiqueta="NC de QMS"
                valor={
                  ACCIONES_NC.find((a) => a.valor === form.accion_nc_qms)?.etiqueta ??
                  form.accion_nc_qms
                }
              />
              <ResumenFila
                etiqueta="Alerta TPM"
                valor={`${form.tpm_umbral_advertencia_pct}% de uso`}
                mono
              />
              <ResumenFila
                etiqueta="Placa estándar"
                valor={`${form.placa_ancho_estandar_mm}×${form.placa_alto_estandar_mm} mm`}
                mono
              />
              <ResumenFila
                etiqueta="Desperdicio"
                valor={`${form.desperdicio_placa_pct}%`}
                mono
              />
              <ResumenFila
                etiqueta="Pañol antes de herrajes"
                valor={form.exigir_panol_antes_herrajes ? 'Exigido' : 'Flexible'}
              />
              <ResumenFila
                etiqueta="Entrega final"
                valor={
                  form.exigir_bultos_y_nc_para_entregado
                    ? 'Bultos + sin NC'
                    : 'Sin control adicional'
                }
              />
              <div className="border-t border-white/10 pt-3 text-xs text-slate-500">
                Último guardado: {fechaLegible(guardado.fecha_actualizacion)}
                {guardado.actualizado_por ? ` · ${guardado.actualizado_por}` : ''}
              </div>
            </div>
          </section>

          <section className="panel">
            <div className="panel-header">
              <h2 className="text-sm font-semibold text-white">Guardar cambios</h2>
            </div>
            <div className="panel-body space-y-3">
              <p className="text-xs leading-5 text-slate-400">
                {permisos.planta
                  ? 'Como administrador podés editar identidad de planta y parámetros operativos.'
                  : 'Como encargado podés editar flujo, terminal y QMS. La identidad de planta queda en modo lectura.'}
              </p>

              <div aria-live="polite">
                {estado === 'guardado' ? (
                  <p className="flex items-center gap-2 rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-3 py-2 text-xs text-emerald-200">
                    <CheckIcon className="h-4 w-4" />
                    Configuración guardada.
                  </p>
                ) : null}
                {estado === 'error' && mensaje ? (
                  <p className="flex items-start gap-2 rounded-lg border border-cocinas/40 bg-cocinas/15 px-3 py-2 text-xs text-red-200">
                    <AlertIcon className="mt-0.5 h-4 w-4 shrink-0" />
                    {mensaje}
                  </p>
                ) : null}
                {estado === 'idle' && cambiosPendientes ? (
                  <p className="flex items-center gap-2 rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
                    <ClockIcon className="h-4 w-4" />
                    Hay cambios sin guardar.
                  </p>
                ) : null}
                {estado === 'idle' && !cambiosPendientes ? (
                  <p className="flex items-center gap-2 text-xs text-slate-500">
                    <CheckIcon className="h-4 w-4" />
                    Todo está guardado.
                  </p>
                ) : null}
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  disabled={!cambiosPendientes || estado === 'guardando'}
                  className="btn btn-primary flex-1"
                >
                  {estado === 'guardando' ? 'Guardando…' : 'Guardar configuración'}
                </button>
                <button
                  type="button"
                  disabled={!cambiosPendientes || estado === 'guardando'}
                  onClick={() => setModalDescartar(true)}
                  className="btn btn-ghost"
                >
                  Descartar
                </button>
              </div>
            </div>
          </section>
        </div>
      </div>

      {modalDescartar ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-descartar-configuracion"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-950 p-6 text-slate-100 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
              <div>
                <h2
                  id="modal-descartar-configuracion"
                  className="text-base font-semibold text-white"
                >
                  Descartar cambios
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  Se perderán los valores editados y volverás a la última configuración guardada.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalDescartar(false)}
                className="btn btn-ghost px-2.5 py-1 text-xs"
              >
                Cerrar
              </button>
            </div>

            <div className="mt-4 flex justify-end gap-2 border-t border-slate-800 pt-4">
              <button
                type="button"
                onClick={() => setModalDescartar(false)}
                className="btn btn-ghost"
              >
                Cancelar
              </button>
              <button type="button" onClick={descartar} className="btn btn-danger">
                Descartar cambios
              </button>
            </div>
          </div>
        </div>
      ) : null}
        </form>
      ) : null}

      {seccion === 'usuarios' && (permisos.usuarios || permisos.sesiones) ? (
        <UsuariosSesiones usuarioActualId={usuarioActualId} />
      ) : null}

      {seccion === 'catalogos' && permisos.catalogos ? (
        <CatalogosPanel tpmInicial={inicial.tpm_umbral_advertencia_pct} />
      ) : null}

      {seccion === 'apariencia' && permisos.flujo ? (
        <AparienciaImpresion
          inicial={guardado}
          puedeEditar={permisos.flujo}
          usuarioActualId={usuarioActualId}
        />
      ) : null}

      {seccion === 'auditoria' && permisos.auditoria ? <AuditoriaPanel /> : null}
    </div>
  );
}

function ResumenFila({
  etiqueta,
  valor,
  mono = false,
}: {
  etiqueta: string;
  valor: string;
  mono?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="text-xs text-slate-500">{etiqueta}</span>
      <span className={`text-right text-sm text-slate-200 ${mono ? 'font-mono text-xs' : ''}`}>
        {valor}
      </span>
    </div>
  );
}
