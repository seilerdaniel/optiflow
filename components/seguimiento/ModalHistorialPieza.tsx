'use client';

import { useEffect, useState } from 'react';

import { Badge, type BadgeTone } from '@/components/Badge';
import { fetchJson } from '@/lib/seguimiento/cliente';
import { formatDateTime } from '@/lib/format';

interface HistorialItem {
  id: number;
  tipo_evento: string | null;
  sector_anterior: string | null;
  sector_nuevo: string | null;
  etapa_nombre: string | null;
  detalle_cambio: string;
  usuario_nombre: string;
  creado_en: string;
}

interface PiezaHistorial {
  id: number;
  numero_ot: string;
  cliente_nombre: string;
  tipo_pieza: string;
  subproceso: string | null;
  estado_completitud: string;
  cantidad: number;
  archivada: boolean;
}

interface RespuestaHistorial {
  pieza: PiezaHistorial;
  total: number;
  historial: HistorialItem[];
}

interface Props {
  abierto: boolean;
  piezaId: number | null;
  onCerrar: () => void;
}

const TIPO_TONE: Record<string, BadgeTone> = {
  alta: 'success',
  actualizacion: 'neutral',
  archivado: 'danger',
};

const TIPO_LABEL: Record<string, string> = {
  alta: 'Alta',
  actualizacion: 'Actualización',
  archivado: 'Archivado',
};

export function ModalHistorialPieza({ abierto, piezaId, onCerrar }: Props) {
  const [data, setData] = useState<RespuestaHistorial | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!abierto || !piezaId) return;

    let activo = true;
    setCargando(true);
    setError(null);
    setData(null);

    fetchJson<RespuestaHistorial>(`/api/seguimiento-piezas/${piezaId}/historial`)
      .then((respuesta) => {
        if (activo) setData(respuesta);
      })
      .catch((err: unknown) => {
        if (!activo) return;
        setError(
          err instanceof Error ? err.message : 'No se pudo cargar el historial de la pieza.',
        );
      })
      .finally(() => {
        if (activo) setCargando(false);
      });

    return () => {
      activo = false;
    };
  }, [abierto, piezaId]);

  if (!abierto) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-historial-pieza"
      onKeyDown={(event) => {
        if (event.key === 'Escape') onCerrar();
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-t-2xl border border-zinc-800 bg-zinc-950 text-zinc-100 shadow-2xl sm:rounded-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-zinc-800 px-6 py-4">
          <div className="min-w-0">
            <h2 id="titulo-historial-pieza" className="text-lg font-semibold">
              Historial de la pieza
            </h2>
            {data ? (
              <p className="mt-0.5 truncate text-xs text-zinc-400">
                OT {data.pieza.numero_ot} · {data.pieza.cantidad}x {data.pieza.tipo_pieza} ·{' '}
                {data.pieza.subproceso ?? 'Sin subproceso'}
              </p>
            ) : (
              <p className="mt-0.5 text-xs text-zinc-400">Trazabilidad de cambios registrada</p>
            )}
          </div>
          <button
            type="button"
            onClick={onCerrar}
            className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-300 hover:bg-zinc-800 focus-ring"
          >
            Cerrar
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {cargando ? (
            <p className="py-10 text-center text-sm text-zinc-400">Cargando historial…</p>
          ) : error ? (
            <div
              role="alert"
              className="rounded-xl border border-rose-500/40 bg-rose-950/50 px-4 py-3 text-sm text-rose-200"
            >
              {error}
            </div>
          ) : !data || data.historial.length === 0 ? (
            <p className="py-10 text-center text-sm text-zinc-500">
              Todavía no hay movimientos registrados para esta pieza.
            </p>
          ) : (
            <ol className="space-y-3">
              {data.historial.map((item) => {
                const tipo = item.tipo_evento ?? 'actualizacion';
                return (
                  <li
                    key={item.id}
                    className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge tone={TIPO_TONE[tipo] ?? 'neutral'}>{TIPO_LABEL[tipo] ?? tipo}</Badge>
                      <time
                        dateTime={item.creado_en}
                        className="font-mono text-[11px] text-zinc-500"
                      >
                        {formatDateTime(item.creado_en)}
                      </time>
                    </div>

                    <p className="mt-2 text-sm text-zinc-200">{item.detalle_cambio}</p>

                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-zinc-400">
                      <span>Por {item.usuario_nombre}</span>
                      {item.sector_anterior || item.sector_nuevo ? (
                        <span>
                          Sector: {item.sector_anterior ?? '—'} → {item.sector_nuevo ?? '—'}
                        </span>
                      ) : null}
                      {item.etapa_nombre ? <span>Etapa: {item.etapa_nombre}</span> : null}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </div>
    </div>
  );
}
