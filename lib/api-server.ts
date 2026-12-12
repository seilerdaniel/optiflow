import { ApiError, SessionConflictError } from '@/lib/api';
import type {
  ConfiguracionResponse,
  DespieceOT,
  EstadoPlanta,
  MaterialCatalogoResponse,
  MetricasObjetivo,
  OperariosResponse,
  OrdenesResponse,
  QMSResponse,
  SectoresResponse,
  TPMResponse,
  UsuarioActualResponse,
} from '@/types/optiflow';

import { GET as routeObjetivoCorte } from '@/app/api/metricas/objetivo-corte/route';
import { GET as routeEstado } from '@/app/api/estado/route';
import { GET as routeOrdenes } from '@/app/api/ordenes/route';
import { GET as routeSectores } from '@/app/api/sectores/route';
import { GET as routeOperarios } from '@/app/api/operarios/route';
import { GET as routeMateriales } from '@/app/api/materiales/catalogo/route';
import { GET as routeQMS } from '@/app/api/qms/no-conformidades/route';
import { GET as routeTPM } from '@/app/api/tpm/route';
import { GET as routeUsuario } from '@/app/api/auth/usuario/route';
import { GET as routeResumenEncargados } from '@/app/api/encargados/resumen/route';
import { GET as routeDespiece } from '@/app/api/ot/[id]/despiece/route';
import { GET as routeConfiguracion } from '@/app/api/configuracion/route';

export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; status: number | null; detail: unknown };

type ContextoRuta = { params: Promise<Record<string, string>> };
type ManejadorRuta = (request: Request, contexto: ContextoRuta) => Promise<Response>;

/**
 * Los Server Components ya no dependen del API legado en 127.0.0.1:3000.
 * Se invocan directamente los route handlers internos (que siguen validando
 * sesión y permisos) y se reutiliza su misma serialización JSON.
 */
const RUTAS_GET: Record<string, ManejadorRuta | undefined> = {
  '/api/metricas/objetivo-corte': routeObjetivoCorte as unknown as ManejadorRuta,
  '/api/estado': routeEstado as unknown as ManejadorRuta,
  '/api/ordenes': routeOrdenes as unknown as ManejadorRuta,
  '/api/sectores': routeSectores as unknown as ManejadorRuta,
  '/api/operarios': routeOperarios as unknown as ManejadorRuta,
  '/api/materiales/catalogo': routeMateriales as unknown as ManejadorRuta,
  '/api/qms/no-conformidades': routeQMS as unknown as ManejadorRuta,
  '/api/tpm': routeTPM as unknown as ManejadorRuta,
  '/api/auth/usuario': routeUsuario as unknown as ManejadorRuta,
  '/api/encargados/resumen': routeResumenEncargados as unknown as ManejadorRuta,
  '/api/configuracion': routeConfiguracion as unknown as ManejadorRuta,
};

const RUTA_DESPECE = /^\/api\/ot\/(\d+)\/despiece$/;

function esRegistro(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null;
}

function mensajeError(payload: unknown, status: number): string {
  if (esRegistro(payload) && typeof payload.error === 'string' && payload.error.trim()) {
    return payload.error;
  }
  return `La ruta interna respondió con estado ${status}.`;
}

function resolverRuta(pathname: string): { manejador: ManejadorRuta; params: Record<string, string> } | null {
  const manejador = RUTAS_GET[pathname];
  if (manejador) return { manejador, params: {} };

  const despiece = RUTA_DESPECE.exec(pathname);
  if (despiece) {
    return { manejador: routeDespiece as unknown as ManejadorRuta, params: { id: despiece[1] } };
  }

  return null;
}

/**
 * Server-side data access sin salto HTTP: resuelve el handler interno en el
 * mismo proceso y devuelve su JSON tipado.
 */
export async function serverFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const metodo = (init.method ?? 'GET').toUpperCase();
  if (metodo !== 'GET') {
    throw new ApiError('serverFetch solo admite lecturas GET.', 405);
  }

  const url = new URL(path.startsWith('/') ? path : `/${path}`, 'http://interno.local');
  const ruta = resolverRuta(url.pathname);
  if (!ruta) {
    throw new ApiError(`Ruta interna no soportada: ${url.pathname}`, 404);
  }

  const request = new Request(url, {
    method: 'GET',
    headers: init.headers as HeadersInit | undefined,
  });

  const response = await ruta.manejador(request, { params: Promise.resolve(ruta.params) });
  const text = await response.text();

  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text) as unknown;
    } catch {
      payload = text;
    }
  }

  if (response.status === 409) {
    throw new SessionConflictError(
      mensajeError(payload, response.status),
      esRegistro(payload) && 'detalle' in payload ? payload.detalle : payload,
    );
  }

  if (!response.ok) {
    const detail = esRegistro(payload) && 'detalle' in payload ? payload.detalle : null;
    throw new ApiError(mensajeError(payload, response.status), response.status, detail);
  }

  return payload as T;
}

export async function safeServerFetch<T>(path: string, init: RequestInit = {}): Promise<ApiResult<T>> {
  try {
    return { ok: true, data: await serverFetch<T>(path, init) };
  } catch (error) {
    if (error instanceof ApiError) {
      return {
        ok: false,
        error: error.message,
        status: error.status,
        detail: error.detail,
      };
    }

    return {
      ok: false,
      error: 'Error inesperado al consultar los datos internos.',
      status: null,
      detail: error,
    };
  }
}

export function isAuthError(result: ApiResult<unknown>): boolean {
  return !result.ok && result.status === 401;
}

export function isConnectionError(result: ApiResult<unknown>): boolean {
  return !result.ok && result.status === 0;
}

/* ------------------------------------------------------------------ */
/* Lecturas tipadas                                                    */
/* ------------------------------------------------------------------ */

export function getObjetivoCorte(periodo?: string): Promise<MetricasObjetivo> {
  const query = periodo ? `?periodo=${encodeURIComponent(periodo)}` : '';
  return serverFetch<MetricasObjetivo>(`/api/metricas/objetivo-corte${query}`);
}

export function getEstadoPlanta(): Promise<EstadoPlanta> {
  return serverFetch<EstadoPlanta>('/api/estado');
}

export function getOrdenes(query = ''): Promise<OrdenesResponse> {
  return serverFetch<OrdenesResponse>(`/api/ordenes${query}`);
}

export function getSectores(todos = false): Promise<SectoresResponse> {
  return serverFetch<SectoresResponse>(`/api/sectores${todos ? '?todos=1' : ''}`);
}

export function getOperarios(todos = true): Promise<OperariosResponse> {
  return serverFetch<OperariosResponse>(`/api/operarios${todos ? '?todos=1' : ''}`);
}

export function getMaterialesCatalogo(query = ''): Promise<MaterialCatalogoResponse> {
  return serverFetch<MaterialCatalogoResponse>(`/api/materiales/catalogo${query}`);
}

export function getQMS(query = ''): Promise<QMSResponse> {
  return serverFetch<QMSResponse>(`/api/qms/no-conformidades${query}`);
}

export function getTPM(): Promise<TPMResponse> {
  return serverFetch<TPMResponse>('/api/tpm');
}

export function getDespiece(otId: number): Promise<DespieceOT> {
  return serverFetch<DespieceOT>(`/api/ot/${otId}/despiece`);
}

export function getUsuarioActual(): Promise<UsuarioActualResponse> {
  return serverFetch<UsuarioActualResponse>('/api/auth/usuario');
}
