'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

import { Badge } from '@/components/Badge';
import { EmptyState } from '@/components/EmptyState';
import { TerminalIcon } from '@/components/icons';
import { Panel } from '@/components/Panel';
import { ProgressBar } from '@/components/ProgressBar';
import { formatDate, formatInteger, formatMetres, formatNumber, plural } from '@/lib/format';
import { toneForEstadoOT, toneForLinea } from '@/lib/status';
import type { LineaOT, OrdenTrabajo } from '@/types/optiflow';

interface OrdenesClientProps {
  ordenesIniciales: OrdenTrabajo[];
  hayFiltros: boolean;
}

function currentSector(ot: OrdenTrabajo): string {
  return ot.sector_actual?.nombre_corto || ot.sector_actual?.nombre_sector || 'Sin etapa activa';
}

export function OrdenesClient({ ordenesIniciales, hayFiltros }: OrdenesClientProps) {
  const router = useRouter();
  const [ordenes, setOrdenes] = useState<OrdenTrabajo[]>(ordenesIniciales);
  const [editando, setEditando] = useState<OrdenTrabajo | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [otAEliminar, setOtAEliminar] = useState<OrdenTrabajo | null>(null);
  const [eliminandoId, setEliminandoId] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Campos del modal de edición
  const [cliente, setCliente] = useState('');
  const [modelo, setModelo] = useState('');
  const [lineaArea, setLineaArea] = useState<LineaOT>('Placares');
  const [metrosLineales, setMetrosLineales] = useState('0');
  const [fechaPrometida, setFechaPrometida] = useState('');
  const [requiereVidrio, setRequiereVidrio] = useState(false);
  const [requiereLustre, setRequiereLustre] = useState(false);
  const [requiereHerreria, setRequiereHerreria] = useState(false);
  const [requiereEspeciales, setRequiereEspeciales] = useState(false);

  React.useEffect(() => {
    setOrdenes(ordenesIniciales);
  }, [ordenesIniciales]);

  React.useEffect(() => {
    if (!otAEliminar) return;

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && eliminandoId === null) {
        setOtAEliminar(null);
        setErrorMsg(null);
      }
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [otAEliminar, eliminandoId]);

  function abrirEdicion(ot: OrdenTrabajo) {
    setErrorMsg(null);
    setEditando(ot);
    setCliente(ot.cliente);
    setModelo(ot.modelo ?? '');
    setLineaArea(ot.linea_area);
    setMetrosLineales(String(ot.metros_lineales ?? 0));
    setFechaPrometida(ot.fecha_prometida ?? '');
    setRequiereVidrio(Boolean(ot.requiere_vidrio));
    setRequiereLustre(Boolean(ot.requiere_lustre));
    setRequiereHerreria(Boolean(ot.requiere_herreria));
    setRequiereEspeciales(Boolean(ot.requiere_especiales));
  }

  function cerrarEdicion() {
    if (guardando) return;
    setEditando(null);
    setErrorMsg(null);
  }

  async function handleGuardarEdicion(e: React.FormEvent) {
    e.preventDefault();
    if (!editando) return;
    if (!cliente.trim()) {
      setErrorMsg('El nombre del cliente es obligatorio.');
      return;
    }

    setGuardando(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/ordenes/${editando.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cliente: cliente.trim(),
          modelo: modelo.trim() || null,
          linea_area: lineaArea,
          metros_lineales: Number(metrosLineales) || 0,
          fecha_prometida: fechaPrometida || null,
          requiere_vidrio: requiereVidrio,
          requiere_lustre: requiereLustre,
          requiere_herreria: requiereHerreria,
          requiere_especiales: requiereEspeciales,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo actualizar la orden de trabajo.');
      }
      if (data.orden) {
        setOrdenes((prev) => prev.map((item) => (item.id === editando.id ? data.orden : item)));
      }
      setEditando(null);
      router.refresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al guardar cambios.');
    } finally {
      setGuardando(false);
    }
  }

  function abrirEliminacion(ot: OrdenTrabajo) {
    setErrorMsg(null);
    setOtAEliminar(ot);
  }

  function cerrarEliminacion() {
    if (eliminandoId !== null) return;
    setOtAEliminar(null);
    setErrorMsg(null);
  }

  async function confirmarEliminacion() {
    if (!otAEliminar) return;

    setEliminandoId(otAEliminar.id);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/ordenes/${otAEliminar.id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo eliminar la orden de trabajo.');
      }
      setOrdenes((prev) => prev.filter((item) => item.id !== otAEliminar.id));
      setOtAEliminar(null);
      router.refresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al eliminar la orden.');
    } finally {
      setEliminandoId(null);
    }
  }

  return (
    <>
      {errorMsg && !editando && !otAEliminar ? (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-rose-500/40 bg-rose-950/50 px-4 py-3 text-sm text-rose-200"
        >
          {errorMsg}
        </div>
      ) : null}

      <Panel
        title="Listado de OTs"
        description={`${formatInteger(ordenes.length)} ${plural(ordenes.length, 'orden', 'órdenes')} · ${formatNumber(ordenes.reduce((sum, ot) => sum + ot.metros_lineales, 0), 2)} m lineales`}
        className="mt-4"
        bodyClassName="p-0"
      >
        {ordenes.length === 0 ? (
          <EmptyState
            title="No hay OTs para mostrar"
            description={
              hayFiltros
                ? 'Ninguna orden coincide con los filtros aplicados. Probá limpiando los filtros.'
                : 'Todavía no hay órdenes de trabajo cargadas en el sistema.'
            }
            className="border-0 bg-transparent"
            action={
              hayFiltros ? (
                <Link className="btn btn-ghost" href="/admin/ordenes">
                  Limpiar filtros
                </Link>
              ) : (
                <Link className="btn btn-primary" href="/admin/oficina-tecnica/despiece">
                  + Nueva OT
                </Link>
              )
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table min-w-[1120px]">
              <caption className="sr-only">Órdenes de trabajo y su avance</caption>
              <thead>
                <tr>
                  <th scope="col">OT</th>
                  <th scope="col">Cliente / Modelo</th>
                  <th scope="col">Línea</th>
                  <th scope="col">Metros</th>
                  <th scope="col">Avance</th>
                  <th scope="col">Sector actual</th>
                  <th scope="col">Estado</th>
                  <th scope="col">Entrega</th>
                  <th scope="col" className="text-right">
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody>
                {ordenes.map((ot) => {
                  const progreso = ot.progreso?.porcentaje ?? 0;
                  const estaBorrando = eliminandoId === ot.id;
                  return (
                    <tr key={ot.id}>
                      <td className="whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <Link
                            className="font-mono text-sm font-medium text-cian hover:text-cyan-300"
                            href={`/admin/oficina-tecnica/despiece?ot=${ot.id}`}
                          >
                            {ot.numero_ot}
                          </Link>
                          {(ot.alertas_abiertas ?? 0) > 0 ? (
                            <Badge tone="danger">{ot.alertas_abiertas} NC</Badge>
                          ) : null}
                          {ot.estado_general !== 'Finalizado' ? (
                            <Link
                              className="text-slate-500 hover:text-cian"
                              href={`/terminal?ot=${ot.id}`}
                              aria-label={`Abrir terminal para ${ot.numero_ot}`}
                              title="Abrir en terminal"
                            >
                              <TerminalIcon className="h-4 w-4" />
                            </Link>
                          ) : null}
                        </div>
                      </td>
                      <td>
                        <p className="max-w-[200px] truncate text-sm text-white">{ot.cliente}</p>
                        <p className="max-w-[200px] truncate text-xs text-slate-500">
                          {ot.modelo || 'Sin modelo'}
                        </p>
                      </td>
                      <td>
                        <Badge tone={toneForLinea(ot.linea_area)}>{ot.linea_area}</Badge>
                      </td>
                      <td className="font-mono text-sm text-slate-300">
                        {formatMetres(ot.metros_lineales)}
                      </td>
                      <td className="w-44">
                        <div className="flex items-center gap-2">
                          <ProgressBar
                            value={progreso}
                            tone={ot.linea_area === 'Cocinas' ? 'cocinas' : 'placares'}
                            className="w-24"
                          />
                          <span className="font-mono text-xs text-slate-400">
                            {ot.progreso?.sectores_finalizados ?? 0}/{ot.progreso?.sectores_requeridos ?? 0}
                          </span>
                        </div>
                      </td>
                      <td>
                        <span className="text-sm text-slate-300">{currentSector(ot)}</span>
                        {ot.etapa_activa?.operario_nombre ? (
                          <p className="text-xs text-slate-500">{ot.etapa_activa.operario_nombre}</p>
                        ) : null}
                      </td>
                      <td>
                        <Badge tone={toneForEstadoOT(ot.estado_general)} dot>
                          {ot.estado_general}
                        </Badge>
                      </td>
                      <td className="whitespace-nowrap font-mono text-xs text-slate-400">
                        {formatDate(ot.fecha_prometida)}
                      </td>
                      <td className="whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => abrirEdicion(ot)}
                            className="btn btn-ghost px-2.5 py-1 text-xs"
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            disabled={estaBorrando}
                            onClick={() => abrirEliminacion(ot)}
                            className="rounded-lg border border-rose-500/35 bg-rose-950/30 px-2.5 py-1 text-xs font-medium text-rose-200 transition hover:bg-rose-900/50 disabled:opacity-50"
                          >
                            {estaBorrando ? 'Eliminando...' : 'Eliminar'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {editando ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-editar-ot-titulo"
        >
          <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-slate-950 p-6 text-slate-100 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h2 id="modal-editar-ot-titulo" className="text-lg font-semibold text-white">
                  Editar orden · {editando.numero_ot}
                </h2>
                <p className="text-xs text-slate-400">
                  Actualizá los datos generales y los subprocesos especiales de la OT.
                </p>
              </div>
              <button
                type="button"
                onClick={cerrarEdicion}
                className="btn btn-ghost px-2.5 py-1 text-xs"
              >
                Cerrar
              </button>
            </div>

            <form onSubmit={handleGuardarEdicion} className="mt-4 space-y-4">
              {errorMsg ? (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-500/40 bg-rose-950/50 px-3 py-2 text-xs text-rose-200"
                >
                  {errorMsg}
                </div>
              ) : null}

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="label">Cliente *</span>
                  <input
                    type="text"
                    value={cliente}
                    onChange={(e) => setCliente(e.target.value)}
                    className="input mt-1.5"
                    required
                  />
                </label>

                <label className="block">
                  <span className="label">Modelo</span>
                  <input
                    type="text"
                    value={modelo}
                    onChange={(e) => setModelo(e.target.value)}
                    className="input mt-1.5"
                  />
                </label>

                <label className="block">
                  <span className="label">Línea</span>
                  <select
                    value={lineaArea}
                    onChange={(e) => setLineaArea(e.target.value as LineaOT)}
                    className="select mt-1.5"
                  >
                    <option value="Placares">Placares</option>
                    <option value="Cocinas">Cocinas</option>
                  </select>
                </label>

                <label className="block">
                  <span className="label">Metros lineales</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={metrosLineales}
                    onChange={(e) => setMetrosLineales(e.target.value)}
                    className="input mt-1.5"
                  />
                </label>

                <label className="block sm:col-span-2">
                  <span className="label">Fecha prometida</span>
                  <input
                    type="date"
                    value={fechaPrometida}
                    onChange={(e) => setFechaPrometida(e.target.value)}
                    className="input mt-1.5"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-xs">
                <label className="flex items-center gap-2 text-slate-200">
                  <input
                    type="checkbox"
                    checked={requiereVidrio}
                    onChange={(e) => setRequiereVidrio(e.target.checked)}
                  />
                  Requiere vidrio
                </label>
                <label className="flex items-center gap-2 text-slate-200">
                  <input
                    type="checkbox"
                    checked={requiereLustre}
                    onChange={(e) => setRequiereLustre(e.target.checked)}
                  />
                  Requiere lustre
                </label>
                <label className="flex items-center gap-2 text-slate-200">
                  <input
                    type="checkbox"
                    checked={requiereHerreria}
                    onChange={(e) => setRequiereHerreria(e.target.checked)}
                  />
                  Requiere herrería
                </label>
                <label className="flex items-center gap-2 text-slate-200">
                  <input
                    type="checkbox"
                    checked={requiereEspeciales}
                    onChange={(e) => setRequiereEspeciales(e.target.checked)}
                  />
                  Requiere especiales
                </label>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-800 pt-4">
                <button
                  type="button"
                  onClick={cerrarEdicion}
                  disabled={guardando}
                  className="btn btn-ghost"
                >
                  Cancelar
                </button>
                <button type="submit" disabled={guardando} className="btn btn-primary">
                  {guardando ? 'Guardando...' : 'Guardar cambios'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {otAEliminar ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-eliminar-ot-titulo"
          aria-describedby="modal-eliminar-ot-descripcion"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-950 p-6 text-slate-100 shadow-2xl">
            <h2 id="modal-eliminar-ot-titulo" className="text-lg font-semibold text-white">
              Eliminar orden {otAEliminar.numero_ot}
            </h2>
            <p id="modal-eliminar-ot-descripcion" className="mt-2 text-sm text-slate-400">
              Vas a eliminar la OT de <span className="text-slate-200">{otAEliminar.cliente}</span>. Se
              borrarán también sus etapas y registros de tiempo, despiece, herrajes, materiales y no
              conformidades asociadas.
            </p>
            <p className="mt-2 rounded-lg border border-amber-400/25 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
              Las piezas de seguimiento conservan su historial, pero quedan sin OT asociada. Esta
              acción no se puede deshacer.
            </p>

            {errorMsg ? (
              <p
                role="alert"
                className="mt-3 rounded-lg border border-rose-500/40 bg-rose-950/50 px-3 py-2 text-xs text-rose-200"
              >
                {errorMsg}
              </p>
            ) : null}

            <div className="mt-5 flex justify-end gap-2 border-t border-slate-800 pt-4">
              <button
                type="button"
                onClick={cerrarEliminacion}
                disabled={eliminandoId !== null}
                className="btn btn-ghost focus-ring"
                autoFocus
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmarEliminacion}
                disabled={eliminandoId !== null}
                className="btn btn-danger focus-ring"
              >
                {eliminandoId !== null ? 'Eliminando...' : 'Eliminar definitivamente'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}