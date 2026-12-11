/** Error uniforme para 401/403 en los client components de seguimiento. */
export class ErrorAutorizacion extends Error {
  readonly status: 401 | 403;

  constructor(status: 401 | 403, message: string) {
    super(message);
    this.name = 'ErrorAutorizacion';
    this.status = status;
  }
}

function mensajeDePayload(payload: unknown, status: number): string {
  if (
    typeof payload === 'object' &&
    payload !== null &&
    'error' in payload &&
    typeof (payload as { error?: unknown }).error === 'string'
  ) {
    return (payload as { error: string }).error;
  }
  return `El servidor respondió con estado ${status}.`;
}

export async function fetchJson<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Accept', 'application/json');
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(url, {
    ...init,
    headers,
    cache: init.cache ?? 'no-store',
  });

  const text = await response.text();
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text) as unknown;
    } catch {
      payload = text;
    }
  }

  if (response.status === 401) {
    throw new ErrorAutorizacion(
      401,
      'Tu sesión venció o no es válida. Volvé a iniciar sesión para continuar.',
    );
  }

  if (response.status === 403) {
    throw new ErrorAutorizacion(
      403,
      'Tu rol no tiene permisos para esta operación de seguimiento.',
    );
  }

  if (!response.ok) {
    throw new Error(mensajeDePayload(payload, response.status));
  }

  return payload as T;
}
