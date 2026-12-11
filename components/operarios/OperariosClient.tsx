'use client';

import { useMemo, useState } from 'react';

import { Badge } from '@/components/Badge';
import { EmptyState } from '@/components/EmptyState';
import { Panel } from '@/components/Panel';
import { browserApi, isApiError } from '@/lib/api';
import { formatDate, formatDateTime, formatInteger } from '@/lib/format';
import type { Operario, Sector } from '@/types/optiflow';

interface FormState {
  id: number | null;
  nombre: string;
  sectorHabitualId: string;
  esEncargado: boolean;
  activo: boolean;
}

const FORM_VACIO: FormState = {
  id: null,
  nombre: '',
  sectorHabitualId: '',
  esEncargado: false,
  activo: true,
};

function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join('')
    .toUpperCase();
}

export function OperariosClient({
  operariosIniciales,
  sectores,
}: {
  operariosIniciales: Operario[];
  sectores: Sector[];
}) {
  const [lista, setLista] = useState<Operario[]>(operariosIniciales);
  const [busqueda, setBusqueda] = useState('');
  const [filtroEstado, setFiltroEstado] = useState<'todos' | 'activos' | 'inactivos'>('todos');
  const [form, setForm] = useState<FormState | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return lista.filter((op) => {
      if (filtroEstado === 'activos' && !op.activo) return false;
      if (filtroEstado === 'inactivos' && op.activo) return false;
      if (q) {
        const texto = `${op.nombre} ${op.sector_habitual_nombre ?? ''}`.toLowerCase();
        if (!texto.includes(q)) return false;
      }
      return true;
    });
  }, [lista, busqueda, filtroEstado]);

  function abrirNuevo() {
    setAviso(null);
    setForm({ ...FORM_VACIO });
  }

  function abrirEdicion(op: Operario) {
    setAviso(null);
    setForm({
      id: op.id,
      nombre: op.nombre,
      sectorHabitualId: op.sector_habitual_id ? String(op.sector_habitual_id) : '',
      esEncargado: Boolean(op.es_encargado),
      activo: op.activo,
    });
  }

  async function guardar() {
    if (!form) return;
    const nombre = form.nombre.trim();
    if (!nombre) {
      setAviso('El nombre es obligatorio.');
      return;
    }
    setGuardando(true);
    setAviso(null);
    try {
      const body = {
        nombre,
        sector_habitual_id: form.sectorHabitualId || null,
        es_encargado: form.esEncargado,
        ...(form.id ? { activo: form.activo } : {}),
      };
      if (form.id) {
        const res = await browserApi<{ operario: Operario }>(`/api/operarios/${form.id}`, {
          method: 'PATCH',
          body: JSON.stringify(body),
        });
        setLista((prev) => prev.map((op) => (op.id === form.id ? { ...op, ...res.operario } : op)));
      } else {
        const res = await browserApi<{ operario: Operario }>('/api/operarios', {
          method: 'POST',
          body: JSON.stringify(body),
        });
        setLista((prev) => [res.operario, ...prev]);
      }
      setForm(null);
    } catch (error) {
      setAviso(error instanceof Error ? error.message : 'No se pudo guardar el operario.');
    } finally {
      setGuardando(false);
    }
  }

  async function desactivar(op: Operario) {
    try {
      const res = await browserApi<{ operario: Operario }>(`/api/operarios/${op.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ activo: false }),
      });
      setLista((prev) => prev.map((item) => (item.id === op.id ? { ...item, ...res.operario } : item)));
    } catch (error) {
      setAviso(error instanceof Error ? error.message : 'No se pudo desactivar el operario.');
    }
  }

  async function eliminar(op: Operario) {
    const confirmado = window.confirm(
      `¿Eliminar a ${op.nombre} del maestro?\n\nSi tiene historial de fichajes, se ofrecerá darlo de baja en lugar de borrarlo.`,
    );
    if (!confirmado) return;

    try {
      await browserApi(`/api/operarios/${op.id}`, { method: 'DELETE' });
      setLista((prev) => prev.filter((item) => item.id !== op.id));
    } catch (error) {
      if (isApiError(error) && error.status === 409) {
        const detalle = error.detail as { puede_desactivar?: boolean } | null;
        if (detalle?.puede_desactivar) {
          const baja = window.confirm(
            `${error.message}\n\n¿Querés darlo de baja lógica (activo = no) para conservar el historial?`,
          );
          if (baja) await desactivar(op);
          return;
        }
      }
      setAviso(error instanceof Error ? error.message : 'No se pudo eliminar el operario.');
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
        title="Nómina de planta"
        description={`${formatInteger(lista.length)} operarios en el maestro · alta, edición y baja controlada`}
        actions={
          <button type="button" onClick={abrirNuevo} className="btn btn-primary min-h-9 px-3 text-xs">
            + Nuevo operario
          </button>
        }
        bodyClassName="p-0"
      >
        <div className="flex flex-wrap items-center gap-2 border-b border-white/5 p-4">
          <input
            type="search"
            value={busqueda}
            onChange={(event) => setBusqueda(event.target.value)}
            placeholder="Buscar nombre o sector…"
            className="input max-w-xs"
          />
          <select
            value={filtroEstado}
            onChange={(event) => setFiltroEstado(event.target.value as typeof filtroEstado)}
            className="select max-w-[180px]"
          >
            <option value="todos">Todos los estados</option>
            <option value="activos">Sólo activos</option>
            <option value="inactivos">Sólo inactivos</option>
          </select>
          <span className="ml-auto text-xs text-slate-500">
            {formatInteger(filtrados.length)} visibles
          </span>
        </div>

        {filtrados.length === 0 ? (
          <EmptyState
            title="No hay operarios con ese filtro"
            description="Probá limpiar la búsqueda o dar de alta un operario nuevo."
            className="border-0 bg-transparent"
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table min-w-[980px]">
              <caption className="sr-only">Maestro de operarios editable</caption>
              <thead>
                <tr>
                  <th scope="col">Operario</th>
                  <th scope="col">Sector habitual</th>
                  <th scope="col">Rol</th>
                  <th scope="col">Estado</th>
                  <th scope="col">Etapas históricas</th>
                  <th scope="col">Etapas abiertas</th>
                  <th scope="col">Última actividad</th>
                  <th scope="col">Alta</th>
                  <th scope="col" className="text-right">
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody>
                {filtrados.map((operario) => (
                  <tr key={operario.id}>
                    <td>
                      <div className="flex items-center gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/5 font-mono text-xs font-semibold text-slate-300">
                          {initials(operario.nombre)}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm text-white">{operario.nombre}</p>
                          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate-500">
                            ID {operario.id}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="text-sm text-slate-300">
                      {operario.sector_habitual_nombre ?? '—'}
                    </td>
                    <td>
                      {operario.es_encargado ? (
                        <Badge tone="warning">Encargado</Badge>
                      ) : (
                        <span className="text-xs text-slate-500">Operario</span>
                      )}
                    </td>
                    <td>
                      <Badge tone={operario.activo ? 'success' : 'muted'} dot>
                        {operario.activo ? 'Activo' : 'Inactivo'}
                      </Badge>
                    </td>
                    <td className="font-mono text-sm text-slate-300">
                      {formatInteger(operario.etapas ?? 0)}
                    </td>
                    <td>
                      {(operario.etapas_abiertas ?? 0) > 0 ? (
                        <Badge tone="cian">{formatInteger(operario.etapas_abiertas)} abierta(s)</Badge>
                      ) : (
                        <span className="font-mono text-sm text-slate-500">0</span>
                      )}
                    </td>
                    <td className="font-mono text-xs text-slate-400">
                      {formatDateTime(operario.ultima_actividad)}
                    </td>
                    <td className="font-mono text-xs text-slate-400">{formatDate(operario.fecha_creacion)}</td>
                    <td>
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => abrirEdicion(operario)}
                          className="btn btn-ghost min-h-8 px-2.5 text-xs"
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => eliminar(operario)}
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
          aria-label={form.id ? 'Editar operario' : 'Nuevo operario'}
        >
          <div className="w-full max-w-lg rounded-2xl border border-white/10 bg-slate-950 p-5 shadow-2xl">
            <h2 className="text-lg font-semibold text-white">
              {form.id ? 'Editar operario' : 'Nuevo operario'}
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Definí el nombre, su sector habitual y si actúa como encargado de ese sector.
            </p>

            <div className="mt-4 space-y-4">
              <label className="block">
                <span className="label">Nombre</span>
                <input
                  value={form.nombre}
                  onChange={(event) => setForm({ ...form, nombre: event.target.value })}
                  className="input mt-1.5"
                  autoFocus
                />
              </label>

              <label className="block">
                <span className="label">Sector habitual</span>
                <select
                  value={form.sectorHabitualId}
                  onChange={(event) => setForm({ ...form, sectorHabitualId: event.target.value })}
                  className="select mt-1.5"
                >
                  <option value="">Sin sector asignado</option>
                  {sectores.map((sector) => (
                    <option key={sector.id} value={sector.id}>
                      {sector.nombre_sector}
                      {sector.activo ? '' : ' (inactivo)'}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5">
                <input
                  type="checkbox"
                  checked={form.esEncargado}
                  onChange={(event) => setForm({ ...form, esEncargado: event.target.checked })}
                  className="h-4 w-4 accent-cyan-400"
                />
                <span className="text-sm text-slate-200">
                  Es encargado del sector habitual
                  <span className="block text-xs text-slate-500">
                    Ej. Pablo como encargado de Especiales.
                  </span>
                </span>
              </label>

              {form.id ? (
                <label className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5">
                  <input
                    type="checkbox"
                    checked={form.activo}
                    onChange={(event) => setForm({ ...form, activo: event.target.checked })}
                    className="h-4 w-4 accent-cyan-400"
                  />
                  <span className="text-sm text-slate-200">
                    Activo
                    <span className="block text-xs text-slate-500">
                      Los inactivos conservan su historial pero no pueden fichar.
                    </span>
                  </span>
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
                {guardando ? 'Guardando…' : form.id ? 'Guardar cambios' : 'Crear operario'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
