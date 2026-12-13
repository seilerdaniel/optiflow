'use client';

import { useCallback, useEffect, useState } from 'react';

import { Badge } from '@/components/Badge';
import { AlertIcon, CheckIcon, ClockIcon } from '@/components/icons';
import { browserApi, isApiError } from '@/lib/api';
import type { AuditoriaResponse, EventoAuditoria } from '@/types/optiflow';

function fecha(iso: string | null): string {
  if (!iso) return '—';
  return iso.replace('T', ' ').slice(0, 19);
}

function duracion(segundos: number): string {
  const h = Math.floor(segundos / 3600);
  const m = Math.floor((segundos % 3600) / 60);
  if (h > 0) return `${h} h ${m} min`;
  return `${m} min`;
}

function detalle(evento: EventoAuditoria): string {
  if (!evento.detalle) return '—';
  const entradas = Object.entries(evento.detalle).slice(0, 4);
  if (entradas.length === 0) return '—';
  return entradas
    .map(([clave, valor]) => `${clave}: ${typeof valor === 'object' ? JSON.stringify(valor) : String(valor)}`)
    .join(' · ');
}

export function AuditoriaPanel() {
  const [data, setData] = useState<AuditoriaResponse | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const respuesta = await browserApi<AuditoriaResponse>('/api/auditoria?limite=50');
      setData(respuesta);
    } catch (err) {
      setError(
        isApiError(err) ? err.message : 'No se pudo leer la auditoría del sistema.',
      );
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  if (cargando && !data) {
    return (
      <div className="panel">
        <div className="panel-body flex items-center gap-2 text-sm text-slate-400">
          <ClockIcon className="h-4 w-4" />
          Leyendo estado del sistema…
        </div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="panel">
        <div className="panel-body space-y-3">
          <p className="flex items-start gap-2 rounded-lg border border-cocinas/40 bg-cocinas/15 px-3 py-2 text-sm text-red-200">
            <AlertIcon className="mt-0.5 h-4 w-4 shrink-0" />
            {error}
          </p>
          <button type="button" className="btn btn-ghost" onClick={cargar}>
            Reintentar
          </button>
        </div>
      </div>
    );
  }

  if (!data) return null;

  const { sistema, eventos, persistido } = data;
  const db = sistema.base_datos;
  const tablas: Array<{ etiqueta: string; valor: number | null }> = [
    { etiqueta: 'Órdenes de trabajo', valor: sistema.tablas.ordenes_trabajo },
    { etiqueta: 'No conformidades', valor: sistema.tablas.no_conformidades },
    { etiqueta: 'Usuarios', valor: sistema.tablas.usuarios },
    { etiqueta: 'Sesiones', valor: sistema.tablas.sesiones },
    { etiqueta: 'Eventos de auditoría', valor: sistema.tablas.audit_logs },
  ];

  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-3">
        <section className="panel">
          <div className="panel-header">
            <h2 className="text-sm font-semibold text-white">Base de datos</h2>
            <Badge tone={db.conectada ? 'success' : 'danger'} dot>
              {db.conectada ? 'Conectada' : 'Sin conexión'}
            </Badge>
          </div>
          <div className="panel-body space-y-2 text-sm">
            <p className="text-slate-300">
              Latencia:{' '}
              <span className="font-mono text-white">
                {db.latencia_ms === null ? '—' : `${db.latencia_ms} ms`}
              </span>
            </p>
            {db.error ? <p className="text-xs text-red-300">{db.error}</p> : null}
            <p className="text-xs text-slate-500">Consultas de conteo y ping en tiempo real.</p>
          </div>
        </section>

        <section className="panel">
          <div className="panel-header">
            <h2 className="text-sm font-semibold text-white">Entorno</h2>
          </div>
          <div className="panel-body space-y-1.5 text-sm">
            <p className="text-slate-300">
              Runtime: <span className="font-mono text-white">{sistema.entorno.node}</span>
            </p>
            <p className="text-slate-300">
              Modo: <span className="font-mono text-white">{sistema.entorno.entorno}</span>
            </p>
            <p className="text-slate-300">
              Región: <span className="font-mono text-white">{sistema.entorno.region}</span>
            </p>
            <p className="text-slate-300">
              Uptime: <span className="font-mono text-white">{duracion(sistema.entorno.uptime_segundos)}</span>
            </p>
          </div>
        </section>

        <section className="panel">
          <div className="panel-header">
            <h2 className="text-sm font-semibold text-white">Exportación</h2>
          </div>
          <div className="panel-body space-y-2 text-sm">
            <p className="text-xs text-slate-400">
              Descargá los eventos recientes con el estado del sistema en JSON.
            </p>
            <a className="btn btn-primary w-full" href={sistema.exportacion.ruta} download>
              Descargar auditoría JSON
            </a>
            <p className="text-xs text-slate-500">
              {sistema.exportacion.eventos_disponibles} evento/s disponibles.
            </p>
          </div>
        </section>
      </div>

      <section className="panel">
        <div className="panel-header">
          <div>
            <h2 className="text-sm font-semibold text-white">Conteos por tabla</h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Volumen operativo actual usado para diagnóstico.
            </p>
          </div>
          <button type="button" className="btn btn-ghost min-h-9 px-3 text-xs" onClick={cargar}>
            Actualizar
          </button>
        </div>
        <div className="panel-body grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {tablas.map((tabla) => (
            <div
              key={tabla.etiqueta}
              className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2"
            >
              <p className="font-mono text-lg font-semibold text-white">
                {tabla.valor === null ? '—' : tabla.valor}
              </p>
              <p className="text-xs text-slate-400">{tabla.etiqueta}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="panel">
        <div className="panel-header">
          <div>
            <h2 className="text-sm font-semibold text-white">Eventos recientes</h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Últimos cambios registrados en auditoría. Se guardan al configurar la planta,
              catálogos y transiciones logísticas.
            </p>
          </div>
          <Badge tone={persistido ? 'success' : 'warning'}>
            {persistido ? `${eventos.length} evento/s` : 'Sin tabla de auditoría'}
          </Badge>
        </div>

        {!persistido ? (
          <div className="panel-body">
            <p className="rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
              La tabla <code className="font-mono">audit_logs</code> todavía no existe en esta base.
              Aplicá <code className="font-mono">npm run migrar:configuracion</code>.
            </p>
          </div>
        ) : eventos.length === 0 ? (
          <div className="panel-body">
            <p className="flex items-center gap-2 text-sm text-slate-400">
              <CheckIcon className="h-4 w-4" />
              Todavía no hay eventos registrados.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table min-w-[760px]">
              <thead>
                <tr>
                  <th scope="col">Fecha</th>
                  <th scope="col">Usuario</th>
                  <th scope="col">Entidad</th>
                  <th scope="col">Acción</th>
                  <th scope="col">Detalle</th>
                </tr>
              </thead>
              <tbody>
                {eventos.map((evento) => (
                  <tr key={evento.id}>
                    <td className="whitespace-nowrap font-mono text-xs text-slate-400">
                      {fecha(evento.creado_en)}
                    </td>
                    <td className="text-sm text-slate-200">{evento.usuario ?? 'Sistema'}</td>
                    <td className="font-mono text-xs text-slate-300">
                      {evento.entidad}
                      {evento.entidad_id !== null ? ` #${evento.entidad_id}` : ''}
                    </td>
                    <td>
                      <Badge tone="neutral">{evento.accion}</Badge>
                    </td>
                    <td className="max-w-[360px] truncate text-xs text-slate-400" title={detalle(evento)}>
                      {detalle(evento)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
