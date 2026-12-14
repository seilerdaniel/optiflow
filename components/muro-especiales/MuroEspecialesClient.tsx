'use client';

import { useCallback, useState } from 'react';

import { AlertIcon, CheckIcon, ClockIcon, DespieceIcon } from '@/components/icons';
import { KpiCard } from '@/components/KpiCard';
import { Panel } from '@/components/Panel';
import { ItemFormModal, formDesdeItem, formVacio, type FormItemMuro } from '@/components/muro-especiales/ItemFormModal';
import { KanbanMuro } from '@/components/muro-especiales/KanbanMuro';
import { MatrizEtapas } from '@/components/muro-especiales/MatrizEtapas';
import { ReprocesosMuro } from '@/components/muro-especiales/ReprocesosMuro';
import { SeguridadMuro } from '@/components/muro-especiales/SeguridadMuro';
import { TablaMuro } from '@/components/muro-especiales/TablaMuro';
import { fetchJson } from '@/lib/seguimiento/cliente';
import { ETAPAS_MURO } from '@/lib/muro-especiales/dominio';
import { formatInteger } from '@/lib/format';
import type {
  ClaveEtapaMuro,
  EstadoMuro,
  ItemMuroEspecial,
  MuroEspecialesResponse,
} from '@/types/optiflow';

type Vista = 'muro' | 'kanban' | 'etapas' | 'reprocesos' | 'seguridad';

interface Filtros {
  linea: string;
  estado: string;
  llevaLustre: string;
  tipoLustre: string;
  llevaLed: string;
  enchapadoOrigen: string;
  ot: string;
  q: string;
}

const FILTROS_VACIOS: Filtros = {
  linea: '',
  estado: '',
  llevaLustre: '',
  tipoLustre: '',
  llevaLed: '',
  enchapadoOrigen: '',
  ot: '',
  q: '',
};

const VISTAS: Array<{ id: Vista; label: string }> = [
  { id: 'muro', label: 'Muro' },
  { id: 'kanban', label: 'Kanban' },
  { id: 'etapas', label: 'Etapas' },
  { id: 'reprocesos', label: 'Reprocesos' },
  { id: 'seguridad', label: 'Seguridad' },
];

function construirQuery(filtros: Filtros): string {
  const params = new URLSearchParams();
  for (const [clave, valor] of Object.entries(filtros)) {
    const limpio = valor.trim();
    if (limpio) params.set(clave, limpio);
  }
  const query = params.toString();
  return query ? `?${query}` : '';
}

export function MuroEspecialesClient({
  inicial,
  puedeGestionar,
}: {
  inicial: MuroEspecialesResponse;
  puedeGestionar: boolean;
}) {
  const [panel, setPanel] = useState<MuroEspecialesResponse>(inicial);
  const [vista, setVista] = useState<Vista>('muro');
  const [filtros, setFiltros] = useState<Filtros>(FILTROS_VACIOS);
  const [form, setForm] = useState<FormItemMuro | null>(null);
  const [cambiandoId, setCambiandoId] = useState<number | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async (siguientes: Filtros = filtros) => {
    setCargando(true);
    setError(null);
    try {
      const data = await fetchJson<MuroEspecialesResponse>(
        `/api/muro-especiales${construirQuery(siguientes)}`,
      );
      setPanel(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo actualizar el muro.');
    } finally {
      setCargando(false);
    }
  }, [filtros]);

  const refrescar = useCallback(async () => {
    await cargar(filtros);
  }, [cargar, filtros]);

  function aplicarFiltro<K extends keyof Filtros>(campo: K, valor: Filtros[K]) {
    const siguientes = { ...filtros, [campo]: valor };
    setFiltros(siguientes);
    void cargar(siguientes);
  }

  function limpiarFiltros() {
    setFiltros(FILTROS_VACIOS);
    void cargar(FILTROS_VACIOS);
  }

  function editar(item: ItemMuroEspecial) {
    setError(null);
    setForm(formDesdeItem(item));
  }

  async function cambiarEstado(item: ItemMuroEspecial, estado: EstadoMuro) {
    setCambiandoId(item.id);
    setError(null);
    try {
      await fetchJson(`/api/muro-especiales/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ estado_muro: estado }),
      });
      await refrescar();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cambiar el estado.');
    } finally {
      setCambiandoId(null);
    }
  }

  async function toggleEtapa(item: ItemMuroEspecial, clave: ClaveEtapaMuro) {
    setCambiandoId(item.id);
    setError(null);
    try {
      const etapas = ETAPAS_MURO.map((etapa) => {
        const actual = item.etapas.find((e) => e.etapa === etapa.clave);
        const aplicada = actual?.aplicada ?? false;
        const completada = actual?.completada ?? false;

        let siguienteAplicada = aplicada;
        let siguienteCompletada = completada;
        let fechaReal = actual?.fecha_real ?? null;

        if (etapa.clave === clave) {
          if (completada) {
            siguienteCompletada = false;
            siguienteAplicada = true;
          } else {
            siguienteCompletada = true;
            siguienteAplicada = true;
            fechaReal = fechaReal ?? new Date().toISOString().slice(0, 10);
          }
        }

        return {
          etapa: etapa.clave,
          aplicada: siguienteAplicada,
          completada: siguienteCompletada,
          fecha_inicio: actual?.fecha_inicio ?? null,
          fecha_fin: actual?.fecha_fin ?? null,
          fecha_real: fechaReal,
          operario_id: actual?.operario_id ?? null,
          observacion: actual?.observacion ?? null,
        };
      });

      await fetchJson(`/api/muro-especiales/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ etapas }),
      });
      await refrescar();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo actualizar la etapa.');
    } finally {
      setCambiandoId(null);
    }
  }

  async function archivar(item: ItemMuroEspecial) {
    if (typeof window !== 'undefined') {
      const confirmado = window.confirm(
        `¿Archivar "${item.tipo_pieza}"? Se ocultará del muro pero no se borrará.`,
      );
      if (!confirmado) return;
    }
    setCambiandoId(item.id);
    setError(null);
    try {
      await fetchJson(`/api/muro-especiales/${item.id}`, { method: 'DELETE' });
      await refrescar();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo archivar el ítem.');
    } finally {
      setCambiandoId(null);
    }
  }

  const { resumen } = panel;

  return (
    <div className="space-y-5">
      {error ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-950/50 px-4 py-3 text-sm text-rose-100"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="focus-ring rounded-lg border border-rose-300/30 px-3 py-1.5 text-xs font-medium hover:bg-rose-300/10"
          >
            Cerrar
          </button>
        </div>
      ) : null}

      {/* KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Ítems en el muro"
          value={formatInteger(resumen.total)}
          tone="cian"
          icon={<DespieceIcon className="h-5 w-5" />}
          hint={`${resumen.pendientes} para hacer · ${resumen.en_proceso} en proceso`}
        />
        <KpiCard
          label="Completados"
          value={formatInteger(resumen.completados)}
          tone="neutral"
          icon={<CheckIcon className="h-5 w-5" />}
          hint={`${resumen.con_lustre} con lustre · ${resumen.con_led} con LED`}
        />
        <KpiCard
          label="Vencidos sin completar"
          value={formatInteger(resumen.vencidos)}
          tone="warning"
          icon={<ClockIcon className="h-5 w-5" />}
          hint={resumen.vencidos > 0 ? 'Revisar fecha límite de entrega' : 'Sin vencimientos'}
        />
        <KpiCard
          label="Reprocesos abiertos"
          value={formatInteger(resumen.reprocesos_abiertos)}
          tone={resumen.reprocesos_abiertos > 0 ? 'cocinas' : 'neutral'}
          icon={<AlertIcon className="h-5 w-5" />}
          hint="Control de calidad del sector"
        />
      </div>

      {/* Filtros + acción */}
      <Panel
        title="Muro y Control de Calidad · Especiales"
        description="Piezas a medida con lustre, LED y enchapado. Las máquinas no siguen un orden obligatorio."
        actions={
          puedeGestionar ? (
            <button
              type="button"
              onClick={() => {
                setError(null);
                setForm(formVacio());
              }}
              className="btn btn-primary min-h-9 px-3 text-xs"
            >
              + Nuevo ítem
            </button>
          ) : undefined
        }
      >
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block">
            <span className="label">Buscar</span>
            <input
              type="search"
              value={filtros.q}
              onChange={(event) => aplicarFiltro('q', event.target.value)}
              placeholder="OT, cliente, pieza, medidas…"
              className="input mt-1.5"
            />
          </label>
          <label className="block">
            <span className="label">Línea</span>
            <select
              value={filtros.linea}
              onChange={(event) => aplicarFiltro('linea', event.target.value)}
              className="select mt-1.5"
            >
              <option value="">Todas</option>
              <option value="Cocinas">Cocinas</option>
              <option value="Placares">Placares</option>
            </select>
          </label>
          <label className="block">
            <span className="label">Estado</span>
            <select
              value={filtros.estado}
              onChange={(event) => aplicarFiltro('estado', event.target.value)}
              className="select mt-1.5"
            >
              <option value="">Todos</option>
              <option value="Pendiente">Pendiente</option>
              <option value="En Proceso">En Proceso</option>
              <option value="Completado">Completado</option>
            </select>
          </label>
          <label className="block">
            <span className="label">Lustre</span>
            <select
              value={filtros.tipoLustre}
              onChange={(event) => aplicarFiltro('tipoLustre', event.target.value)}
              className="select mt-1.5"
            >
              <option value="">Todos</option>
              <option value="Ninguno">Sin lustre</option>
              <option value="Laqueado">Laqueado</option>
              <option value="Enchapado">Enchapado</option>
            </select>
          </label>
          <label className="block">
            <span className="label">Enchapado</span>
            <select
              value={filtros.enchapadoOrigen}
              onChange={(event) => aplicarFiltro('enchapadoOrigen', event.target.value)}
              className="select mt-1.5"
            >
              <option value="">Todos</option>
              <option value="Fabrica">Fábrica</option>
              <option value="Tercerizado">Tercerizado</option>
            </select>
          </label>
          <label className="block">
            <span className="label">LED</span>
            <select
              value={filtros.llevaLed}
              onChange={(event) => aplicarFiltro('llevaLed', event.target.value)}
              className="select mt-1.5"
            >
              <option value="">Todos</option>
              <option value="1">Con LED</option>
              <option value="0">Sin LED</option>
            </select>
          </label>
          <label className="block">
            <span className="label">N° de OT</span>
            <input
              value={filtros.ot}
              onChange={(event) => aplicarFiltro('ot', event.target.value)}
              placeholder="Filtrar por OT"
              className="input mt-1.5"
            />
          </label>
          <div className="flex items-end">
            <button
              type="button"
              onClick={limpiarFiltros}
              className="focus-ring w-full rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-300 hover:bg-white/5"
            >
              Limpiar filtros
            </button>
          </div>
        </div>
        {cargando ? (
          <p className="mt-2 font-mono text-[10px] uppercase tracking-wide text-cian">Actualizando…</p>
        ) : null}
      </Panel>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Vistas del muro">
        {VISTAS.map((item) => {
          const activo = vista === item.id;
          return (
            <button
              key={item.id}
              role="tab"
              aria-selected={activo}
              type="button"
              onClick={() => setVista(item.id)}
              className={`focus-ring rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                activo
                  ? 'border-cian/40 bg-cian/10 text-cyan-100'
                  : 'border-white/10 text-slate-400 hover:bg-white/5 hover:text-slate-200'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {vista === 'muro' ? (
        <Panel bodyClassName="p-0">
          <TablaMuro
            items={panel.items}
            puedeGestionar={puedeGestionar}
            cambiandoId={cambiandoId}
            onEditar={editar}
            onArchivar={archivar}
            onCambiarEstado={cambiarEstado}
          />
        </Panel>
      ) : null}

      {vista === 'kanban' ? (
        <KanbanMuro
          items={panel.items}
          puedeGestionar={puedeGestionar}
          cambiandoId={cambiandoId}
          onEditar={editar}
          onCambiarEstado={cambiarEstado}
        />
      ) : null}

      {vista === 'etapas' ? (
        <Panel
          title="Matriz de etapas y máquinas"
          description="Cada pieza aplica sólo las máquinas que necesita. Tocá una celda para marcar o desmarcar."
          bodyClassName="p-0"
        >
          <MatrizEtapas
            items={panel.items}
            puedeGestionar={puedeGestionar}
            cambiandoId={cambiandoId}
            onEditar={editar}
            onToggleEtapa={toggleEtapa}
          />
        </Panel>
      ) : null}

      {vista === 'reprocesos' ? (
        <Panel title="Control de reprocesos">
          <ReprocesosMuro
            reprocesos={panel.reprocesos}
            items={panel.items}
            puedeGestionar={puedeGestionar}
            onRefresh={refrescar}
          />
        </Panel>
      ) : null}

      {vista === 'seguridad' ? (
        <SeguridadMuro
          seguridad={panel.seguridad}
          puedeGestionar={puedeGestionar}
          onRefresh={refrescar}
        />
      ) : null}

      {form ? (
        <ItemFormModal
          form={form}
          setForm={(siguiente) => setForm(siguiente)}
          operarios={panel.operarios}
          ordenes={panel.ordenes}
          onClose={() => setForm(null)}
          onSaved={refrescar}
        />
      ) : null}
    </div>
  );
}
