'use client';

import Link from 'next/link';
import { useMemo, useState, type ReactNode } from 'react';

import { Badge, type BadgeTone } from '@/components/Badge';
import {
  AlertIcon,
  CheckIcon,
  ClockIcon,
  DespieceIcon,
  MaintenanceIcon,
  OperatorsIcon,
  OrdersIcon,
  QualityIcon,
  TerminalIcon,
} from '@/components/icons';
import { KpiCard } from '@/components/KpiCard';
import { Panel } from '@/components/Panel';
import { ProgressBar, type ProgressTone } from '@/components/ProgressBar';
import { browserApi, isApiError } from '@/lib/api';
import {
  TOTAL_MAQUINAS_ESPECIALES,
  contarEtapasHechas,
} from '@/lib/seguimiento/especiales';
import {
  TOTAL_ETAPAS_LUSTRE,
  contarEtapasLustreHechas,
} from '@/lib/seguimiento/lustre';
import { formatDate, formatInteger, formatNumber, formatPercent, monthLabel } from '@/lib/format';
import { toneForEstadoOT, toneForLinea } from '@/lib/status';
import type {
  ClaveEspecial,
  EstadoSubflujo,
  OrdenFlujoEncargado,
  ResumenEncargadoResponse,
  RolUsuario,
  SubflujoOT,
} from '@/types/optiflow';

type FiltroLinea = 'Todas' | 'Placares' | 'Cocinas';
type FiltroSubflujo = 'Todos' | ClaveEspecial;
type FiltroAlerta = 'todas' | 'detenidas' | 'vencidas' | 'qms' | 'panol' | 'bloqueadas';

const ROL_ETIQUETA: Record<RolUsuario, string> = {
  admin: 'Administrador',
  encargado: 'Encargado de planta',
  oficina_tecnica: 'Oficina Técnica',
  calidad: 'Calidad',
  operario: 'Operario',
};

const SUBFLUJO_TONE: Record<EstadoSubflujo, BadgeTone> = {
  no_aplica: 'muted',
  pendiente: 'neutral',
  en_proceso: 'cian',
  pausado: 'warning',
  finalizado: 'success',
};

const FILTROS_SUBFLUJO: Array<{ valor: FiltroSubflujo; etiqueta: string }> = [
  { valor: 'Todos', etiqueta: 'Todos' },
  { valor: 'vidrio', etiqueta: 'Con Vidrio' },
  { valor: 'lustre', etiqueta: 'Con Lustre' },
  { valor: 'herreria', etiqueta: 'Con Herrería' },
  { valor: 'especiales', etiqueta: 'Con Especiales' },
];

const TONE_ESPECIAL: Record<string, BadgeTone> = {
  pendiente: 'warning',
  'en proceso': 'cian',
  completado: 'success',
};

function tonoMeta(porcentaje: number | null): ProgressTone {
  if (porcentaje === null) return 'cian';
  if (porcentaje >= 100) return 'success';
  if (porcentaje >= 70) return 'cian';
  if (porcentaje >= 40) return 'warning';
  return 'danger';
}

function IconoSubflujo({ estado }: { estado: EstadoSubflujo }) {
  if (estado === 'finalizado') return <CheckIcon className="h-3 w-3" />;
  if (estado === 'pausado') return <AlertIcon className="h-3 w-3" />;
  if (estado === 'pendiente') return <ClockIcon className="h-3 w-3" />;
  if (estado === 'en_proceso') {
    return <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-current" aria-hidden="true" />;
  }
  return <span aria-hidden="true">—</span>;
}

function SubflujoBadge({ sub }: { sub: SubflujoOT }) {
  return (
    <Badge tone={SUBFLUJO_TONE[sub.estado]} className="justify-start">
      <IconoSubflujo estado={sub.estado} />
      <span>
        {sub.nombre}: {sub.estado_label}
      </span>
    </Badge>
  );
}

function RetrasoBadge({ ot }: { ot: OrdenFlujoEncargado }) {
  const { estado, dias_restantes } = ot.retraso;
  const texto =
    estado === 'sin_fecha'
      ? 'Sin fecha'
      : estado === 'vencida'
        ? `Vencida ${Math.abs(dias_restantes ?? 0)} d`
        : estado === 'hoy'
          ? 'Entrega hoy'
          : `En ${dias_restantes ?? 0} d`;
  const tone: BadgeTone =
    estado === 'vencida' ? 'danger' : estado === 'hoy' || estado === 'proxima' ? 'warning' : 'neutral';

  return (
    <Badge tone={tone} dot>
      {texto}
    </Badge>
  );
}

function AlertasOT({ ot }: { ot: OrdenFlujoEncargado }) {
  const chips: Array<{ tone: BadgeTone; texto: string }> = [];

  if (ot.estado_general === 'Detenido') chips.push({ tone: 'danger', texto: 'Detenida' });
  if (ot.alertas_qms > 0) chips.push({ tone: 'danger', texto: `${ot.alertas_qms} QMS` });
  if (ot.panol_pendientes > 0) chips.push({ tone: 'warning', texto: `Pañol ${ot.panol_pendientes}` });
  if (ot.bultos_pendientes > 0) chips.push({ tone: 'warning', texto: `Bultos ${ot.bultos_pendientes}` });
  if (ot.bloqueos.length > 0) chips.push({ tone: 'warning', texto: `${ot.bloqueos.length} bloqueo/s` });

  if (chips.length === 0) chips.push({ tone: 'success', texto: 'Sin alertas' });

  return (
    <div className="flex flex-wrap gap-1.5">
      {chips.map((chip) => (
        <Badge key={chip.texto} tone={chip.tone} dot>
          {chip.texto}
        </Badge>
      ))}
    </div>
  );
}

function AccionesOT({ ot }: { ot: OrdenFlujoEncargado }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      <Link
        href={`/terminal?ot=${ot.id}`}
        className="btn btn-ghost min-h-9 px-2.5 text-xs"
        title={`Abrir terminal para ${ot.numero_ot}`}
      >
        <TerminalIcon className="h-4 w-4" />
        Terminal
      </Link>
      <Link
        href={`/admin/oficina-tecnica/despiece?ot=${ot.id}`}
        className="btn btn-ghost min-h-9 px-2.5 text-xs"
        title={`Abrir despiece de ${ot.numero_ot}`}
      >
        <DespieceIcon className="h-4 w-4" />
        Despiece
      </Link>
      <Link
        href="/admin/seguimiento-piezas"
        className="btn btn-ghost min-h-9 px-2.5 text-xs"
        title="Abrir seguimiento de piezas"
      >
        <OrdersIcon className="h-4 w-4" />
        Piezas
      </Link>
    </div>
  );
}

function FiltroBoton({
  activo,
  onClick,
  children,
}: {
  activo: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={activo}
      className={`focus-ring min-h-10 rounded-lg border px-3 text-xs font-medium transition-colors ${
        activo
          ? 'border-cian/50 bg-cian/15 text-cyan-100'
          : 'border-white/10 bg-white/[0.02] text-slate-300 hover:bg-white/5'
      }`}
    >
      {children}
    </button>
  );
}

export function CentroEncargadoClient({ resumen }: { resumen: ResumenEncargadoResponse }) {
  const [data, setData] = useState(resumen);
  const [refrescando, setRefrescando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  const [linea, setLinea] = useState<FiltroLinea>('Todas');
  const [subflujo, setSubflujo] = useState<FiltroSubflujo>('Todos');
  const [alerta, setAlerta] = useState<FiltroAlerta>('todas');
  const [busqueda, setBusqueda] = useState('');

  const { usuario, meta_corte: meta, estadisticas } = data;
  const tpm = estadisticas.tpm;
  const tpmTotalAlerta = tpm.advertencias + tpm.criticas;

  async function refrescar() {
    if (refrescando) return;
    setRefrescando(true);
    try {
      const nuevo = await browserApi<ResumenEncargadoResponse>('/api/encargados/resumen');
      setData(nuevo);
      setAviso(null);
    } catch (error) {
      if (isApiError(error) && error.status === 401) {
        setAviso('La sesión venció. Volvé a iniciar sesión para actualizar el centro de encargados.');
      } else if (isApiError(error) && error.status === 403) {
        setAviso('Tu rol no tiene permisos para consultar el resumen de encargados.');
      } else {
        setAviso(error instanceof Error ? error.message : 'No se pudo actualizar el resumen.');
      }
    } finally {
      setRefrescando(false);
    }
  }

  const filtradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();

    return data.ordenes_flujo.filter((ot) => {
      if (linea !== 'Todas' && ot.linea_area !== linea) return false;

      if (
        subflujo !== 'Todos' &&
        !ot.subflujos.some((s) => s.clave === subflujo && s.aplica)
      ) {
        return false;
      }

      if (alerta === 'detenidas' && ot.estado_general !== 'Detenido') return false;
      if (alerta === 'vencidas' && !ot.retraso.vencida) return false;
      if (alerta === 'qms' && ot.alertas_qms === 0) return false;
      if (alerta === 'panol' && ot.panol_pendientes === 0) return false;
      if (alerta === 'bloqueadas' && ot.bloqueos.length === 0 && ot.estado_general !== 'Detenido') {
        return false;
      }

      if (q) {
        const texto = `${ot.numero_ot} ${ot.cliente} ${ot.modelo ?? ''}`.toLowerCase();
        if (!texto.includes(q)) return false;
      }

      return true;
    });
  }, [alerta, busqueda, data.ordenes_flujo, linea, subflujo]);

  const lineaPlacares = meta.por_linea.find((l) => l.linea === 'Placares');
  const lineaCocinas = meta.por_linea.find((l) => l.linea === 'Cocinas');

  return (
    <div className="space-y-5">
      {aviso ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-sm text-amber-100"
        >
          <span>{aviso}</span>
          <button
            type="button"
            onClick={() => setAviso(null)}
            className="focus-ring rounded-lg border border-amber-300/30 px-3 py-1.5 text-xs font-medium hover:bg-amber-300/10"
          >
            Cerrar
          </button>
        </div>
      ) : null}

      {/* Saludo y contexto del encargado */}
      <section className="panel overflow-hidden">
        <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <span
              className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-cian/30 bg-cian/10 font-mono text-xl font-semibold uppercase text-cian"
              aria-hidden="true"
            >
              {usuario.nombre.slice(0, 1)}
            </span>
            <div className="min-w-0">
              <p className="label">Turno de planta · vista consolidada</p>
              <h2 className="mt-1 truncate text-2xl font-semibold tracking-tight text-white">
                Hola, {usuario.nombre}
              </h2>
              <p className="mt-1 text-sm text-slate-400">
                Usuario <span className="font-mono text-slate-300">@{usuario.usuario}</span> ·{' '}
                {ROL_ETIQUETA[usuario.rol]}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="cian" dot>
              {formatInteger(filtradas.length)} OT/s en vista
            </Badge>
            <Badge tone={meta.meta_configurada ? 'success' : 'warning'} dot>
              {meta.meta_configurada ? 'Meta configurada' : 'Meta sin configurar'}
            </Badge>
            <button
              type="button"
              onClick={refrescar}
              disabled={refrescando}
              className="btn btn-ghost min-h-10 px-3 text-xs"
            >
              {refrescando ? 'Actualizando…' : 'Actualizar'}
            </button>
          </div>
        </div>
      </section>

      {/* KPIs principales */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Metros cortados / meta"
          value={`${formatNumber(meta.cortados, 2)} / ${formatNumber(meta.meta.totales, 0)} m`}
          hint={`${formatPercent(meta.porcentaje)} de la meta de ${monthLabel(meta.periodo)}`}
          tone={meta.porcentaje !== null && meta.porcentaje >= 70 ? 'cian' : 'warning'}
          icon={<DespieceIcon className="h-5 w-5" />}
        />
        <KpiCard
          label="Ritmo necesario"
          value={`${formatNumber(meta.ritmo_necesario, 2)} m/día`}
          hint={`Ritmo actual ${formatNumber(meta.ritmo_diario, 2)} m/día · ${meta.dias.restantes} día/s restantes`}
          tone="placares"
          icon={<ClockIcon className="h-5 w-5" />}
        />
        <KpiCard
          label="Etapas abiertas en piso"
          value={formatInteger(estadisticas.etapas_abiertas)}
          hint={
            estadisticas.etapas_excedidas > 0
              ? `${formatInteger(estadisticas.etapas_excedidas)} excedida/s de tiempo`
              : 'Sin etapas excedidas'
          }
          tone={estadisticas.etapas_excedidas > 0 ? 'warning' : 'neutral'}
          icon={<OrdersIcon className="h-5 w-5" />}
        />
        <KpiCard
          label="Horas-hombre del mes"
          value={`${formatNumber(estadisticas.horas_hombre_mes, 1)} h`}
          hint={`${formatInteger(estadisticas.qms_abiertas)} alerta/s QMS abierta/s`}
          tone="cocinas"
          icon={<OperatorsIcon className="h-5 w-5" />}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.45fr_1fr]">
        {/* Meta de corte */}
        <Panel
          title="Meta de corte del mes"
          description={`${monthLabel(meta.periodo)} · ${meta.es_mes_en_curso ? 'mes en curso' : 'período histórico'}`}
        >
          <div className="space-y-5">
            <div>
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="stat-value">
                    {formatNumber(meta.cortados, 2)}
                    <span className="ml-1 text-base font-normal text-slate-500">
                      / {formatNumber(meta.meta.totales, 2)} m
                    </span>
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    {formatPercent(meta.porcentaje)} de la meta · {formatInteger(meta.ots_contadas)} OTs contadas
                  </p>
                </div>
                <p className="font-mono text-sm text-slate-300">
                  Proyección {formatNumber(meta.proyeccion_cierre, 2)} m
                </p>
              </div>
              <ProgressBar value={meta.porcentaje} tone={tonoMeta(meta.porcentaje)} className="mt-4" />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {[lineaPlacares, lineaCocinas].map((lineaMeta) =>
                lineaMeta ? (
                  <div
                    key={lineaMeta.linea}
                    className="rounded-lg border border-white/5 bg-white/[0.02] p-4"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <Badge tone={toneForLinea(lineaMeta.linea)}>{lineaMeta.linea}</Badge>
                      <span className="font-mono text-xs text-slate-300">
                        {formatPercent(lineaMeta.porcentaje)}
                      </span>
                    </div>
                    <p className="mt-3 font-mono text-xl text-white">
                      {formatNumber(lineaMeta.cortados, 2)}
                      <span className="ml-1 text-sm font-normal text-slate-500">
                        / {formatNumber(lineaMeta.meta, 2)} m
                      </span>
                    </p>
                    <ProgressBar
                      value={lineaMeta.porcentaje}
                      tone={lineaMeta.linea === 'Cocinas' ? 'cocinas' : 'placares'}
                      className="mt-3"
                    />
                  </div>
                ) : null,
              )}
            </div>

            <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-lg border border-white/5 bg-white/[0.02] p-3">
                <dt className="label">Ritmo diario</dt>
                <dd className="mt-1 font-mono text-base text-white">{formatNumber(meta.ritmo_diario, 2)} m</dd>
              </div>
              <div className="rounded-lg border border-white/5 bg-white/[0.02] p-3">
                <dt className="label">Días restantes</dt>
                <dd className="mt-1 font-mono text-base text-white">{meta.dias.restantes}</dd>
              </div>
              <div className="rounded-lg border border-white/5 bg-white/[0.02] p-3">
                <dt className="label">Proyección de cierre</dt>
                <dd className="mt-1 font-mono text-base text-white">{formatNumber(meta.proyeccion_cierre, 2)} m</dd>
              </div>
              <div className="rounded-lg border border-white/5 bg-white/[0.02] p-3">
                <dt className="label">Diferencia vs. meta</dt>
                <dd
                  className={`mt-1 font-mono text-base ${
                    (meta.diferencia_proyeccion ?? 0) >= 0 ? 'text-emerald-300' : 'text-red-300'
                  }`}
                >
                  {meta.diferencia_proyeccion === null
                    ? '—'
                    : `${meta.diferencia_proyeccion >= 0 ? '+' : ''}${formatNumber(meta.diferencia_proyeccion, 2)} m`}
                </dd>
              </div>
            </dl>
          </div>
        </Panel>

        {/* Estadísticas de piso */}
        <Panel title="Estado de planta" description="OTs por estado, alertas QMS y TPM crítico">
          <div className="grid grid-cols-2 gap-3">
            {(
              [
                { etiqueta: 'En Cola', valor: estadisticas.ots_por_estado['En Cola'], tone: 'neutral' },
                { etiqueta: 'En Producción', valor: estadisticas.ots_por_estado['En Producción'], tone: 'cian' },
                { etiqueta: 'Detenido', valor: estadisticas.ots_por_estado.Detenido, tone: 'danger' },
                {
                  etiqueta: 'Lista para Despacho',
                  valor: estadisticas.ots_por_estado['Lista para Despacho'],
                  tone: 'success',
                },
              ] as Array<{ etiqueta: string; valor: number; tone: BadgeTone }>
            ).map((item) => (
              <div key={item.etiqueta} className="rounded-lg border border-white/5 bg-white/[0.02] p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-slate-400">{item.etiqueta}</span>
                  <Badge tone={item.tone} dot>
                    {formatInteger(item.valor)}
                  </Badge>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-4 space-y-2">
            <div className="flex items-center justify-between gap-3 rounded-lg border border-white/5 bg-white/[0.02] px-3 py-2">
              <span className="flex items-center gap-2 text-xs text-slate-300">
                <QualityIcon className="h-4 w-4 text-red-300" />
                Alertas QMS abiertas
              </span>
              <span className="font-mono text-sm text-white">{formatInteger(estadisticas.qms_abiertas)}</span>
            </div>
            <div className="flex items-center justify-between gap-3 rounded-lg border border-white/5 bg-white/[0.02] px-3 py-2">
              <span className="flex items-center gap-2 text-xs text-slate-300">
                <MaintenanceIcon className="h-4 w-4 text-amber-300" />
                TPM en advertencia / crítico
              </span>
              <span className="font-mono text-sm text-white">
                {formatInteger(tpm.advertencias)} / {formatInteger(tpm.criticas)}
              </span>
            </div>
          </div>

          {tpm.maquinas.length > 0 ? (
            <ul className="mt-4 space-y-2 border-t border-white/10 pt-3">
              {tpm.maquinas.slice(0, 5).map((maquina) => (
                <li key={maquina.id} className="flex items-center justify-between gap-3 text-xs">
                  <span className="min-w-0 truncate text-slate-300">
                    {maquina.nombre_maquina}
                    <span className="ml-1 text-slate-500">· {maquina.nombre_sector}</span>
                  </span>
                  <Badge tone={maquina.estado === 'critico' ? 'danger' : 'warning'} dot>
                    {formatPercent(maquina.pct_uso)} uso
                  </Badge>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 rounded-lg border border-emerald-400/20 bg-emerald-400/5 px-3 py-2 text-xs text-emerald-200">
              Sin máquinas TPM en advertencia ni estado crítico.
            </p>
          )}
        </Panel>
      </div>

      {/* Filtros rápidos */}
      <Panel
        title="Filtros rápidos"
        description="Acotá la matriz por línea, subflujo especial, alerta o búsqueda de OT/cliente."
        actions={
          <Badge tone="cian" dot>
            {formatInteger(filtradas.length)} de {formatInteger(data.ordenes_flujo.length)} OTs
          </Badge>
        }
      >
        <div className="space-y-4">
          <div>
            <p className="label mb-2">Línea</p>
            <div className="flex flex-wrap gap-2">
              {(['Todas', 'Placares', 'Cocinas'] as const).map((valor) => (
                <FiltroBoton key={valor} activo={linea === valor} onClick={() => setLinea(valor)}>
                  {valor}
                </FiltroBoton>
              ))}
            </div>
          </div>

          <div>
            <p className="label mb-2">Subflujo especial</p>
            <div className="flex flex-wrap gap-2">
              {FILTROS_SUBFLUJO.map((filtro) => (
                <FiltroBoton
                  key={filtro.valor}
                  activo={subflujo === filtro.valor}
                  onClick={() => setSubflujo(filtro.valor)}
                >
                  {filtro.etiqueta}
                </FiltroBoton>
              ))}
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <label className="block">
              <span className="label">Estado / alerta</span>
              <select
                value={alerta}
                onChange={(event) => setAlerta(event.target.value as FiltroAlerta)}
                className="select mt-1.5"
              >
                <option value="todas">Todas las OTs activas</option>
                <option value="detenidas">Detenidas por QMS</option>
                <option value="vencidas">Fecha prometida vencida</option>
                <option value="qms">Con alertas QMS abiertas</option>
                <option value="panol">Con pañol pendiente</option>
                <option value="bloqueadas">Con bloqueos de flujo</option>
              </select>
            </label>

            <label className="block">
              <span className="label">Buscar OT / cliente / modelo</span>
              <input
                type="search"
                value={busqueda}
                onChange={(event) => setBusqueda(event.target.value)}
                placeholder="Ej. OT-1720, Pérez, Placard..."
                className="input mt-1.5"
              />
            </label>
          </div>
        </div>
      </Panel>

      {/* Piezas Especiales */}
      <Panel
        title="Piezas Especiales a medida"
        description="Seguimiento no lineal: cada pieza conserva su OT y su línea de origen. Las máquinas se marcan de forma independiente."
        actions={
          <Link href="/admin/seguimiento-piezas?tab=especiales" className="btn btn-ghost min-h-9 px-3 text-xs">
            Abrir seguimiento
          </Link>
        }
        bodyClassName="p-4"
      >
        {data.especiales.length === 0 ? (
          <p className="rounded-lg border border-emerald-400/20 bg-emerald-400/5 px-3 py-2 text-xs text-emerald-200">
            No hay piezas Especiales activas en este momento.
          </p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {data.especiales.map((pieza) => {
              const hechas = contarEtapasHechas(pieza.etapas_especiales);
              const pct = Math.round((hechas / TOTAL_MAQUINAS_ESPECIALES) * 100);
              return (
                <article
                  key={pieza.id}
                  className="rounded-xl border border-white/10 bg-white/[0.02] p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-mono text-sm font-semibold text-cian">{pieza.numero_ot}</p>
                      <p className="truncate text-xs text-slate-400">{pieza.cliente_nombre}</p>
                    </div>
                    <Badge tone={TONE_ESPECIAL[pieza.estado_especial] ?? 'neutral'} dot>
                      {pieza.estado_especial}
                    </Badge>
                  </div>
                  <p className="mt-2 truncate text-sm text-white">{pieza.tipo_pieza}</p>
                  <div className="mt-2 grid grid-cols-2 gap-1.5 text-[11px]">
                    <span className="text-slate-500">
                      Responsable{' '}
                      <span className="text-slate-200">
                        {pieza.operario_responsable_nombre ?? 'Sin asignar'}
                      </span>
                    </span>
                    <span className="text-slate-500">
                      Entrega <span className="text-slate-200">{formatDate(pieza.fecha_entrega)}</span>
                    </span>
                  </div>
                  <div className="mt-2">
                    <div className="flex justify-between text-[10px] text-slate-400">
                      <span>
                        Máquinas {hechas}/{TOTAL_MAQUINAS_ESPECIALES}
                      </span>
                      <span>{pct}%</span>
                    </div>
                    <ProgressBar value={pct} tone={pct === 100 ? 'success' : 'cian'} className="mt-1" />
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1 text-[10px] text-slate-400">
                    <Badge tone={pieza.linea_area === 'Cocinas' ? 'cocinas' : 'placares'}>
                      {pieza.linea_area ?? 'Sin línea'}
                    </Badge>
                    {pieza.ot_cliente ? <Badge tone="neutral">OT cliente {pieza.ot_cliente}</Badge> : null}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </Panel>

      {/* Piezas y trabajos de Lustre */}
      <Panel
        title="Piezas y trabajos de Lustre"
        description="Seguimiento granular de piezas a laquear: terminación, acabado, poro y procesos flexibles por trabajo."
        actions={
          <Link href="/admin/seguimiento-piezas?tab=lustre" className="btn btn-ghost min-h-9 px-3 text-xs">
            Abrir seguimiento
          </Link>
        }
        bodyClassName="p-4"
      >
        {data.lustres.length === 0 ? (
          <p className="rounded-lg border border-emerald-400/20 bg-emerald-400/5 px-3 py-2 text-xs text-emerald-200">
            No hay trabajos de Lustre activos en este momento.
          </p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {data.lustres.map((pieza) => {
              const hechas = contarEtapasLustreHechas(pieza.etapas_lustre);
              const pct = Math.round((hechas / TOTAL_ETAPAS_LUSTRE) * 100);
              return (
                <article
                  key={pieza.id}
                  className="rounded-xl border border-white/10 bg-white/[0.02] p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-mono text-sm font-semibold text-cian">{pieza.numero_ot}</p>
                      <p className="truncate text-xs text-slate-400">{pieza.cliente_nombre}</p>
                    </div>
                    <Badge tone={TONE_ESPECIAL[pieza.estado_lustre] ?? 'neutral'} dot>
                      {pieza.estado_lustre}
                    </Badge>
                  </div>
                  <p className="mt-2 truncate text-sm text-white">{pieza.tipo_pieza}</p>
                  <div className="mt-2 grid grid-cols-2 gap-1.5 text-[11px]">
                    <span className="text-slate-500">
                      Responsable{' '}
                      <span className="text-slate-200">
                        {pieza.operario_responsable_nombre ?? 'Sin asignar'}
                      </span>
                    </span>
                    <span className="text-slate-500">
                      Entrega <span className="text-slate-200">{formatDate(pieza.fecha_entrega)}</span>
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1 text-[10px]">
                    {pieza.termino ? <Badge tone="neutral">Tono {pieza.termino}</Badge> : null}
                    {pieza.acabado ? <Badge tone="neutral">{pieza.acabado}</Badge> : null}
                    {pieza.poro ? <Badge tone="neutral">Poro {pieza.poro}</Badge> : null}
                    {pieza.producto ? <Badge tone="neutral">{pieza.producto}</Badge> : null}
                  </div>
                  <div className="mt-2">
                    <div className="flex justify-between text-[10px] text-slate-400">
                      <span>
                        Procesos {hechas}/{TOTAL_ETAPAS_LUSTRE}
                      </span>
                      <span>{pct}%</span>
                    </div>
                    <ProgressBar value={pct} tone={pct === 100 ? 'success' : 'cian'} className="mt-1" />
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1 text-[10px] text-slate-400">
                    <Badge tone={pieza.linea_area === 'Cocinas' ? 'cocinas' : 'placares'}>
                      {pieza.linea_area ?? 'Sin línea'}
                    </Badge>
                    {pieza.ot_cliente ? <Badge tone="neutral">OT cliente {pieza.ot_cliente}</Badge> : null}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </Panel>

      {/* Matriz de flujo y subflujos */}
      <Panel
        title="Matriz de flujo y subflujos por OT"
        description="Avance troncal, sector actual, operario activo y estado individual de Vidrio, Lustre, Herrería y Especiales."
        bodyClassName="p-0"
      >
        {filtradas.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <p className="text-base font-semibold text-white">Sin OTs para los filtros actuales</p>
            <p className="mt-2 text-sm text-slate-400">
              Probá limpiar la búsqueda o seleccionar “Todas” las líneas y subflujos.
            </p>
          </div>
        ) : (
          <>
            {/* Tabla desktop */}
            <div className="hidden overflow-x-auto lg:block">
              <table className="data-table min-w-[1180px]">
                <caption className="sr-only">
                  Órdenes de trabajo activas con avance troncal y estado de subflujos
                </caption>
                <thead>
                  <tr>
                    <th scope="col">OT / Cliente</th>
                    <th scope="col">Línea</th>
                    <th scope="col">Avance troncal</th>
                    <th scope="col">Sector / Operario</th>
                    <th scope="col">Subflujos especiales</th>
                    <th scope="col">Alertas</th>
                    <th scope="col">Entrega</th>
                    <th scope="col">Accesos</th>
                  </tr>
                </thead>
                <tbody>
                  {filtradas.map((ot) => (
                    <tr key={ot.id}>
                      <td>
                        <Link
                          href={`/admin/oficina-tecnica/despiece?ot=${ot.id}`}
                          className="font-mono text-sm font-medium text-cian hover:text-cyan-300"
                        >
                          {ot.numero_ot}
                        </Link>
                        <p className="max-w-[210px] truncate text-sm text-white">{ot.cliente}</p>
                        <p className="max-w-[210px] truncate text-xs text-slate-500">
                          {ot.modelo || 'Sin modelo'}
                        </p>
                        <Badge tone={toneForEstadoOT(ot.estado_general)} dot className="mt-1.5">
                          {ot.estado_general}
                        </Badge>
                      </td>
                      <td>
                        <Badge tone={toneForLinea(ot.linea_area)}>{ot.linea_area}</Badge>
                        <p className="mt-1.5 font-mono text-xs text-slate-400">
                          {formatNumber(ot.metros_lineales, 2)} m
                        </p>
                      </td>
                      <td className="w-48">
                        <ProgressBar
                          value={ot.progreso_troncal.porcentaje}
                          tone={ot.linea_area === 'Cocinas' ? 'cocinas' : 'placares'}
                          showValue
                        />
                        <p className="mt-1.5 font-mono text-[11px] text-slate-400">
                          {ot.progreso_troncal.sectores_finalizados}/
                          {ot.progreso_troncal.sectores_requeridos} etapas troncales
                        </p>
                      </td>
                      <td>
                        <p className="text-sm text-white">
                          {ot.sector_actual?.nombre_corto ?? 'Sin etapa activa'}
                        </p>
                        <p className="text-xs text-slate-400">
                          {ot.operario_activo ?? 'Sin operario fichado'}
                        </p>
                        <p className="mt-1 font-mono text-[11px] text-slate-500">
                          {formatInteger(ot.minutos_acumulados)} min acumulados
                        </p>
                      </td>
                      <td>
                        <div className="grid gap-1.5">
                          {ot.subflujos.map((sub) => (
                            <SubflujoBadge key={sub.clave} sub={sub} />
                          ))}
                        </div>
                      </td>
                      <td>
                        <AlertasOT ot={ot} />
                        {ot.bloqueos.length > 0 ? (
                          <p className="mt-1.5 max-w-[190px] text-[11px] text-amber-200/80">
                            {ot.bloqueos[0]}
                          </p>
                        ) : null}
                      </td>
                      <td>
                        <p className="font-mono text-xs text-slate-300">
                          {formatDate(ot.fecha_prometida)}
                        </p>
                        <div className="mt-1.5">
                          <RetrasoBadge ot={ot} />
                        </div>
                      </td>
                      <td>
                        <AccionesOT ot={ot} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Tarjetas mobile / tablet */}
            <div className="grid gap-3 p-4 sm:grid-cols-2 lg:hidden">
              {filtradas.map((ot) => (
                <article key={ot.id} className="space-y-3 rounded-xl border border-white/10 bg-white/[0.02] p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Link
                        href={`/admin/oficina-tecnica/despiece?ot=${ot.id}`}
                        className="font-mono text-sm font-semibold text-cian"
                      >
                        {ot.numero_ot}
                      </Link>
                      <p className="truncate text-sm text-white">{ot.cliente}</p>
                      <p className="truncate text-xs text-slate-500">{ot.modelo || 'Sin modelo'}</p>
                    </div>
                    <Badge tone={toneForLinea(ot.linea_area)}>{ot.linea_area}</Badge>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone={toneForEstadoOT(ot.estado_general)} dot>
                      {ot.estado_general}
                    </Badge>
                    <RetrasoBadge ot={ot} />
                  </div>

                  <div>
                    <ProgressBar
                      value={ot.progreso_troncal.porcentaje}
                      tone={ot.linea_area === 'Cocinas' ? 'cocinas' : 'placares'}
                      showValue
                    />
                    <p className="mt-1 font-mono text-[11px] text-slate-400">
                      {ot.progreso_troncal.sectores_finalizados}/
                      {ot.progreso_troncal.sectores_requeridos} etapas troncales
                    </p>
                  </div>

                  <dl className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <dt className="text-slate-500">Sector actual</dt>
                      <dd className="text-slate-200">{ot.sector_actual?.nombre_corto ?? 'Sin etapa'}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Operario activo</dt>
                      <dd className="text-slate-200">{ot.operario_activo ?? 'Sin fichaje'}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Minutos acumulados</dt>
                      <dd className="font-mono text-slate-200">{formatInteger(ot.minutos_acumulados)}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Entrega</dt>
                      <dd className="font-mono text-slate-200">{formatDate(ot.fecha_prometida)}</dd>
                    </div>
                  </dl>

                  <div className="grid gap-1.5">
                    {ot.subflujos.map((sub) => (
                      <SubflujoBadge key={sub.clave} sub={sub} />
                    ))}
                  </div>

                  <AlertasOT ot={ot} />
                  <AccionesOT ot={ot} />
                </article>
              ))}
            </div>
          </>
        )}
      </Panel>

      {/* Desglose de piezas, módulos y subprocesos por OT */}
      <Panel
        title="Desglose de piezas y subprocesos por OT"
        description="Estado consolidado de piezas por OT: troncal, Vidrio, Lustre, Herrería, Especiales y Mecanizado."
        bodyClassName="p-4"
      >
        {data.piezas_por_ot.length === 0 ? (
          <p className="rounded-lg border border-white/10 bg-white/[0.02] px-3 py-2 text-xs text-slate-400">
            No hay piezas de seguimiento registradas para las OTs activas.
          </p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {data.piezas_por_ot.map((ot) => {
              const pct = ot.total > 0 ? Math.round((ot.listas / ot.total) * 100) : 0;
              return (
                <article key={`${ot.ot_id}-${ot.numero_ot}`} className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link
                        href={`/admin/oficina-tecnica/despiece?ot=${ot.ot_id}`}
                        className="font-mono text-sm font-semibold text-cian hover:text-cyan-300"
                      >
                        {ot.numero_ot}
                      </Link>
                      <p className="truncate text-xs text-slate-400">{ot.cliente}</p>
                    </div>
                    <Badge tone={toneForLinea(ot.linea_area)}>{ot.linea_area}</Badge>
                  </div>

                  <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                    <span>
                      Listas {ot.listas}/{ot.total} piezas
                    </span>
                    <span>{pct}%</span>
                  </div>
                  <ProgressBar
                    value={pct}
                    tone={pct === 100 ? 'success' : pct >= 50 ? 'cian' : 'warning'}
                    className="mt-1"
                  />

                  <div className="mt-2 flex flex-wrap gap-1">
                    {ot.por_subproceso.map((sub) => (
                      <Badge
                        key={sub.subproceso}
                        tone={sub.pendientes === 0 ? 'success' : sub.listas > 0 ? 'warning' : 'neutral'}
                      >
                        {sub.subproceso}: {sub.listas}/{sub.total}
                      </Badge>
                    ))}
                    {ot.especiales > 0 ? (
                      <Badge tone={ot.especiales_completadas === ot.especiales ? 'success' : 'cian'}>
                        Especiales {ot.especiales_completadas}/{ot.especiales}
                      </Badge>
                    ) : null}
                    {ot.por_modulo.map((modulo) => (
                      <Badge key={modulo.modulo} tone={modulo.listas === modulo.total ? 'success' : 'neutral'}>
                        {modulo.modulo}: {modulo.listas}/{modulo.total}
                      </Badge>
                    ))}
                  </div>

                  <details className="mt-2">
                    <summary className="cursor-pointer text-[11px] text-slate-400 hover:text-slate-200">
                      Ver piezas ({ot.piezas.length})
                    </summary>
                    <ul className="mt-1.5 space-y-1">
                      {ot.piezas.map((pieza) => (
                        <li key={pieza.id} className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="min-w-0 truncate text-slate-300">
                            {pieza.tipo_pieza}
                            <span className="ml-1 text-slate-500">
                              · {pieza.subproceso ?? 'Troncal'}
                              {pieza.modulo_nombre ? ` · ${pieza.modulo_nombre}` : ''}
                            </span>
                          </span>
                          <span className="shrink-0 font-mono text-slate-400">
                            {pieza.estado_lustre ?? pieza.estado_especial ?? pieza.estado_completitud}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </details>
                </article>
              );
            })}
          </div>
        )}
      </Panel>
    </div>
  );
}
