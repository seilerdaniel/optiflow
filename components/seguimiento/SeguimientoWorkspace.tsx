'use client';

import React, { useCallback, useMemo, useState } from 'react';
import type { Operario, OrdenTrabajo } from '@/types/optiflow';
import {
    ModalConfigSectoresEtapas,
    type ModuloItem,
    type SectorConEtapasItem,
} from './ModalConfigSectoresEtapas';
import { ModalNuevaPieza, type PiezaSeguimientoItem } from './ModalNuevaPieza';

interface Props {
    piezasIniciales: PiezaSeguimientoItem[];
    sectoresIniciales: SectorConEtapasItem[];
    operariosIniciales: Operario[];
    modulosIniciales: ModuloItem[];
    ordenesIniciales: OrdenTrabajo[];
}

type VistaActiva = 'tabla' | 'kanban' | 'ordenes';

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
    const [filtroCorte, setFiltroCorte] = useState<'todos' | 'enviada' | 'pendiente'>('todos');

    const [modalPiezaAbierto, setModalPiezaAbierto] = useState(false);
    const [piezaEditando, setPiezaEditando] = useState<PiezaSeguimientoItem | null>(null);
    const [configAbierta, setConfigAbierta] = useState(false);

    const refrescarTodo = useCallback(async () => {
        const [resPiezas, resSec, resMod, resOpe] = await Promise.all([
            fetch('/api/seguimiento-piezas', { cache: 'no-store' }),
            fetch('/api/sectores-config', { cache: 'no-store' }),
            fetch('/api/modulos-produccion', { cache: 'no-store' }),
            fetch('/api/operarios', { cache: 'no-store' }),
        ]);
        if (resPiezas.ok) {
            const d = await resPiezas.json();
            setPiezas(d.piezas ?? []);
        }
        if (resSec.ok) {
            const d = await resSec.json();
            setSectores(d.sectores ?? []);
        }
        if (resMod.ok) {
            const d = await resMod.json();
            setModulos(d.modulos ?? []);
        }
        if (resOpe.ok) {
            const d = await resOpe.json();
            setOperarios(d.operarios ?? []);
        }
    }, []);

    const piezasFiltradas = useMemo(() => {
        return piezas.filter((p) => {
            if (filtroSector && String(p.sectorActualId ?? '') !== filtroSector) return false;
            if (filtroEncargado && String(p.encargadoSeguimientoId ?? '') !== filtroEncargado) return false;
            if (filtroCorte === 'enviada' && !p.ordenCorteEnviada) return false;
            if (filtroCorte === 'pendiente' && p.ordenCorteEnviada) return false;
            if (busqueda.trim()) {
                const q = busqueda.trim().toLowerCase();
                const texto = `${p.numeroOt} ${p.clienteNombre} ${p.tipoPieza} ${p.color ?? ''} ${p.medidas ?? ''}`.toLowerCase();
                if (!texto.includes(q)) return false;
            }
            return true;
        });
    }, [piezas, filtroSector, filtroEncargado, filtroCorte, busqueda]);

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
                porcentaje: 0,
            };
            curr.piezas.push(p);
            if (p.estadoCompletitud === 'Listo') curr.listas += 1;
            if (!p.ordenCorteEnviada) curr.pendientesCorte += 1;
            curr.porcentaje = Math.round((curr.listas / curr.piezas.length) * 100);
            if (p.fechaEntrega && (!curr.fechaEntrega || p.fechaEntrega < curr.fechaEntrega)) {
                curr.fechaEntrega = p.fechaEntrega;
            }
            mapa.set(key, curr);
        }

        return Array.from(mapa.values());
    }, [piezasFiltradas]);

    async function patchRapido(piezaId: number, body: Record<string, unknown>) {
        const res = await fetch(`/api/seguimiento-piezas/${piezaId}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
        });
        if (res.ok) await refrescarTodo();
    }

    async function borrarPieza(pieza: PiezaSeguimientoItem) {
        const res = await fetch(`/api/seguimiento-piezas/${pieza.id}`, { method: 'DELETE' });
        if (res.ok) await refrescarTodo();
    }

    const totalPendientesCorte = piezas.filter((p) => !p.ordenCorteEnviada).length;
    const totalListas = piezas.filter((p) => p.estadoCompletitud === 'Listo').length;
    const otsCompletas = gruposPorOt.filter((g) => g.porcentaje === 100).length;

    return (
        <div className="space-y-6">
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
                                                {p.nombre_etapa && (
                                                    <span className="mt-1 inline-block rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-300">
                                                        Etapa: {p.nombre_etapa}
                                                    </span>
                                                )}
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
                                                        Borrar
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
                                                {p.nombre_etapa && (
                                                    <div className="inline-block rounded bg-zinc-900 px-2 py-0.5 text-[10px] text-sky-300">
                                                        {p.nombre_etapa}
                                                    </div>
                                                )}
                                                <div className="flex items-center justify-between border-t border-zinc-800/80 pt-2 text-[11px]">
                                                    <span className="text-zinc-400">
                                                        {p.encargado_nombre ?? 'Sin encargado'}
                                                    </span>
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

                                <ul className="space-y-1 border-t border-zinc-800/80 pt-2.5 text-xs">
                                    {g.piezas.map((p) => (
                                        <li key={p.id} className="flex items-center justify-between gap-2">
                                            <span className="truncate text-zinc-200">
                                                {p.cantidad}x {p.tipoPieza}
                                            </span>
                                            <span className="shrink-0 text-[11px] text-zinc-400">
                                                {p.nombre_corto_sector ?? p.nombre_sector ?? 'Sin sector'}
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        );
                    })}
                </div>
            )}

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