'use client';

import { useMemo, useState } from 'react';

import { Badge, type BadgeTone } from '@/components/Badge';
import { EmptyState } from '@/components/EmptyState';
import { Panel } from '@/components/Panel';
import { browserApi, isApiError } from '@/lib/api';
import { formatInteger } from '@/lib/format';
import { toneForLinea } from '@/lib/status';
import type { LineaArea, Sector } from '@/types/optiflow';

const LINEAS: LineaArea[] = ['Placares', 'Cocinas', 'Compartido', 'General'];
const CLAVES = [
  { valor: '', etiqueta: 'Sin clave especial' },
  { valor: 'vidrio', etiqueta: 'Vidrio' },
  { valor: 'lustre', etiqueta: 'Lustre' },
  { valor: 'herreria', etiqueta: 'Herrería' },
  { valor: 'especiales', etiqueta: 'Especiales' },
];

interface FormState {
  id: number | null;
  nombreSector: string;
  nombreCorto: string;
  lineaArea: LineaArea;
  ordenFlujo: string;
  esCompartido: boolean;
  claveEspecial: string;
  operariosSugeridos: string;
  umbralAlertaMinutos: string;
  activo: boolean;
}

const FORM_VACIO: FormState = {
  id: null,
  nombreSector: '',
  nombreCorto: '',
  lineaArea: 'Placares',
  ordenFlujo: '0',
  esCompartido: false,
  claveEspecial: '',
  operariosSugeridos: '',
  umbralAlertaMinutos: '240',
  activo: true,
};

function areaTone(area: LineaArea): BadgeTone {
  if (area === 'Placares' || area === 'Cocinas') return toneForLinea(area);
  return area === 'Compartido' ? 'cian' : 'neutral';
}

export function SectoresClient({ sectoresIniciales }: { sectoresIniciales: Sector[] }) {
  const [lista, setLista] = useState<Sector[]>(sectoresIniciales);
  const [busqueda, setBusqueda] = useState('');
  const [filtroArea, setFiltroArea] = useState<'todas' | LineaArea>('todas');
  const [form, setForm] = useState<FormState | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return lista
      .filter((sector) => {
        if (filtroArea !== 'todas' && sector.linea_area !== filtroArea) return false;
        if (q) {
          const texto = `${sector.nombre_sector} ${sector.nombre_corto} ${sector.operarios_sugeridos ?? ''}`.toLowerCase();
          if (!texto.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const ordenArea = LINEAS.indexOf(a.linea_area) - LINEAS.indexOf(b.linea_area);
        if (ordenArea !== 0) return ordenArea;
        return a.orden_flujo - b.orden_flujo || a.id - b.id;
      });
  }, [lista, busqueda, filtroArea]);

  function abrirNuevo() {
    setAviso(null);
    setForm({ ...FORM_VACIO });
  }

  function abrirEdicion(sector: Sector) {
    setAviso(null);
    setForm({
      id: sector.id,
      nombreSector: sector.nombre_sector,
      nombreCorto: sector.nombre_corto,
      lineaArea: sector.linea_area,
      ordenFlujo: String(sector.orden_flujo),
      esCompartido: sector.es_compartido,
      claveEspecial: sector.clave_especial ?? '',
      operariosSugeridos: sector.operarios_sugeridos ?? '',
      umbralAlertaMinutos: String(sector.umbral_alerta_minutos ?? 240),
      activo: sector.activo,
    });
  }

  async function guardar() {
    if (!form) return;
    if (!form.nombreSector.trim()) {
      setAviso('El nombre del sector es obligatorio.');
      return;
    }
    setGuardando(true);
    setAviso(null);
    try {
      const body = {
        nombre_sector: form.nombreSector.trim(),
        nombre_corto: form.nombreCorto.trim() || form.nombreSector.trim(),
        linea_area: form.lineaArea,
        orden_flujo: Number(form.ordenFlujo) || 0,
        es_compartido: form.esCompartido,
        clave_especial: form.claveEspecial || null,
        operarios_sugeridos: form.operariosSugeridos.trim() || null,
        umbral_alerta_minutos: Number(form.umbralAlertaMinutos) || 0,
        ...(form.id ? { activo: form.activo } : {}),
      };
      if (form.id) {
        const res = await browserApi<{ sector: Sector }>(`/api/sectores/${form.id}`, {
          method: 'PATCH',
          body: JSON.stringify(body),
        });
        setLista((prev) => prev.map((s) => (s.id === form.id ? { ...s, ...res.sector } : s)));
      } else {
        const res = await browserApi<{ sector: Sector }>('/api/sectores', {
          method: 'POST',
          body: JSON.stringify(body),
        });
        setLista((prev) => [...prev, res.sector]);
      }
      setForm(null);
    } catch (error) {
      setAviso(error instanceof Error ? error.message : 'No se pudo guardar el sector.');
    } finally {
      setGuardando(false);
    }
  }

  async function desactivar(sector: Sector) {
    try {
      const res = await browserApi<{ sector: Sector }>(`/api/sectores/${sector.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ activo: false }),
      });
      setLista((prev) => prev.map((item) => (item.id === sector.id ? { ...item, ...res.sector } : item)));
    } catch (error) {
      setAviso(error instanceof Error ? error.message : 'No se pudo desactivar el sector.');
    }
  }

  async function eliminar(sector: Sector) {
    const confirmado = window.confirm(
      `¿Eliminar el sector "${sector.nombre_sector}"?\n\nSi tiene historial o piezas asociadas, se ofrecerá desactivarlo en lugar de borrarlo.`,
    );
    if (!confirmado) return;
    try {
      await browserApi(`/api/sectores/${sector.id}`, { method: 'DELETE' });
      setLista((prev) => prev.filter((item) => item.id !== sector.id));
    } catch (error) {
      if (isApiError(error) && error.status === 409) {
        const detalle = error.detail as { puede_desactivar?: boolean } | null;
        if (detalle?.puede_desactivar) {
          const baja = window.confirm(
            `${error.message}\n\n¿Querés desactivarlo para conservar el historial?`,
          );
          if (baja) await desactivar(sector);
          return;
        }
      }
      setAviso(error instanceof Error ? error.message : 'No se pudo eliminar el sector.');
    }
  }

  return (
    <div className="mt-4 space-y-4">
      {aviso ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-rose-400/40 bg-rose-950/60 px-4 py-3 text-sm text-rose-100"
        >
          <span>{aviso}</span>
          <button
            type="button"
            onClick={() => setAviso(null)}
            className="rounded-lg border border-rose-300/30 px-3 py-1.5 text-xs font-medium hover:bg-rose-300/10"
          >
            Cerrar
          </button>
        </div>
      ) : null}

      <Panel
        title="Maestro de sectores"
        description={`${formatInteger(lista.length)} sectores · orden de flujo, líneas, claves especiales y umbrales de alerta`}
        actions={
          <button type="button" onClick={abrirNuevo} className="btn btn-primary min-h-9 px-3 text-xs">
            + Nuevo sector
          </button>
        }
        bodyClassName="p-0"
      >
        <div className="flex flex-wrap items-center gap-2 border-b border-white/5 p-4">
          <input
            type="search"
            value={busqueda}
            onChange={(event) => setBusqueda(event.target.value)}
            placeholder="Buscar sector, nombre corto u operarios…"
            className="input max-w-xs"
          />
          <select
            value={filtroArea}
            onChange={(event) => setFiltroArea(event.target.value as typeof filtroArea)}
            className="select max-w-[190px]"
          >
            <option value="todas">Todas las áreas</option>
            {LINEAS.map((linea) => (
              <option key={linea} value={linea}>
                {linea}
              </option>
            ))}
          </select>
          <span className="ml-auto text-xs text-slate-500">
            {formatInteger(filtrados.length)} visibles
          </span>
        </div>

        {filtrados.length === 0 ? (
          <EmptyState
            title="No hay sectores con ese filtro"
            description="Probá limpiar la búsqueda o crear un sector nuevo."
            className="border-0 bg-transparent"
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table min-w-[1120px]">
              <caption className="sr-only">Maestro de sectores editable</caption>
              <thead>
                <tr>
                  <th scope="col">Orden</th>
                  <th scope="col">Sector</th>
                  <th scope="col">Nombre corto</th>
                  <th scope="col">Línea / tipo</th>
                  <th scope="col">Umbral alerta</th>
                  <th scope="col">Operarios sugeridos</th>
                  <th scope="col">Estado</th>
                  <th scope="col" className="text-right">
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody>
                {filtrados.map((sector) => (
                  <tr key={sector.id}>
                    <td>
                      <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/5 font-mono text-xs text-slate-300">
                        {sector.orden_flujo}
                      </span>
                    </td>
                    <td>
                      <p className="text-sm font-medium text-white">{sector.nombre_sector}</p>
                      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate-500">
                        ID {sector.id}
                      </p>
                    </td>
                    <td className="font-mono text-xs text-slate-400">{sector.nombre_corto}</td>
                    <td>
                      <div className="flex flex-wrap gap-1">
                        <Badge tone={areaTone(sector.linea_area)}>{sector.linea_area}</Badge>
                        {sector.es_compartido ? <Badge tone="cian">Compartido</Badge> : null}
                        {sector.clave_especial ? (
                          <Badge tone="warning">{sector.clave_especial}</Badge>
                        ) : null}
                      </div>
                    </td>
                    <td className="font-mono text-xs text-slate-300">
                      {formatInteger(sector.umbral_alerta_minutos ?? 240)} min
                    </td>
                    <td>
                      <span
                        className="block max-w-[220px] truncate text-xs text-slate-400"
                        title={sector.operarios_sugeridos ?? ''}
                      >
                        {sector.operarios_sugeridos || '—'}
                      </span>
                    </td>
                    <td>
                      <Badge tone={sector.activo ? 'success' : 'muted'} dot>
                        {sector.activo ? 'Activo' : 'Inactivo'}
                      </Badge>
                    </td>
                    <td>
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => abrirEdicion(sector)}
                          className="btn btn-ghost min-h-8 px-2.5 text-xs"
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => eliminar(sector)}
                          className="btn btn-danger min-h-8 px-2.5 text-xs"
                        >
                          Eliminar
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {form ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={form.id ? 'Editar sector' : 'Nuevo sector'}
        >
          <div className="w-full max-w-2xl rounded-2xl border border-white/10 bg-slate-950 p-5 shadow-2xl">
            <h2 className="text-lg font-semibold text-white">
              {form.id ? 'Editar sector' : 'Nuevo sector'}
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              El orden de flujo define los prerrequisitos (R6). Los sectores compartidos aplican a ambas líneas.
            </p>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="label">Nombre del sector</span>
                <input
                  value={form.nombreSector}
                  onChange={(event) => setForm({ ...form, nombreSector: event.target.value })}
                  className="input mt-1.5"
                  autoFocus
                />
              </label>

              <label className="block">
                <span className="label">Nombre corto</span>
                <input
                  value={form.nombreCorto}
                  onChange={(event) => setForm({ ...form, nombreCorto: event.target.value })}
                  className="input mt-1.5"
                  placeholder="Se usa en tableros y terminal"
                />
              </label>

              <label className="block">
                <span className="label">Línea / área</span>
                <select
                  value={form.lineaArea}
                  onChange={(event) =>
                    setForm({ ...form, lineaArea: event.target.value as LineaArea })
                  }
                  className="select mt-1.5"
                >
                  {LINEAS.map((linea) => (
                    <option key={linea} value={linea}>
                      {linea}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="label">Orden de flujo</span>
                <input
                  type="number"
                  min={0}
                  value={form.ordenFlujo}
                  onChange={(event) => setForm({ ...form, ordenFlujo: event.target.value })}
                  className="input mt-1.5"
                />
              </label>

              <label className="block">
                <span className="label">Clave especial</span>
                <select
                  value={form.claveEspecial}
                  onChange={(event) => setForm({ ...form, claveEspecial: event.target.value })}
                  className="select mt-1.5"
                >
                  {CLAVES.map((clave) => (
                    <option key={clave.valor} value={clave.valor}>
                      {clave.etiqueta}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="label">Umbral de alerta (minutos)</span>
                <input
                  type="number"
                  min={0}
                  value={form.umbralAlertaMinutos}
                  onChange={(event) => setForm({ ...form, umbralAlertaMinutos: event.target.value })}
                  className="input mt-1.5"
                />
              </label>

              <label className="block sm:col-span-2">
                <span className="label">Operarios sugeridos</span>
                <input
                  value={form.operariosSugeridos}
                  onChange={(event) => setForm({ ...form, operariosSugeridos: event.target.value })}
                  className="input mt-1.5"
                  placeholder="Ej. Mario, Polaco, Diego…"
                />
              </label>

              <label className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5">
                <input
                  type="checkbox"
                  checked={form.esCompartido}
                  onChange={(event) => setForm({ ...form, esCompartido: event.target.checked })}
                  className="h-4 w-4 accent-cyan-400"
                />
                <span className="text-sm text-slate-200">Sector compartido</span>
              </label>

              {form.id ? (
                <label className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5">
                  <input
                    type="checkbox"
                    checked={form.activo}
                    onChange={(event) => setForm({ ...form, activo: event.target.checked })}
                    className="h-4 w-4 accent-cyan-400"
                  />
                  <span className="text-sm text-slate-200">Activo</span>
                </label>
              ) : null}
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setForm(null)}
                className="btn btn-ghost min-h-9 px-3 text-xs"
                disabled={guardando}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={guardar}
                className="btn btn-primary min-h-9 px-3 text-xs"
                disabled={guardando}
              >
                {guardando ? 'Guardando…' : form.id ? 'Guardar cambios' : 'Crear sector'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
