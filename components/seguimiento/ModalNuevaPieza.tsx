'use client';

import React, { useEffect, useState } from 'react';
import type { Operario, OrdenTrabajo } from '@/types/optiflow';
import { SUBPROCESOS } from '@/lib/seguimiento/estados';
import { fetchJson } from '@/lib/seguimiento/cliente';
import type { ModuloItem, SectorConEtapasItem } from './ModalConfigSectoresEtapas';

export interface PiezaSeguimientoItem {
  id: number;
  otId: number | null;
  numeroOt: string;
  clienteNombre: string;
  moduloId: number | null;
  subproceso: string | null;
  fechaRegistro: string;
  fechaEntrega: string | null;
  tipoPieza: string;
  medidas: string | null;
  color: string | null;
  cantidad: number;
  notas: string | null;
  ordenCorteEnviada: boolean;
  fechaOrdenCorte: string | null;
  encargadoCorteId: number | null;
  sectorActualId: number | null;
  etapaActualId: number | null;
  encargadoSeguimientoId: number | null;
  estadoCompletitud: string;
  nombre_sector: string | null;
  nombre_corto_sector: string | null;
  nombre_etapa: string | null;
  color_etapa: string | null;
  encargado_nombre: string | null;
  encargado_corte_nombre: string | null;
  modulo_nombre: string | null;
  /* --- Módulo Especiales --- */
  lineaArea?: string | null;
  otCliente?: string | null;
  detalles?: string | null;
  especificaciones?: string | null;
  operarioResponsableId?: number | null;
  operario_responsable_nombre?: string | null;
  estadoEspecial?: string;
  fechaReal?: string | null;
  etapasEspeciales?: Record<string, { hecho: boolean; fecha: string | null }> | null;
  /* --- Módulo Lustre --- */
  lustreTerminacion?: string | null;
  lustreAcabado?: string | null;
  lustrePoro?: string | null;
  lustreProducto?: string | null;
  lustreEstado?: string;
  lustreFechaInicio?: string | null;
  lustreFechaFin?: string | null;
  lustreEtapas?: Record<string, { hecho: boolean; fecha: string | null }> | null;
}

interface Props {
  abierto: boolean;
  piezaInicial?: PiezaSeguimientoItem | null;
  ordenes: OrdenTrabajo[];
  sectores: SectorConEtapasItem[];
  operarios: Operario[];
  modulos: ModuloItem[];
  onCerrar: () => void;
  onGuardado: () => Promise<void> | void;
  onAbrirConfig: () => void;
}

const TIPOS_PIEZA_SUGERIDOS = [
  'Puerta mecanizada',
  'Puerta ranurada',
  'Puerta laqueada',
  'Frente cajón',
  'Marco macizo',
  'Cubre campana',
  'Tirador macizo',
  'Puerta de paso',
  'Estante / Lateral especial',
];

const hoyIso = () => new Date().toISOString().slice(0, 10);

export function ModalNuevaPieza({
  abierto,
  piezaInicial,
  ordenes,
  sectores,
  operarios,
  modulos,
  onCerrar,
  onGuardado,
  onAbrirConfig,
}: Props) {
  const [clienteNombre, setClienteNombre] = useState('');
  const [numeroOt, setNumeroOt] = useState('');
  const [moduloId, setModuloId] = useState<string>('');
  const [subproceso, setSubproceso] = useState<string>('Troncal');
  const [fechaRegistro, setFechaRegistro] = useState(hoyIso());
  const [fechaEntrega, setFechaEntrega] = useState('');
  const [tipoPieza, setTipoPieza] = useState('');
  const [medidas, setMedidas] = useState('');
  const [color, setColor] = useState('');
  const [cantidad, setCantidad] = useState(1);
  const [notas, setNotas] = useState('');
  const [ordenCorteEnviada, setOrdenCorteEnviada] = useState(false);
  const [encargadoCorteId, setEncargadoCorteId] = useState<string>('');
  const [sectorActualId, setSectorActualId] = useState<string>('');
  const [etapaActualId, setEtapaActualId] = useState<string>('');
  const [encargadoSeguimientoId, setEncargadoSeguimientoId] = useState<string>('');
  const [estadoCompletitud, setEstadoCompletitud] = useState('Pendiente');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!abierto) return;
    setError(null);
    if (piezaInicial) {
      setClienteNombre(piezaInicial.clienteNombre);
      setNumeroOt(piezaInicial.numeroOt);
      setModuloId(piezaInicial.moduloId ? String(piezaInicial.moduloId) : '');
      setSubproceso(piezaInicial.subproceso ?? 'Troncal');
      setFechaRegistro(piezaInicial.fechaRegistro || hoyIso());
      setFechaEntrega(piezaInicial.fechaEntrega ?? '');
      setTipoPieza(piezaInicial.tipoPieza);
      setMedidas(piezaInicial.medidas ?? '');
      setColor(piezaInicial.color ?? '');
      setCantidad(piezaInicial.cantidad || 1);
      setNotas(piezaInicial.notas ?? '');
      setOrdenCorteEnviada(piezaInicial.ordenCorteEnviada);
      setEncargadoCorteId(piezaInicial.encargadoCorteId ? String(piezaInicial.encargadoCorteId) : '');
      setSectorActualId(piezaInicial.sectorActualId ? String(piezaInicial.sectorActualId) : '');
      setEtapaActualId(piezaInicial.etapaActualId ? String(piezaInicial.etapaActualId) : '');
      setEncargadoSeguimientoId(
        piezaInicial.encargadoSeguimientoId ? String(piezaInicial.encargadoSeguimientoId) : '',
      );
      setEstadoCompletitud(piezaInicial.estadoCompletitud || 'Pendiente');
    } else {
      setClienteNombre('');
      setNumeroOt('');
      setModuloId('');
      setSubproceso('Troncal');
      setFechaRegistro(hoyIso());
      setFechaEntrega('');
      setTipoPieza('');
      setMedidas('');
      setColor('');
      setCantidad(1);
      setNotas('');
      setOrdenCorteEnviada(false);
      setEncargadoCorteId('');
      const primerSector = sectores.find((s) => s.activo);
      setSectorActualId(primerSector ? String(primerSector.id) : '');
      setEtapaActualId(primerSector?.etapas[0] ? String(primerSector.etapas[0].id) : '');
      setEncargadoSeguimientoId('');
      setEstadoCompletitud('Pendiente');
    }
  }, [abierto, piezaInicial, sectores]);

  if (!abierto) return null;

  const sectorSeleccionado = sectores.find((s) => String(s.id) === sectorActualId);
  const etapasDisponibles = sectorSeleccionado?.etapas ?? [];

  function handleSeleccionOt(valorOt: string) {
    setNumeroOt(valorOt);
    const match = ordenes.find(
      (o) => o.numero_ot.toLowerCase() === valorOt.trim().toLowerCase(),
    );
    if (match) {
      if (!clienteNombre) setClienteNombre(match.cliente);
      if (!fechaEntrega && match.fecha_prometida) setFechaEntrega(match.fecha_prometida);
    }
  }

  function handleCambioSector(nuevoSectorId: string) {
    setSectorActualId(nuevoSectorId);
    const sec = sectores.find((s) => String(s.id) === nuevoSectorId);
    setEtapaActualId(sec?.etapas[0] ? String(sec.etapas[0].id) : '');
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!clienteNombre.trim() || !numeroOt.trim() || !tipoPieza.trim()) {
      setError('Completá Nombre de Cliente, N° de OT y Tipo de Pieza.');
      return;
    }

    setGuardando(true);
    setError(null);

    const payload = {
      cliente_nombre: clienteNombre.trim(),
      numero_ot: numeroOt.trim(),
      modulo_id: moduloId ? Number(moduloId) : null,
      subproceso,
      fecha_registro: fechaRegistro,
      fecha_entrega: fechaEntrega || null,
      tipo_pieza: tipoPieza.trim(),
      medidas: medidas.trim() || null,
      color: color.trim() || null,
      cantidad: Math.max(1, Number(cantidad) || 1),
      notas: notas.trim() || null,
      orden_corte_enviada: ordenCorteEnviada,
      encargado_corte_id: encargadoCorteId ? Number(encargadoCorteId) : null,
      sector_actual_id: sectorActualId ? Number(sectorActualId) : null,
      etapa_actual_id: etapaActualId ? Number(etapaActualId) : null,
      encargado_seguimiento_id: encargadoSeguimientoId ? Number(encargadoSeguimientoId) : null,
      estado_completitud: estadoCompletitud,
    };

    try {
      const url = piezaInicial
        ? `/api/seguimiento-piezas/${piezaInicial.id}`
        : '/api/seguimiento-piezas';
      const method = piezaInicial ? 'PATCH' : 'POST';
      await fetchJson(url, {
        method,
        body: JSON.stringify(payload),
      });
      await onGuardado();
      onCerrar();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al guardar pieza.');
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-modal-pieza"
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 text-zinc-100 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4">
          <div>
            <h2 id="titulo-modal-pieza" className="text-lg font-semibold">
              {piezaInicial ? `Editar Pieza · OT ${piezaInicial.numeroOt}` : 'Nueva Pieza en Seguimiento'}
            </h2>
            <p className="text-xs text-zinc-400">
              Control de trazabilidad, orden de corte, sector, etapa y completitud de orden
            </p>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-300 hover:bg-zinc-800"
          >
            Cerrar
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 space-y-4 overflow-y-auto p-6">
          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-950/50 px-4 py-2.5 text-xs text-rose-200">
              {error}
            </div>
          )}

          {/* Bloque 1: Orden y fechas */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">N° de OT *</label>
              <input
                type="text"
                list="lista-ots-sugeridas"
                value={numeroOt}
                onChange={(e) => handleSeleccionOt(e.target.value)}
                placeholder="Ej. OT-1720"
                className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100"
                required
              />
              <datalist id="lista-ots-sugeridas">
                {ordenes.map((o) => (
                  <option key={o.id} value={o.numero_ot}>
                    {o.cliente} — {o.modelo ?? o.linea_area}
                  </option>
                ))}
              </datalist>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">Nombre de Cliente *</label>
              <input
                type="text"
                value={clienteNombre}
                onChange={(e) => setClienteNombre(e.target.value)}
                placeholder="Nombre del cliente"
                className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">Fecha de registro</label>
              <input
                type="date"
                value={fechaRegistro}
                onChange={(e) => setFechaRegistro(e.target.value)}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">Fecha de entrega</label>
              <input
                type="date"
                value={fechaEntrega}
                onChange={(e) => setFechaEntrega(e.target.value)}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100"
              />
            </div>
          </div>

          {/* Bloque 2: Pieza */}
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-zinc-300">Tipo de pieza *</label>
              <input
                type="text"
                list="lista-tipos-pieza"
                value={tipoPieza}
                onChange={(e) => setTipoPieza(e.target.value)}
                placeholder="Ej. Puerta mecanizada, Marco macizo, Cubre campana..."
                className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100"
                required
              />
              <datalist id="lista-tipos-pieza">
                {TIPOS_PIEZA_SUGERIDOS.map((t) => (
                  <option key={t} value={t} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">Cantidad *</label>
              <input
                type="number"
                min={1}
                value={cantidad}
                onChange={(e) => setCantidad(Math.max(1, Number(e.target.value) || 1))}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">Medidas</label>
              <input
                type="text"
                value={medidas}
                onChange={(e) => setMedidas(e.target.value)}
                placeholder="Ej. 2100 x 600 x 18 mm"
                className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">Color / Terminación</label>
              <input
                type="text"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                placeholder="Ej. Blanco Laca Mate"
                className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">Módulo vinculado</label>
              <select
                value={moduloId}
                onChange={(e) => setModuloId(e.target.value)}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100"
              >
                <option value="">— Sin módulo específico —</option>
                {modulos.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nombre}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">Subproceso</label>
              <select
                value={subproceso}
                onChange={(e) => setSubproceso(e.target.value)}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100"
              >
                {SUBPROCESOS.map((sub) => (
                  <option key={sub} value={sub}>
                    {sub === 'Troncal' ? 'Troncal (flujo principal)' : sub}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-[11px] text-zinc-500">
                Permite separar piezas que van a Vidrio, Lustre, Herrería, Especiales o Mecanizado.
              </p>
            </div>
          </div>

          {/* Orden al Encargado de Corte */}
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-zinc-100">
                <input
                  type="checkbox"
                  checked={ordenCorteEnviada}
                  onChange={(e) => setOrdenCorteEnviada(e.target.checked)}
                  className="h-4 w-4 rounded border-zinc-600 accent-amber-500"
                />
                Orden dada al Encargado de Corte para mandar a cortar la pieza
              </label>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                  ordenCorteEnviada
                    ? 'bg-emerald-500/15 text-emerald-300'
                    : 'bg-amber-500/15 text-amber-300'
                }`}
              >
                {ordenCorteEnviada ? 'Corte notificado' : 'Pendiente de orden a corte'}
              </span>
            </div>

            {ordenCorteEnviada && (
              <div className="mt-3">
                <label className="mb-1 block text-xs text-zinc-400">Encargado de Corte asignado</label>
                <select
                  value={encargadoCorteId}
                  onChange={(e) => setEncargadoCorteId(e.target.value)}
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
                >
                  <option value="">Seleccionar encargado de corte...</option>
                  {operarios.map((op) => (
                    <option key={op.id} value={op.id}>
                      {op.nombre}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Sector, Etapa, Encargado y Estado de Completitud */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-medium text-zinc-300">Sector actual</label>
                <button
                  type="button"
                  onClick={onAbrirConfig}
                  className="text-[11px] text-amber-400 hover:underline"
                >
                  + Gestionar sectores
                </button>
              </div>
              <select
                value={sectorActualId}
                onChange={(e) => handleCambioSector(e.target.value)}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100"
              >
                <option value="">Seleccionar sector...</option>
                {sectores.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nombreSector}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">Etapa en el sector</label>
              <select
                value={etapaActualId}
                onChange={(e) => setEtapaActualId(e.target.value)}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100"
              >
                <option value="">Sin etapa definida</option>
                {etapasDisponibles.map((et) => (
                  <option key={et.id} value={et.id}>
                    {et.nombreEtapa}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">Encargado de seguimiento</label>
              <select
                value={encargadoSeguimientoId}
                onChange={(e) => setEncargadoSeguimientoId(e.target.value)}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100"
              >
                <option value="">Asignar encargado...</option>
                {operarios.map((op) => (
                  <option key={op.id} value={op.id}>
                    {op.nombre}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">Estado de completitud</label>
              <select
                value={estadoCompletitud}
                onChange={(e) => setEstadoCompletitud(e.target.value)}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100"
              >
                <option value="Pendiente">Pendiente</option>
                <option value="En Ruta">En Ruta / En Sector</option>
                <option value="Listo">Listo para Mueble Completo</option>
                <option value="Reproceso">Reproceso / Observado</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-300">Notas / Observaciones</label>
            <textarea
              rows={2}
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
              placeholder="Ej. Verificar ranura antes de Lustre, lleva tiradores macizos aparte..."
              className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-zinc-800 pt-4">
            <button
              type="button"
              onClick={onCerrar}
              className="rounded-lg border border-zinc-700 px-4 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-900"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardando}
              className="rounded-lg bg-amber-500 px-5 py-2 text-xs font-semibold text-zinc-950 hover:bg-amber-400 disabled:opacity-50"
            >
              {guardando ? 'Guardando...' : piezaInicial ? 'Guardar cambios' : '+ Agregar pieza'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}