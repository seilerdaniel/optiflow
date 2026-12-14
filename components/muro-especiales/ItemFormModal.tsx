'use client';

import { useMemo, useState } from 'react';

import { ModalMuro } from '@/components/muro-especiales/ModalMuro';
import { hoyLocal } from '@/components/muro-especiales/ui';
import { fetchJson } from '@/lib/seguimiento/cliente';
import {
  ETAPAS_MURO,
  hoyISO,
  type EtapaMuroEntrada,
} from '@/lib/muro-especiales/dominio';
import type {
  ClaveEtapaMuro,
  EnchapadoOrigenMuro,
  EstadoMuro,
  ItemMuroEspecial,
  LineaMuro,
  OperarioMuroResumen,
  OrdenMuroResumen,
  TipoLustreMuro,
} from '@/types/optiflow';

interface EtapaForm {
  etapa: ClaveEtapaMuro;
  aplicada: boolean;
  completada: boolean;
  fechaInicio: string;
  fechaFin: string;
  fechaReal: string;
  operarioId: string;
  observacion: string;
}

export interface FormItemMuro {
  id: number | null;
  numeroOt: string;
  otCliente: string;
  clienteNombre: string;
  linea: LineaMuro;
  fechaIngresoEspeciales: string;
  fechaLimiteEntrega: string;
  fechaRealEntrega: string;
  tipoPieza: string;
  cantidad: string;
  detalles: string;
  medidas: string;
  especificaciones: string;
  llevaLustre: boolean;
  tipoLustre: TipoLustreMuro;
  llevaLed: boolean;
  detalleLed: string;
  enchapadoOrigen: EnchapadoOrigenMuro;
  enchapadorNombre: string;
  estadoMuro: EstadoMuro;
  encargadoId: string;
  operarioResponsableId: string;
  etapas: Record<ClaveEtapaMuro, EtapaForm>;
}

function etapasVacias(): Record<ClaveEtapaMuro, EtapaForm> {
  const mapa = {} as Record<ClaveEtapaMuro, EtapaForm>;
  for (const etapa of ETAPAS_MURO) {
    mapa[etapa.clave] = {
      etapa: etapa.clave,
      aplicada: false,
      completada: false,
      fechaInicio: '',
      fechaFin: '',
      fechaReal: '',
      operarioId: '',
      observacion: '',
    };
  }
  return mapa;
}

export function formVacio(): FormItemMuro {
  return {
    id: null,
    numeroOt: '',
    otCliente: '',
    clienteNombre: '',
    linea: 'Placares',
    fechaIngresoEspeciales: hoyLocal(),
    fechaLimiteEntrega: '',
    fechaRealEntrega: '',
    tipoPieza: '',
    cantidad: '1',
    detalles: '',
    medidas: '',
    especificaciones: '',
    llevaLustre: false,
    tipoLustre: 'Ninguno',
    llevaLed: false,
    detalleLed: '',
    enchapadoOrigen: 'Fabrica',
    enchapadorNombre: '',
    estadoMuro: 'Pendiente',
    encargadoId: '',
    operarioResponsableId: '',
    etapas: etapasVacias(),
  };
}

export function formDesdeItem(item: ItemMuroEspecial): FormItemMuro {
  const etapas = etapasVacias();
  for (const etapa of item.etapas) {
    if (!etapas[etapa.etapa]) continue;
    etapas[etapa.etapa] = {
      etapa: etapa.etapa,
      aplicada: etapa.aplicada,
      completada: etapa.completada,
      fechaInicio: etapa.fecha_inicio ?? '',
      fechaFin: etapa.fecha_fin ?? '',
      fechaReal: etapa.fecha_real ?? '',
      operarioId: etapa.operario_id ? String(etapa.operario_id) : '',
      observacion: etapa.observacion ?? '',
    };
  }

  return {
    id: item.id,
    numeroOt: item.numero_ot ?? '',
    otCliente: item.ot_cliente ?? '',
    clienteNombre: item.cliente_nombre,
    linea: item.linea,
    fechaIngresoEspeciales: item.fecha_ingreso_especiales,
    fechaLimiteEntrega: item.fecha_limite_entrega ?? '',
    fechaRealEntrega: item.fecha_real_entrega ?? '',
    tipoPieza: item.tipo_pieza,
    cantidad: String(item.cantidad),
    detalles: item.detalles ?? '',
    medidas: item.medidas ?? '',
    especificaciones: item.especificaciones ?? '',
    llevaLustre: item.lleva_lustre,
    tipoLustre: item.tipo_lustre,
    llevaLed: item.lleva_led,
    detalleLed: item.detalle_led ?? '',
    enchapadoOrigen: item.enchapado_origen,
    enchapadorNombre: item.enchapador_nombre ?? '',
    estadoMuro: item.estado_muro,
    encargadoId: item.encargado_id ? String(item.encargado_id) : '',
    operarioResponsableId: item.operario_responsable_id
      ? String(item.operario_responsable_id)
      : '',
    etapas,
  };
}

function etapasDesdeForm(form: FormItemMuro): EtapaMuroEntrada[] {
  return ETAPAS_MURO.map((etapa) => {
    const fila = form.etapas[etapa.clave];
    return {
      etapa: etapa.clave,
      aplicada: fila.completada ? true : fila.aplicada,
      completada: fila.completada,
      fechaInicio: fila.fechaInicio || null,
      fechaFin: fila.fechaFin || null,
      fechaReal: fila.fechaReal || null,
      operarioId: fila.operarioId ? Number(fila.operarioId) : null,
      observacion: fila.observacion.trim() || null,
    };
  });
}

export function ItemFormModal({
  form,
  setForm,
  operarios,
  ordenes,
  onClose,
  onSaved,
}: {
  form: FormItemMuro;
  setForm: (form: FormItemMuro) => void;
  operarios: OperarioMuroResumen[];
  ordenes: OrdenMuroResumen[];
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}) {
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const encargados = useMemo(() => {
    const lista = operarios.filter((operario) => operario.es_encargado);
    return lista.length > 0 ? lista : operarios;
  }, [operarios]);

  function actualizar<K extends keyof FormItemMuro>(campo: K, valor: FormItemMuro[K]) {
    setForm({ ...form, [campo]: valor });
  }

  function actualizarEtapa(clave: ClaveEtapaMuro, cambios: Partial<EtapaForm>) {
    setForm({
      ...form,
      etapas: {
        ...form.etapas,
        [clave]: { ...form.etapas[clave], ...cambios },
      },
    });
  }

  function alCambiarOt(numeroOt: string) {
    const ot = ordenes.find(
      (orden) => orden.numero_ot.toLowerCase() === numeroOt.trim().toLowerCase(),
    );
    setForm({
      ...form,
      numeroOt,
      ...(ot
        ? {
            clienteNombre: form.clienteNombre || ot.cliente,
            linea: ot.linea_area === 'Cocinas' ? 'Cocinas' : 'Placares',
            otCliente: form.otCliente || ot.cliente,
          }
        : {}),
    });
  }

  async function guardar() {
    if (!form.numeroOt.trim() && !form.clienteNombre.trim()) {
      setError('Cargá el N° de OT o el nombre del cliente.');
      return;
    }
    if (!form.tipoPieza.trim()) {
      setError('El tipo/nombre de la pieza es obligatorio.');
      return;
    }

    const body = {
      numero_ot: form.numeroOt.trim() || null,
      ot_cliente: form.otCliente.trim() || null,
      cliente_nombre: form.clienteNombre.trim(),
      linea: form.linea,
      fecha_ingreso_especiales: form.fechaIngresoEspeciales || hoyISO(),
      fecha_limite_entrega: form.fechaLimiteEntrega || null,
      fecha_real_entrega: form.fechaRealEntrega || null,
      tipo_pieza: form.tipoPieza.trim(),
      cantidad: Number(form.cantidad) || 1,
      detalles: form.detalles.trim() || null,
      medidas: form.medidas.trim() || null,
      especificaciones: form.especificaciones.trim() || null,
      lleva_lustre: form.llevaLustre,
      tipo_lustre: form.tipoLustre,
      lleva_led: form.llevaLed,
      detalle_led: form.detalleLed.trim() || null,
      enchapado_origen: form.enchapadoOrigen,
      enchapador_nombre: form.enchapadorNombre.trim() || null,
      estado_muro: form.estadoMuro,
      encargado_id: form.encargadoId || null,
      operario_responsable_id: form.operarioResponsableId || null,
      etapas: etapasDesdeForm(form),
    };

    setGuardando(true);
    setError(null);
    try {
      if (form.id) {
        await fetchJson(`/api/muro-especiales/${form.id}`, {
          method: 'PATCH',
          body: JSON.stringify(body),
        });
      } else {
        await fetchJson('/api/muro-especiales', {
          method: 'POST',
          body: JSON.stringify(body),
        });
      }
      await onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el ítem del muro.');
    } finally {
      setGuardando(false);
    }
  }

  return (
    <ModalMuro
      open
      onClose={onClose}
      size="xl"
      title={form.id ? 'Editar ítem del Muro' : 'Nuevo ítem del Muro'}
      description="Cada pieza conserva su OT, lustre, LED y enchapado. Las máquinas se marcan de forma independiente."
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={guardando}>
            Cancelar
          </button>
          <button type="button" className="btn btn-primary" onClick={guardar} disabled={guardando}>
            {guardando ? 'Guardando…' : form.id ? 'Guardar cambios' : 'Crear ítem'}
          </button>
        </>
      }
    >
      {error ? (
        <div
          role="alert"
          className="mb-4 rounded-xl border border-rose-500/40 bg-rose-950/50 px-4 py-3 text-sm text-rose-100"
        >
          {error}
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="label">N° de OT</span>
          <input
            list="muro-ordenes"
            value={form.numeroOt}
            onChange={(event) => alCambiarOt(event.target.value)}
            className="input mt-1.5"
            placeholder="Ej. OT-024"
          />
          <datalist id="muro-ordenes">
            {ordenes.map((orden) => (
              <option key={orden.id} value={orden.numero_ot}>
                {orden.cliente}
              </option>
            ))}
          </datalist>
        </label>

        <label className="block">
          <span className="label">OT del cliente</span>
          <input
            value={form.otCliente}
            onChange={(event) => actualizar('otCliente', event.target.value)}
            className="input mt-1.5"
          />
        </label>

        <label className="block">
          <span className="label">Nombre del cliente</span>
          <input
            value={form.clienteNombre}
            onChange={(event) => actualizar('clienteNombre', event.target.value)}
            className="input mt-1.5"
          />
        </label>

        <label className="block">
          <span className="label">Línea</span>
          <select
            value={form.linea}
            onChange={(event) => actualizar('linea', event.target.value as LineaMuro)}
            className="select mt-1.5"
          >
            <option value="Placares">Placares</option>
            <option value="Cocinas">Cocinas</option>
          </select>
        </label>

        <label className="block sm:col-span-2">
          <span className="label">Tipo / nombre de la pieza</span>
          <input
            value={form.tipoPieza}
            onChange={(event) => actualizar('tipoPieza', event.target.value)}
            className="input mt-1.5"
            placeholder="Ej. Panel curvo, moldura especial, tapa tallada…"
          />
        </label>

        <label className="block">
          <span className="label">Cantidad</span>
          <input
            type="number"
            min={1}
            value={form.cantidad}
            onChange={(event) => actualizar('cantidad', event.target.value)}
            className="input mt-1.5"
          />
        </label>

        <label className="block">
          <span className="label">Medidas</span>
          <input
            value={form.medidas}
            onChange={(event) => actualizar('medidas', event.target.value)}
            className="input mt-1.5"
            placeholder="Ej. 900 x 450 x 18 mm"
          />
        </label>

        <label className="block">
          <span className="label">Fecha de ingreso a Especiales</span>
          <input
            type="date"
            value={form.fechaIngresoEspeciales}
            onChange={(event) => actualizar('fechaIngresoEspeciales', event.target.value)}
            className="input mt-1.5"
          />
        </label>

        <label className="block">
          <span className="label">Fecha límite de entrega</span>
          <input
            type="date"
            value={form.fechaLimiteEntrega}
            onChange={(event) => actualizar('fechaLimiteEntrega', event.target.value)}
            className="input mt-1.5"
          />
        </label>

        <label className="block">
          <span className="label">Fecha real de entrega</span>
          <input
            type="date"
            value={form.fechaRealEntrega}
            onChange={(event) => actualizar('fechaRealEntrega', event.target.value)}
            className="input mt-1.5"
          />
        </label>

        <label className="block">
          <span className="label">Estado</span>
          <select
            value={form.estadoMuro}
            onChange={(event) => actualizar('estadoMuro', event.target.value as EstadoMuro)}
            className="select mt-1.5"
          >
            <option value="Pendiente">Pendiente</option>
            <option value="En Proceso">En Proceso</option>
            <option value="Completado">Completado</option>
          </select>
        </label>

        <label className="block">
          <span className="label">Encargado</span>
          <select
            value={form.encargadoId}
            onChange={(event) => actualizar('encargadoId', event.target.value)}
            className="select mt-1.5"
          >
            <option value="">Sin asignar</option>
            {encargados.map((operario) => (
              <option key={operario.id} value={operario.id}>
                {operario.nombre}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="label">Operario responsable</span>
          <select
            value={form.operarioResponsableId}
            onChange={(event) => actualizar('operarioResponsableId', event.target.value)}
            className="select mt-1.5"
          >
            <option value="">Sin asignar</option>
            {operarios.map((operario) => (
              <option key={operario.id} value={operario.id}>
                {operario.nombre}
              </option>
            ))}
          </select>
        </label>

        <label className="block sm:col-span-2">
          <span className="label">Detalles</span>
          <textarea
            value={form.detalles}
            onChange={(event) => actualizar('detalles', event.target.value)}
            className="input mt-1.5 min-h-16"
          />
        </label>

        <label className="block sm:col-span-2">
          <span className="label">Especificaciones</span>
          <textarea
            value={form.especificaciones}
            onChange={(event) => actualizar('especificaciones', event.target.value)}
            className="input mt-1.5 min-h-16"
          />
        </label>
      </div>

      {/* Lustre / LED / Enchapado */}
      <div className="mt-5 grid gap-4 rounded-xl border border-white/10 bg-white/[0.02] p-4 sm:grid-cols-2">
        <div>
          <label className="flex items-center gap-2 text-sm text-slate-200">
            <input
              type="checkbox"
              checked={form.llevaLustre}
              onChange={(event) => {
                setForm({
                  ...form,
                  llevaLustre: event.target.checked,
                  tipoLustre: event.target.checked ? form.tipoLustre : 'Ninguno',
                });
              }}
              className="h-4 w-4 accent-cyan-400"
            />
            Lleva lustre
          </label>
          <label className="mt-2 block">
            <span className="label">Tipo de lustre</span>
            <select
              value={form.tipoLustre}
              onChange={(event) =>
                setForm({
                  ...form,
                  tipoLustre: event.target.value as TipoLustreMuro,
                  llevaLustre: event.target.value !== 'Ninguno' || form.llevaLustre,
                })
              }
              className="select mt-1.5"
            >
              <option value="Ninguno">Ninguno</option>
              <option value="Laqueado">Laqueado</option>
              <option value="Enchapado">Enchapado</option>
            </select>
          </label>
        </div>

        <div>
          <label className="flex items-center gap-2 text-sm text-slate-200">
            <input
              type="checkbox"
              checked={form.llevaLed}
              onChange={(event) =>
                setForm({
                  ...form,
                  llevaLed: event.target.checked,
                  detalleLed: event.target.checked ? form.detalleLed : '',
                })
              }
              className="h-4 w-4 accent-cyan-400"
            />
            Lleva LED
          </label>
          <label className="mt-2 block">
            <span className="label">Detalle de LED</span>
            <input
              value={form.detalleLed}
              onChange={(event) => actualizar('detalleLed', event.target.value)}
              className="input mt-1.5"
              disabled={!form.llevaLed}
              placeholder="Ej. 2 tiras perimetrales"
            />
          </label>
        </div>

        <label className="block">
          <span className="label">Enchapado</span>
          <select
            value={form.enchapadoOrigen}
            onChange={(event) =>
              actualizar('enchapadoOrigen', event.target.value as EnchapadoOrigenMuro)
            }
            className="select mt-1.5"
          >
            <option value="Fabrica">Fábrica</option>
            <option value="Tercerizado">Tercerizado</option>
          </select>
        </label>

        <label className="block">
          <span className="label">Enchapador</span>
          <input
            value={form.enchapadorNombre}
            onChange={(event) => actualizar('enchapadorNombre', event.target.value)}
            className="input mt-1.5"
            disabled={form.enchapadoOrigen !== 'Tercerizado'}
            placeholder="Nombre del tercerizado"
          />
        </label>
      </div>

      {/* Matriz de etapas */}
      <div className="mt-5">
        <p className="label mb-2">Etapas y máquinas (sin orden obligatorio)</p>
        <div className="space-y-2">
          {ETAPAS_MURO.map((etapa) => {
            const fila = form.etapas[etapa.clave];
            return (
              <div
                key={etapa.clave}
                className="grid gap-2 rounded-lg border border-white/10 bg-white/[0.02] p-2.5 sm:grid-cols-[130px_repeat(3,minmax(0,1fr))_140px]"
              >
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-1.5 text-[11px] text-slate-400">
                    <input
                      type="checkbox"
                      checked={fila.aplicada}
                      onChange={(event) =>
                        actualizarEtapa(etapa.clave, {
                          aplicada: event.target.checked,
                          completada: event.target.checked ? fila.completada : false,
                        })
                      }
                      className="h-3.5 w-3.5 accent-cyan-400"
                    />
                    Aplica
                  </label>
                  <label className="flex items-center gap-1.5 text-[11px] text-slate-400">
                    <input
                      type="checkbox"
                      checked={fila.completada}
                      onChange={(event) =>
                        actualizarEtapa(etapa.clave, {
                          completada: event.target.checked,
                          aplicada: event.target.checked ? true : fila.aplicada,
                          fechaReal:
                            event.target.checked && !fila.fechaReal
                              ? hoyISO()
                              : fila.fechaReal,
                        })
                      }
                      className="h-3.5 w-3.5 accent-emerald-400"
                    />
                    Hecha
                  </label>
                  <span className="text-xs font-medium text-slate-200">{etapa.nombre}</span>
                </div>
                <input
                  type="date"
                  aria-label={`Inicio ${etapa.nombre}`}
                  value={fila.fechaInicio}
                  onChange={(event) => actualizarEtapa(etapa.clave, { fechaInicio: event.target.value })}
                  className="input py-1 text-[11px]"
                />
                <input
                  type="date"
                  aria-label={`Fin ${etapa.nombre}`}
                  value={fila.fechaFin}
                  onChange={(event) => actualizarEtapa(etapa.clave, { fechaFin: event.target.value })}
                  className="input py-1 text-[11px]"
                />
                <input
                  type="date"
                  aria-label={`Real ${etapa.nombre}`}
                  value={fila.fechaReal}
                  onChange={(event) => actualizarEtapa(etapa.clave, { fechaReal: event.target.value })}
                  className="input py-1 text-[11px]"
                />
                <select
                  aria-label={`Operario ${etapa.nombre}`}
                  value={fila.operarioId}
                  onChange={(event) => actualizarEtapa(etapa.clave, { operarioId: event.target.value })}
                  className="select py-1 text-[11px]"
                >
                  <option value="">Operario</option>
                  {operarios.map((operario) => (
                    <option key={operario.id} value={operario.id}>
                      {operario.nombre}
                    </option>
                  ))}
                </select>
              </div>
            );
          })}
        </div>
      </div>
    </ModalMuro>
  );
}
