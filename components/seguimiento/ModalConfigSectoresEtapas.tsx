'use client';

import React, { useState } from 'react';
import type { LineaArea } from '@/types/optiflow';

export interface EtapaItem {
    id: number;
    sectorId: number;
    nombreEtapa: string;
    orden: number;
    colorBadge: string;
    esTerminal: boolean;
    activo: boolean;
}

export interface SectorConEtapasItem {
    id: number;
    nombreSector: string;
    nombreCorto: string;
    lineaArea: LineaArea;
    ordenFlujo: number;
    umbralAlertaMinutos: number;
    operariosSugeridos: string | null;
    activo: boolean;
    etapas: EtapaItem[];
}

export interface ModuloItem {
    id: number;
    nombre: string;
    descripcion: string | null;
    activo: boolean;
}

interface Props {
    abierto: boolean;
    onCerrar: () => void;
    sectores: SectorConEtapasItem[];
    modulos: ModuloItem[];
    onActualizado: () => Promise<void> | void;
}

const LINEAS: LineaArea[] = ['Compartido', 'Placares', 'Cocinas', 'General'];
const COLORES_ETAPA = ['slate', 'amber', 'blue', 'violet', 'emerald', 'rose'];

export function ModalConfigSectoresEtapas({
    abierto,
    onCerrar,
    sectores,
    modulos,
    onActualizado,
}: Props) {
    const [tab, setTab] = useState<'sectores' | 'etapas' | 'modulos'>('sectores');
    const [guardando, setGuardando] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Estado para nuevo / editar sector
    const [editSectorId, setEditSectorId] = useState<number | null>(null);
    const [nombreSector, setNombreSector] = useState('');
    const [nombreCorto, setNombreCorto] = useState('');
    const [lineaArea, setLineaArea] = useState<LineaArea>('Compartido');
    const [ordenFlujo, setOrdenFlujo] = useState(10);
    const [operariosSugeridos, setOperariosSugeridos] = useState('');

    // Estado para etapas del sector seleccionado
    const [sectorEtapaId, setSectorEtapaId] = useState<number>(sectores[0]?.id ?? 0);
    const [nombreEtapa, setNombreEtapa] = useState('');
    const [ordenEtapa, setOrdenEtapa] = useState(1);
    const [colorEtapa, setColorEtapa] = useState('blue');
    const [esTerminal, setEsTerminal] = useState(false);

    // Estado para módulos
    const [nombreModulo, setNombreModulo] = useState('');
    const [descModulo, setDescModulo] = useState('');

    if (!abierto) return null;

    const sectorActivoEtapas = sectores.find((s) => s.id === (sectorEtapaId || sectores[0]?.id));

    function cargarSectorEnForm(sec: SectorConEtapasItem) {
        setEditSectorId(sec.id);
        setNombreSector(sec.nombreSector);
        setNombreCorto(sec.nombreCorto);
        setLineaArea(sec.lineaArea);
        setOrdenFlujo(sec.ordenFlujo);
        setOperariosSugeridos(sec.operariosSugeridos ?? '');
        setError(null);
    }

    function limpiarFormSector() {
        setEditSectorId(null);
        setNombreSector('');
        setNombreCorto('');
        setLineaArea('Compartido');
        setOrdenFlujo(10);
        setOperariosSugeridos('');
        setError(null);
    }

    async function guardarSector(e: React.FormEvent) {
        e.preventDefault();
        if (!nombreSector.trim()) {
            setError('Ingresá el nombre del sector.');
            return;
        }
        setGuardando(true);
        setError(null);
        try {
            const metodo = editSectorId ? 'PATCH' : 'POST';
            const res = await fetch('/api/sectores-config', {
                method: metodo,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    ...(editSectorId ? { id: editSectorId } : {}),
                    nombre_sector: nombreSector.trim(),
                    nombre_corto: (nombreCorto || nombreSector).trim(),
                    linea_area: lineaArea,
                    orden_flujo: Number(ordenFlujo) || 10,
                    operarios_sugeridos: operariosSugeridos.trim() || null,
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'No se pudo guardar el sector.');
            limpiarFormSector();
            await onActualizado();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Error al guardar sector.');
        } finally {
            setGuardando(false);
        }
    }

    async function toggleActivoSector(sec: SectorConEtapasItem) {
        setGuardando(true);
        try {
            await fetch('/api/sectores-config', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id: sec.id, activo: !sec.activo }),
            });
            await onActualizado();
        } finally {
            setGuardando(false);
        }
    }

    async function crearEtapa(e: React.FormEvent) {
        e.preventDefault();
        const targetId = sectorActivoEtapas?.id;
        if (!targetId || !nombreEtapa.trim()) {
            setError('Seleccioná un sector y escribí el nombre de la etapa.');
            return;
        }
        setGuardando(true);
        setError(null);
        try {
            const res = await fetch('/api/sectores-config/etapas', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    sector_id: targetId,
                    nombre_etapa: nombreEtapa.trim(),
                    orden: Number(ordenEtapa) || 1,
                    color_badge: colorEtapa,
                    es_terminal: esTerminal,
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'No se pudo crear la etapa.');
            setNombreEtapa('');
            setEsTerminal(false);
            await onActualizado();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Error al crear etapa.');
        } finally {
            setGuardando(false);
        }
    }

    async function eliminarEtapa(etapaId: number) {
        setGuardando(true);
        try {
            await fetch(`/api/sectores-config/etapas?id=${etapaId}`, { method: 'DELETE' });
            await onActualizado();
        } finally {
            setGuardando(false);
        }
    }

    async function crearModulo(e: React.FormEvent) {
        e.preventDefault();
        if (!nombreModulo.trim()) {
            setError('Ingresá el nombre del módulo.');
            return;
        }
        setGuardando(true);
        setError(null);
        try {
            const res = await fetch('/api/modulos-produccion', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    nombre: nombreModulo.trim(),
                    descripcion: descModulo.trim() || null,
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'No se pudo crear el módulo.');
            setNombreModulo('');
            setDescModulo('');
            await onActualizado();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Error al crear módulo.');
        } finally {
            setGuardando(false);
        }
    }

    async function eliminarModulo(moduloId: number) {
        setGuardando(true);
        try {
            await fetch(`/api/modulos-produccion?id=${moduloId}`, { method: 'DELETE' });
            await onActualizado();
        } finally {
            setGuardando(false);
        }
    }

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-labelledby="titulo-config-sectores"
        >
            <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 text-zinc-100 shadow-2xl">
                <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4">
                    <div>
                        <h2 id="titulo-config-sectores" className="text-lg font-semibold tracking-tight">
                            Configuración de Sectores, Etapas y Módulos
                        </h2>
                        <p className="text-xs text-zinc-400">
                            Vinculado con los sectores y módulos de OptiFlow · Alta, edición y baja en tiempo real
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onCerrar}
                        className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
                    >
                        Cerrar
                    </button>
                </div>

                <div className="flex gap-2 border-b border-zinc-800 bg-zinc-900/50 px-6 py-2.5">
                    {(['sectores', 'etapas', 'modulos'] as const).map((t) => (
                        <button
                            key={t}
                            type="button"
                            onClick={() => {
                                setTab(t);
                                setError(null);
                            }}
                            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold capitalize transition ${tab === t
                                    ? 'bg-amber-500 text-zinc-950'
                                    : 'bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
                                }`}
                        >
                            {t === 'sectores' ? 'Sectores de Planta' : t === 'etapas' ? 'Etapas por Sector' : 'Módulos Vinculados'}
                        </button>
                    ))}
                </div>

                {error && (
                    <div className="mx-6 mt-4 rounded-xl border border-rose-500/40 bg-rose-950/50 px-4 py-2.5 text-xs text-rose-200">
                        {error}
                    </div>
                )}

                <div className="flex-1 overflow-y-auto p-6">
                    {tab === 'sectores' && (
                        <div className="grid gap-6 lg:grid-cols-12">
                            <form
                                onSubmit={guardarSector}
                                className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 lg:col-span-5"
                            >
                                <div className="flex items-center justify-between">
                                    <h3 className="text-sm font-semibold text-zinc-100">
                                        {editSectorId ? 'Editar Sector' : 'Nuevo Sector'}
                                    </h3>
                                    {editSectorId && (
                                        <button
                                            type="button"
                                            onClick={limpiarFormSector}
                                            className="text-xs text-amber-400 hover:underline"
                                        >
                                            Cancelar edición
                                        </button>
                                    )}
                                </div>
                                <div>
                                    <label className="mb-1 block text-xs text-zinc-400">Nombre del sector *</label>
                                    <input
                                        type="text"
                                        value={nombreSector}
                                        onChange={(e) => setNombreSector(e.target.value)}
                                        placeholder="Ej. Lustre, Especiales, Herrería..."
                                        className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
                                        required
                                    />
                                </div>
                                <div className="grid grid-cols-2 gap-2">
                                    <div>
                                        <label className="mb-1 block text-xs text-zinc-400">Nombre corto</label>
                                        <input
                                            type="text"
                                            value={nombreCorto}
                                            onChange={(e) => setNombreCorto(e.target.value)}
                                            placeholder="Ej. Lustre"
                                            className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
                                        />
                                    </div>
                                    <div>
                                        <label className="mb-1 block text-xs text-zinc-400">Orden de flujo</label>
                                        <input
                                            type="number"
                                            value={ordenFlujo}
                                            onChange={(e) => setOrdenFlujo(Number(e.target.value))}
                                            className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
                                        />
                                    </div>
                                </div>
                                <div>
                                    <label className="mb-1 block text-xs text-zinc-400">Módulo / Línea vinculada</label>
                                    <select
                                        value={lineaArea}
                                        onChange={(e) => setLineaArea(e.target.value as LineaArea)}
                                        className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
                                    >
                                        {LINEAS.map((l) => (
                                            <option key={l} value={l}>
                                                {l}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="mb-1 block text-xs text-zinc-400">Encargados / Operarios sugeridos</label>
                                    <input
                                        type="text"
                                        value={operariosSugeridos}
                                        onChange={(e) => setOperariosSugeridos(e.target.value)}
                                        placeholder="Ej. Martín, Lucas"
                                        className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
                                    />
                                </div>
                                <button
                                    type="submit"
                                    disabled={guardando}
                                    className="w-full rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-amber-400 disabled:opacity-50"
                                >
                                    {guardando ? 'Guardando...' : editSectorId ? 'Guardar cambios' : 'Agregar sector'}
                                </button>
                            </form>

                            <div className="space-y-2 lg:col-span-7">
                                {sectores.map((sec) => (
                                    <div
                                        key={sec.id}
                                        className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/40 px-4 py-3"
                                    >
                                        <div>
                                            <div className="flex items-center gap-2">
                                                <span className="text-sm font-medium text-zinc-100">{sec.nombreSector}</span>
                                                <span className="rounded bg-zinc-800 px-2 py-0.5 text-[11px] text-zinc-300">
                                                    {sec.lineaArea}
                                                </span>
                                                <span
                                                    className={`rounded px-2 py-0.5 text-[11px] ${sec.activo
                                                            ? 'bg-emerald-500/15 text-emerald-300'
                                                            : 'bg-zinc-800 text-zinc-500'
                                                        }`}
                                                >
                                                    {sec.activo ? 'Activo' : 'Inactivo'}
                                                </span>
                                            </div>
                                            <p className="mt-0.5 text-xs text-zinc-400">
                                                Orden #{sec.ordenFlujo} · {sec.etapas.length} etapas
                                                {sec.operariosSugeridos ? ` · ${sec.operariosSugeridos}` : ''}
                                            </p>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <button
                                                type="button"
                                                onClick={() => cargarSectorEnForm(sec)}
                                                className="rounded-lg border border-zinc-700 px-2.5 py-1 text-xs text-zinc-200 hover:bg-zinc-800"
                                            >
                                                Editar
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => toggleActivoSector(sec)}
                                                className="rounded-lg border border-zinc-700 px-2.5 py-1 text-xs text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
                                            >
                                                {sec.activo ? 'Desactivar' : 'Activar'}
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {tab === 'etapas' && (
                        <div className="grid gap-6 lg:grid-cols-12">
                            <div className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 lg:col-span-5">
                                <label className="block text-xs text-zinc-400">Seleccionar Sector</label>
                                <select
                                    value={sectorActivoEtapas?.id ?? ''}
                                    onChange={(e) => setSectorEtapaId(Number(e.target.value))}
                                    className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
                                >
                                    {sectores.map((s) => (
                                        <option key={s.id} value={s.id}>
                                            {s.nombreSector}
                                        </option>
                                    ))}
                                </select>

                                <form onSubmit={crearEtapa} className="space-y-3 pt-2">
                                    <div>
                                        <label className="mb-1 block text-xs text-zinc-400">Nombre de la etapa *</label>
                                        <input
                                            type="text"
                                            value={nombreEtapa}
                                            onChange={(e) => setNombreEtapa(e.target.value)}
                                            placeholder="Ej. En secado, Mecanizado CNC, Control OK..."
                                            className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
                                            required
                                        />
                                    </div>
                                    <div className="grid grid-cols-2 gap-2">
                                        <div>
                                            <label className="mb-1 block text-xs text-zinc-400">Orden</label>
                                            <input
                                                type="number"
                                                value={ordenEtapa}
                                                onChange={(e) => setOrdenEtapa(Number(e.target.value))}
                                                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
                                            />
                                        </div>
                                        <div>
                                            <label className="mb-1 block text-xs text-zinc-400">Color etiqueta</label>
                                            <select
                                                value={colorEtapa}
                                                onChange={(e) => setColorEtapa(e.target.value)}
                                                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
                                            >
                                                {COLORES_ETAPA.map((c) => (
                                                    <option key={c} value={c}>
                                                        {c}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                    </div>
                                    <label className="flex items-center gap-2 text-xs text-zinc-300">
                                        <input
                                            type="checkbox"
                                            checked={esTerminal}
                                            onChange={(e) => setEsTerminal(e.target.checked)}
                                            className="rounded border-zinc-700"
                                        />
                                        Marca etapa como completada/lista al salir del sector
                                    </label>
                                    <button
                                        type="submit"
                                        disabled={guardando}
                                        className="w-full rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-amber-400"
                                    >
                                        + Agregar etapa
                                    </button>
                                </form>
                            </div>

                            <div className="space-y-2 lg:col-span-7">
                                <h3 className="text-sm font-semibold text-zinc-200">
                                    Etapas de {sectorActivoEtapas?.nombreSector ?? 'Sector'}
                                </h3>
                                {(sectorActivoEtapas?.etapas ?? []).length === 0 ? (
                                    <p className="rounded-xl border border-dashed border-zinc-800 p-6 text-center text-xs text-zinc-500">
                                        Este sector aún no tiene etapas cargadas. Agregá la primera a la izquierda.
                                    </p>
                                ) : (
                                    sectorActivoEtapas!.etapas.map((et) => (
                                        <div
                                            key={et.id}
                                            className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/40 px-4 py-2.5"
                                        >
                                            <div className="flex items-center gap-2.5">
                                                <span className="text-xs font-mono text-zinc-500">#{et.orden}</span>
                                                <span className="text-sm font-medium text-zinc-100">{et.nombreEtapa}</span>
                                                {et.esTerminal && (
                                                    <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[11px] text-emerald-300">
                                                        Cierra etapa
                                                    </span>
                                                )}
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => eliminarEtapa(et.id)}
                                                className="rounded-lg border border-rose-500/30 px-2.5 py-1 text-xs text-rose-300 hover:bg-rose-950/50"
                                            >
                                                Eliminar
                                            </button>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    )}

                    {tab === 'modulos' && (
                        <div className="grid gap-6 lg:grid-cols-12">
                            <form
                                onSubmit={crearModulo}
                                className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 lg:col-span-5"
                            >
                                <h3 className="text-sm font-semibold text-zinc-100">Nuevo Módulo / Línea</h3>
                                <div>
                                    <label className="mb-1 block text-xs text-zinc-400">Nombre del módulo *</label>
                                    <input
                                        type="text"
                                        value={nombreModulo}
                                        onChange={(e) => setNombreModulo(e.target.value)}
                                        placeholder="Ej. Puertas de Paso, Cubre Campanas, Tiradores..."
                                        className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
                                        required
                                    />
                                </div>
                                <div>
                                    <label className="mb-1 block text-xs text-zinc-400">Descripción</label>
                                    <textarea
                                        rows={2}
                                        value={descModulo}
                                        onChange={(e) => setDescModulo(e.target.value)}
                                        placeholder="Detalle o regla de vinculación..."
                                        className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
                                    />
                                </div>
                                <button
                                    type="submit"
                                    disabled={guardando}
                                    className="w-full rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-amber-400"
                                >
                                    + Crear módulo
                                </button>
                            </form>

                            <div className="space-y-2 lg:col-span-7">
                                {modulos.map((mod) => (
                                    <div
                                        key={mod.id}
                                        className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/40 px-4 py-3"
                                    >
                                        <div>
                                            <p className="text-sm font-medium text-zinc-100">{mod.nombre}</p>
                                            {mod.descripcion && <p className="text-xs text-zinc-400">{mod.descripcion}</p>}
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => eliminarModulo(mod.id)}
                                            className="rounded-lg border border-rose-500/30 px-2.5 py-1 text-xs text-rose-300 hover:bg-rose-950/50"
                                        >
                                            Eliminar
                                        </button>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}