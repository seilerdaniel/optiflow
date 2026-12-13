'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { Operario, OrdenTrabajo } from '@/types/optiflow';
import {
    ModalConfigSectoresEtapas,
    type ModuloItem,
    type SectorConEtapasItem,
} from './ModalConfigSectoresEtapas';
import { ModalNuevaPieza, type PiezaSeguimientoItem } from './ModalNuevaPieza';
import { ModalHistorialPieza } from './ModalHistorialPieza';
import { EspecialesTab } from './EspecialesTab';
import { LustreTab } from './LustreTab';
import { SUBPROCESOS, esSectorCritico, esSubprocesoCritico } from '@/lib/seguimiento/estados';
import { ErrorAutorizacion, fetchJson } from '@/lib/seguimiento/cliente';

function describirError(error: unknown): string {
    if (error instanceof ErrorAutorizacion) {
        return error.status === 401
            ? 'Tu sesión venció. Volvé a iniciar sesión para continuar.'
            : 'Tu rol no tiene permisos para gestionar el seguimiento de piezas.';
    }
    return error instanceof Error ? error.message : 'No se pudo completar la operación.';
}

/** Días calendario hasta una fecha YYYY-MM-DD (negativo = vencida). */
function diasHasta(fecha: string | null): number | null {
    if (!fecha) return null;
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(fecha);
    if (!match) return null;
    const objetivo = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    const hoy = new Date();
    const base = Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
    return Math.round((objetivo - base) / 86_400_000);
}

interface Props {
    piezasIniciales: PiezaSeguimientoItem[];
    sectoresIniciales: SectorConEtapasItem[];
    operariosIniciales: Operario[];
    modulosIniciales: ModuloItem[];
    ordenesIniciales: OrdenTrabajo[];
}

type VistaActiva = 'tabla' | 'kanban' | 'ordenes' | 'especiales' | 'lustre';

export function SeguimientoWorkspace({
    piezasIniciales,
    sectoresIniciales,
    operariosIniciales,
    modulosIniciales,
    ordenesIniciales,
}: Props) {
    const [piezas, setPiezas] = useState<PiezaSeguimientoItem[]>(piezasIniciales);
    const [sectores, setSectores] = useState<SectorConEtapasItem[]>(sectoresIniciales);
    const [operarios, setOperarios] = useState<Operario[]>(operariosIniciales);
    const [modulos, setModulos] = useState<ModuloItem[]>(modulosIniciales);
    const [ordenes] = useState<OrdenTrabajo[]>(ordenesIniciales);

    const [vista, setVista] = useState<VistaActiva>('tabla');
    const [busqueda, setBusqueda] = useState('');
    const [filtroSector, setFiltroSector] = useState('');
    const [filtroEncargado, setFiltroEncargado] = useState('');
    const [filtroSubproceso, setFiltroSubproceso] = useState('');
    const [filtroCorte, setFiltroCorte] = useState<'todos' | 'enviada' | 'pendiente'>('todos');

    const [modalPiezaAbierto, setModalPiezaAbierto] = useState(false);
    const [piezaEditando, setPiezaEditando] = useState<PiezaSeguimientoItem | null>(null);
    const [piezaHistorialId, setPiezaHistorialId] = useState<number | null>(null);
    const [configAbierta, setConfigAbierta] = useState(false);
    const [errorGlobal, setErrorGlobal] = useState<string | null>(null);

    // Permite llegar directo a la pestaña Especiales desde el Centro de Encargados.
    useEffect(() => {
        const tab = new URLSearchParams(window.location.search).get('tab');
        if (
            tab === 'especiales' ||
            tab === 'lustre' ||
            tab === 'ordenes' ||
            tab === 'kanban' ||
            tab === 'tabla'
        ) {
            setVista(tab);
        }
    }, []);

    const refrescarTodo = useCallback(async () => {
        try {
            const [piezasData, secData, modData, opeData] = await Promise.all([
                fetchJson<{ piezas?: PiezaSeguimientoItem[] }>('/api/seguimiento-piezas'),
                fetchJson<{ sectores?: SectorConEtapasItem[] }>('/api/sectores-config'),
                fetchJson<{ modulos?: ModuloItem[] }>('/api/modulos-produccion'),
                fetchJson<{ operarios?: Operario[] }>('/api/operarios'),
            ]);
            setPiezas(piezasData.piezas ?? []);
            setSectores(secData.sectores ?? []);
            setModulos(modData.modulos ?? []);
            setOperarios(opeData.operarios ?? []);
            setErrorGlobal(null);
        } catch (error) {
            setErrorGlobal(describirError(error));
        }
    }, []);

    const piezasFiltradas = useMemo(() => {
        return piezas.filter((p) => {
            if (filtroSector && String(p.sectorActualId ?? '') !== filtroSector) return false;
            if (filtroEncargado && String(p.encargadoSeguimientoId ?? '') !== filtroEncargado) return false;
            if (filtroSubproceso && (p.subproceso ?? 'Troncal') !== filtroSubproceso) return false;
            if (filtroCorte === 'enviada' && !p.ordenCorteEnviada) return false;
            if (filtroCorte === 'pendiente' && p.ordenCorteEnviada) return false;
            if (busqueda.trim()) {
                const q = busqueda.trim().toLowerCase();
                const texto = `${p.numeroOt} ${p.clienteNombre} ${p.tipoPieza} ${p.color ?? ''} ${p.medidas ?? ''}`.toLowerCase();
                if (!texto.includes(q)) return false;
            }
            return true;
        });
    }, [piezas, filtroSector, filtroEncargado, filtroSubproceso, filtroCorte, busqueda]);

    // Agrupación por N° de OT para medir completitud del mueble/orden
    const gruposPorOt = useMemo(() => {
        const mapa = new Map<
            string,
            {
                numeroOt: string;
                clienteNombre: string;
                fechaEntrega: string | null;
                piezas: PiezaSeguimientoItem[];
                listas: number;
                pendientesCorte: number;
                criticas: number;
                vencidas: number;
                proximas: number;
                porcentaje: number;
            }
        >();

        for (const p of piezasFiltradas) {
            const key = p.numeroOt.toUpperCase();
            const curr = mapa.get(key) ?? {
                numeroOt: p.numeroOt,
                clienteNombre: p.clienteNombre,
                fechaEntrega: p.fechaEntrega,
                piezas: [],
                listas: 0,
                pendientesCorte: 0,
                criticas: 0,
                vencidas: 0,
                proximas: 0,
                porcentaje: 0,
            };
            curr.piezas.push(p);
            if (p.estadoCompletitud === 'Listo') curr.listas += 1;
            if (!p.ordenCorteEnviada) curr.pendientesCorte += 1;
            if (esSectorCritico(p.nombre_sector) || esSubprocesoCritico(p.subproceso)) {
                curr.criticas += 1;
            }

            const dias = diasHasta(p.fechaEntrega);
            if (dias !== null) {
                if (dias < 0) curr.vencidas += 1;
                else if (dias <= 3) curr.proximas += 1;
            }

            curr.porcentaje = Math.round((curr.listas / curr.piezas.length) * 100);
            if (p.fechaEntrega && (!curr.fechaEntrega || p.fechaEntrega < curr.fechaEntrega)) {
                curr.fechaEntrega = p.fechaEntrega;
            }
            mapa.set(key, curr);
        }

        return Array.from(mapa.values());
    }, [piezasFiltradas]);

    async function patchRapido(piezaId: number, body: Record<string, unknown>) {
        try {
            await fetchJson(`/api/seguimiento-piezas/${piezaId}`, {
                method: 'PATCH',
                body: JSON.stringify(body),
            });
            await refrescarTodo();
            setErrorGlobal(null);
        } catch (error) {
            setErrorGlobal(describirError(error));
        }
    }

    async function borrarPieza(pieza: PiezaSeguimientoItem) {
        const confirmado = window.confirm(
            `¿Archivar la pieza "${pieza.tipoPieza}" de la OT ${pieza.numeroOt}?\n\n` +
                'La pieza deja de mostrarse en la lista, pero se conserva todo su historial de trazabilidad.',
        );
        if (!confirmado) return;

        try {
            await fetchJson(`/api/seguimiento-piezas/${pieza.id}`, { method: 'DELETE' });
            await refrescarTodo();
            setErrorGlobal(null);
        } catch (error) {
            setErrorGlobal(describirError(error));
        }
    }

    const totalPendientesCorte = piezas.filter((p) => !p.ordenCorteEnviada).length;
    const totalListas = piezas.filter((p) => p.estadoCompletitud === 'Listo').length;
    const otsCompletas = gruposPorOt.filter((g) => g.porcentaje === 100).length;

    return (
        <div className="space-y-6">
            {errorGlobal ? (
                <div
                    role="alert"
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-950/50 px-4 py-3 text-sm text-rose-100"
                >
                    <span>{errorGlobal}</span>
                    <div className="flex gap-2">
                        <a
                            href="/login?siguiente=/admin/seguimiento-piezas"
                            className="rounded-lg border border-rose-300/30 px-3 py-1.5 text-xs font-medium hover:bg-rose-300/10"
                        >
                            Iniciar sesión
                        </a>
                        <button
                            type="button"
                            onClick={() => setErrorGlobal(null)}
                            className="rounded-lg border border-rose-300/30 px-3 py-1.5 text-xs font-medium hover:bg-rose-300/10"
                        >
                            Cerrar
                        </button>
                    </div>
                </div>
            ) : null}

            {/* Encabezado y acciones principales */}
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-zinc-100">
                        Seguimiento de Piezas y Completitud de OTs
                    </h1>
                    <p className="text-sm text-zinc-400">
                        Trazabilidad por sector, orden de corte y control para que los muebles salgan completos
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                    <a
                        href="/admin/centro-encargado"
                        className="rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
                    >
                        Centro de Encargados
                    </a>
                    <button
                        type="button"
                        onClick={() => setConfigAbierta(true)}
                        className="rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
                    >
                        Sectores, Etapas y Módulos
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            setPiezaEditando(null);
                            setModalPiezaAbierto(true);
                        }}
                        className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-zinc-950 shadow-sm hover:bg-amber-400"
                    >
                        + Nueva Pieza
                    </button>
                </div>
            </div>

            {/* KPIs */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
                    <p className="text-xs text-zinc-400">Piezas en seguimiento</p>
                    <p className="mt-1 text-2xl font-bold text-zinc-100">{piezas.length}</p>
                </div>
                <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
                    <p className="text-xs text-zinc-400">Pendientes de orden a Corte</p>
                    <p className="mt-1 text-2xl font-bold text-amber-400">{totalPendientesCorte}</p>
                </div>
                <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
                    <p className="text-xs text-zinc-400">Piezas listas (OK)</p>
                    <p className="mt-1 text-2xl font-bold text-emerald-400">{totalListas}</p>
                </div>
                <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
                    <p className="text-xs text-zinc-400">OTs 100% completas</p>
                    <p className="mt-1 text-2xl font-bold text-sky-400">
                        {otsCompletas} / {gruposPorOt.length}
                    </p>
                </div>
            </div>

            {/* Barra de filtros y selector de vistas */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-900/50 p-3">
                <div className="flex flex-wrap items-center gap-2">
                    <input
                        type="search"
                        value={busqueda}
                        onChange={(e) => setBusqueda(e.target.value)}
                        placeholder="Buscar OT, cliente, pieza, color..."
                        className="w-56 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-100"
                    />
                    <select
                        value={filtroSector}
                        onChange={(e) => setFiltroSector(e.target.value)}
                        className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100"
                    >
                        <option value="">Todos los sectores</option>
                        {sectores.map((s) => (
                            <option key={s.id} value={s.id}>
                                {s.nombreSector}
                            </option>
                        ))}
                    </select>
                    <select
                        value={filtroEncargado}
                        onChange={(e) => setFiltroEncargado(e.target.value)}
                        className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100"
                    >
                        <option value="">Todos los encargados</option>
                        {operarios.map((o) => (
                            <option key={o.id} value={o.id}>
                                {o.nombre}
                            </option>
                        ))}
                    </select>
                    <select
                        value={filtroSubproceso}
                        onChange={(e) => setFiltroSubproceso(e.target.value)}
                        className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100"
                    >
                        <option value="">Todos los subprocesos</option>
                        {SUBPROCESOS.map((sub) => (
                            <option key={sub} value={sub}>
                                {sub}
                            </option>
                        ))}
                    </select>
                    <select
                        value={filtroCorte}
                        onChange={(e) => setFiltroCorte(e.target.value as typeof filtroCorte)}
                        className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100"
                    >
                        <option value="todos">Orden a Corte: Todos</option>
                        <option value="enviada">Orden a Corte: Enviada</option>
                        <option value="pendiente">Orden a Corte: Pendiente</option>
                    </select>
                </div>

                <div className="flex rounded-lg border border-zinc-800 bg-zinc-950 p-1">
                    {(
                        [
                            { id: 'tabla', label: 'Tabla' },
                            { id: 'kanban', label: 'Kanban Sectores' },
                            { id: 'ordenes', label: 'Completitud por OT' },
                            { id: 'especiales', label: 'Especiales' },
                            { id: 'lustre', label: 'Lustre' },
                        ] as const
                    ).map((v) => (
                        <button
                            key={v.id}
                            type="button"
                            onClick={() => setVista(v.id)}
                            className={`rounded-md px-3 py-1 text-xs font-medium transition ${vista === v.id
                                    ? 'bg-zinc-800 text-amber-400'
                                    : 'text-zinc-400 hover:text-zinc-200'
                                }`}
                        >
                            {v.label}
                        </button>
                    ))}
                </div>
            </div>

            {/* VISTA 1: TABLA */}
            {vista === 'tabla' && (
                <div className="overflow-x-auto rounded-xl border border-zinc-800 bg-zinc-950">
                    <table className="w-full text-left text-xs">
                        <thead className="border-b border-zinc-800 bg-zinc-900/70 text-[11px] uppercase tracking-wider text-zinc-400">
                            <tr>
                                <th className="px-3.5 py-3">OT / Cliente</th>
                                <th className="px-3.5 py-3">Pieza / Medidas / Color</th>
                                <th className="px-3.5 py-3">Cant.</th>
                                <th className="px-3.5 py-3">Orden Corte</th>
                                <th className="px-3.5 py-3">Sector Actual</th>
                                <th className="px-3.5 py-3">Encargado</th>
                                <th className="px-3.5 py-3">Entrega</th>
                                <th className="px-3.5 py-3 text-right">Acciones</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-800/70">
                            {piezasFiltradas.length === 0 ? (
                                <tr>
                                    <td colSpan={8} className="px-4 py-10 text-center text-zinc-500">
                                        No hay piezas registradas con los filtros actuales. Usá el botón &ldquo;+ Nueva Pieza&rdquo; para cargar una.
                                    </td>
                                </tr>
                            ) : (
                                piezasFiltradas.map((p) => {
                                    const secActual = sectores.find((s) => s.id === p.sectorActualId);
                                    return (
                                        <tr key={p.id} className="hover:bg-zinc-900/40">
                                            <td className="px-3.5 py-3">
                                                <div className="font-semibold text-zinc-100">{p.numeroOt}</div>
                                                <div className="text-zinc-400">{p.clienteNombre}</div>
                                            </td>
                                            <td className="px-3.5 py-3">
                                                <div className="font-medium text-zinc-100">{p.tipoPieza}</div>
                                                <div className="text-zinc-400">
                                                    {[p.medidas, p.color].filter(Boolean).join(' · ') || '—'}
                                                </div>
                                                <div className="mt-1 flex flex-wrap items-center gap-1">
                                                    {p.subproceso ? (
                                                        <span
                                                            className={`inline-block rounded px-1.5 py-0.5 text-[10px] ${
                                                                esSubprocesoCritico(p.subproceso)
                                                                    ? 'bg-rose-500/15 text-rose-200'
                                                                    : 'bg-sky-500/15 text-sky-200'
                                                            }`}
                                                        >
                                                            {p.subproceso}
                                                        </span>
                                                    ) : null}
                                                    {p.nombre_etapa && (
                                                        <span className="inline-block rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-300">
                                                            Etapa: {p.nombre_etapa}
                                                        </span>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="px-3.5 py-3 font-mono text-zinc-200">{p.cantidad}</td>
                                            <td className="px-3.5 py-3">
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        patchRapido(p.id, { orden_corte_enviada: !p.ordenCorteEnviada })
                                                    }
                                                    className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${p.ordenCorteEnviada
                                                            ? 'bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                                                            : 'bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
                                                        }`}
                                                >
                                                    {p.ordenCorteEnviada ? 'Corte OK' : 'Dar orden'}
                                                </button>
                                            </td>
                                            <td className="px-3.5 py-3">
                                                <select
                                                    value={p.sectorActualId ?? ''}
                                                    onChange={(e) => {
                                                        const nuevoSecId = e.target.value ? Number(e.target.value) : null;
                                                        const secObj = sectores.find((s) => s.id === nuevoSecId);
                                                        patchRapido(p.id, {
                                                            sector_actual_id: nuevoSecId,
                                                            etapa_actual_id: secObj?.etapas[0]?.id ?? null,
                                                        });
                                                    }}
                                                    className="rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1 text-xs text-zinc-100"
                                                >
                                                    <option value="">Sin sector</option>
                                                    {sectores.map((s) => (
                                                        <option key={s.id} value={s.id}>
                                                            {s.nombreSector}
                                                        </option>
                                                    ))}
                                                </select>
                                                {secActual && secActual.etapas.length > 0 && (
                                                    <select
                                                        value={p.etapaActualId ?? ''}
                                                        onChange={(e) =>
                                                            patchRapido(p.id, {
                                                                etapa_actual_id: e.target.value ? Number(e.target.value) : null,
                                                            })
                                                        }
                                                        className="mt-1 block rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1 text-[11px] text-zinc-300"
                                                    >
                                                        <option value="">Etapa...</option>
                                                        {secActual.etapas.map((et) => (
                                                            <option key={et.id} value={et.id}>
                                                                {et.nombreEtapa}
                                                            </option>
                                                        ))}
                                                    </select>
                                                )}
                                            </td>
                                            <td className="px-3.5 py-3">
                                                <select
                                                    value={p.encargadoSeguimientoId ?? ''}
                                                    onChange={(e) =>
                                                        patchRapido(p.id, {
                                                            encargado_seguimiento_id: e.target.value
                                                                ? Number(e.target.value)
                                                                : null,
                                                        })
                                                    }
                                                    className="rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1 text-xs text-zinc-100"
                                                >
                                                    <option value="">Sin asignar</option>
                                                    {operarios.map((op) => (
                                                        <option key={op.id} value={op.id}>
                                                            {op.nombre}
                                                        </option>
                                                    ))}
                                                </select>
                                            </td>
                                            <td className="px-3.5 py-3 text-zinc-300">{p.fechaEntrega || '—'}</td>
                                            <td className="px-3.5 py-3 text-right">
                                                <div className="inline-flex gap-1.5">
                                                    <button
                                                        type="button"
                                                        onClick={() => setPiezaHistorialId(p.id)}
                                                        className="rounded-lg border border-zinc-700 px-2.5 py-1 text-xs text-zinc-200 hover:bg-zinc-800"
                                                    >
                                                        Historial
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setPiezaEditando(p);
                                                            setModalPiezaAbierto(true);
                                                        }}
                                                        className="rounded-lg border border-zinc-700 px-2.5 py-1 text-xs text-zinc-200 hover:bg-zinc-800"
                                                    >
                                                        Editar
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => borrarPieza(p)}
                                                        className="rounded-lg border border-rose-500/30 px-2.5 py-1 text-xs text-rose-300 hover:bg-rose-950/50"
                                                    >
                                                        Archivar
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            )}

            {/* VISTA 2: KANBAN POR SECTOR */}
            {vista === 'kanban' && (
                <div className="flex gap-4 overflow-x-auto pb-3">
                    {sectores
                        .filter((s) => s.activo)
                        .map((sec) => {
                            const tarjetas = piezasFiltradas.filter((p) => p.sectorActualId === sec.id);
                            return (
                                <div
                                    key={sec.id}
                                    className="flex w-72 shrink-0 flex-col rounded-xl border border-zinc-800 bg-zinc-900/50"
                                >
                                    <div className="flex items-center justify-between border-b border-zinc-800 px-3.5 py-2.5">
                                        <span className="text-xs font-semibold text-zinc-100">{sec.nombreSector}</span>
                                        <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-[11px] font-mono text-zinc-300">
                                            {tarjetas.length}
                                        </span>
                                    </div>
                                    <div className="space-y-2.5 p-3">
                                        {tarjetas.map((p) => (
                                            <div
                                                key={p.id}
                                                className="space-y-2 rounded-lg border border-zinc-800 bg-zinc-950 p-3"
                                            >
                                                <div className="flex items-center justify-between">
                                                    <span className="text-xs font-bold text-amber-400">{p.numeroOt}</span>
                                                    <span className="text-[11px] text-zinc-400">Cant: {p.cantidad}</span>
                                                </div>
                                                <div className="text-xs font-medium text-zinc-100">{p.tipoPieza}</div>
                                                <div className="text-[11px] text-zinc-400">{p.clienteNombre}</div>
                                                <div className="flex flex-wrap items-center gap-1">
                                                    {p.subproceso ? (
                                                        <span
                                                            className={`inline-block rounded px-1.5 py-0.5 text-[10px] ${
                                                                esSubprocesoCritico(p.subproceso)
                                                                    ? 'bg-rose-500/15 text-rose-200'
                                                                    : 'bg-sky-500/15 text-sky-200'
                                                            }`}
                                                        >
                                                            {p.subproceso}
                                                        </span>
                                                    ) : null}
                                                    {p.nombre_etapa && (
                                                        <span className="inline-block rounded bg-zinc-900 px-2 py-0.5 text-[10px] text-sky-300">
                                                            {p.nombre_etapa}
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="flex items-center justify-between gap-2 border-t border-zinc-800/80 pt-2 text-[11px]">
                                                    <span className="truncate text-zinc-400">
                                                        {p.encargado_nombre ?? 'Sin encargado'}
                                                    </span>
                                                    <div className="flex shrink-0 gap-2">
                                                        <button
                                                            type="button"
                                                            onClick={() => setPiezaHistorialId(p.id)}
                                                            className="text-zinc-300 hover:underline"
                                                        >
                                                            Historial
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setPiezaEditando(p);
                                                                setModalPiezaAbierto(true);
                                                            }}
                                                            className="text-amber-400 hover:underline"
                                                        >
                                                            Mover / Editar
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            );
                        })}
                </div>
            )}

            {/* VISTA 3: COMPLETITUD POR ORDEN DE TRABAJO (MUEBLE COMPLETO) */}
            {vista === 'ordenes' && (
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {gruposPorOt.map((g) => {
                        const completa = g.porcentaje === 100;
                        return (
                            <div
                                key={g.numeroOt}
                                className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-900/60 p-4"
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <div>
                                        <div className="flex items-center gap-2">
                                            <span className="text-sm font-bold text-zinc-100">{g.numeroOt}</span>
                                            <span
                                                className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${completa
                                                        ? 'bg-emerald-500/15 text-emerald-300'
                                                        : 'bg-amber-500/15 text-amber-300'
                                                    }`}
                                            >
                                                {completa ? 'Completa para salir' : 'Pendiente piezas'}
                                            </span>
                                        </div>
                                        <p className="text-xs text-zinc-400">{g.clienteNombre}</p>
                                    </div>
                                    <span className="text-sm font-bold font-mono text-zinc-200">{g.porcentaje}%</span>
                                </div>

                                <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
                                    <div
                                        className={`h-full transition-all ${completa ? 'bg-emerald-500' : 'bg-amber-500'
                                            }`}
                                        style={{ width: `${g.porcentaje}%` }}
                                    />
                                </div>

                                <div className="flex justify-between text-[11px] text-zinc-400">
                                    <span>
                                        Listas: {g.listas}/{g.piezas.length} piezas
                                    </span>
                                    <span>Entrega: {g.fechaEntrega || 'Sin fecha'}</span>
                                </div>

                                {g.pendientesCorte > 0 || g.criticas > 0 || g.vencidas > 0 || g.proximas > 0 ? (
                                    <div className="flex flex-wrap gap-1.5 text-[10px]">
                                        {g.pendientesCorte > 0 ? (
                                            <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-amber-200">
                                                {g.pendientesCorte} sin orden de corte
                                            </span>
                                        ) : null}
                                        {g.criticas > 0 ? (
                                            <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-rose-200">
                                                {g.criticas} en sector crítico
                                            </span>
                                        ) : null}
                                        {g.vencidas > 0 ? (
                                            <span className="rounded-full bg-rose-600/25 px-2 py-0.5 text-rose-100">
                                                {g.vencidas} con entrega vencida
                                            </span>
                                        ) : null}
                                        {g.proximas > 0 ? (
                                            <span className="rounded-full bg-orange-500/15 px-2 py-0.5 text-orange-200">
                                                {g.proximas} entrega en ≤ 3 días
                                            </span>
                                        ) : null}
                                    </div>
                                ) : (
                                    <p className="rounded-lg bg-emerald-500/5 px-2.5 py-1.5 text-[10px] text-emerald-200">
                                        Sin alertas de completitud para esta OT.
                                    </p>
                                )}

                                <ul className="space-y-1 border-t border-zinc-800/80 pt-2.5 text-xs">
                                    {g.piezas.map((p) => (
                                        <li key={p.id} className="flex items-center justify-between gap-2">
                                            <span className="min-w-0 truncate text-zinc-200">
                                                {p.cantidad}x {p.tipoPieza}
                                                {p.subproceso ? (
                                                    <span className="ml-1 text-[10px] text-sky-300">
                                                        · {p.subproceso}
                                                    </span>
                                                ) : null}
                                            </span>
                                            <span className="flex shrink-0 items-center gap-1 text-[11px]">
                                                {!p.ordenCorteEnviada ? (
                                                    <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-300">
                                                        Sin corte
                                                    </span>
                                                ) : null}
                                                {esSectorCritico(p.nombre_sector) ||
                                                esSubprocesoCritico(p.subproceso) ? (
                                                    <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-rose-200">
                                                        Crítico
                                                    </span>
                                                ) : null}
                                                <span className="text-zinc-400">
                                                    {p.nombre_corto_sector ?? p.nombre_sector ?? 'Sin sector'}
                                                </span>
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* VISTA 4: MÓDULO ESPECIALES */}
            {vista === 'especiales' && (
                <EspecialesTab
                    piezas={piezas.filter((p) => p.subproceso === 'Especiales')}
                    operarios={operarios}
                    ordenes={ordenes}
                    onRefrescar={refrescarTodo}
                />
            )}

            {/* VISTA 5: MÓDULO LUSTRE */}
            {vista === 'lustre' && (
                <LustreTab
                    piezas={piezas.filter((p) => p.subproceso === 'Lustre')}
                    operarios={operarios}
                    ordenes={ordenes}
                    onRefrescar={refrescarTodo}
                />
            )}

            <ModalHistorialPieza
                abierto={piezaHistorialId !== null}
                piezaId={piezaHistorialId}
                onCerrar={() => setPiezaHistorialId(null)}
            />

            <ModalNuevaPieza
                abierto={modalPiezaAbierto}
                piezaInicial={piezaEditando}
                ordenes={ordenes}
                sectores={sectores}
                operarios={operarios}
                modulos={modulos}
                onCerrar={() => {
                    setModalPiezaAbierto(false);
                    setPiezaEditando(null);
                }}
                onGuardado={refrescarTodo}
                onAbrirConfig={() => {
                    setModalPiezaAbierto(false);
                    setConfigAbierta(true);
                }}
            />

            <ModalConfigSectoresEtapas
                abierto={configAbierta}
                onCerrar={() => setConfigAbierta(false)}
                sectores={sectores}
                modulos={modulos}
                onActualizado={refrescarTodo}
            />
        </div>
    );
}