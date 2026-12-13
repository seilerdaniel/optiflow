'use client';

import { useEffect } from 'react';

import { AlertIcon, BrandMark } from '@/components/icons';

/**
 * Boundary global de errores. Mantiene el diseño oscuro de OptiFlow y no
 * expone detalles internos: sólo un mensaje estable y la opción de reintentar.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[app/error]', error);
  }, [error]);

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-16">
      <div className="panel w-full max-w-lg p-8 text-center" role="alert">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-cocinas/30 bg-cocinas/10 text-red-200">
          <AlertIcon className="h-7 w-7" />
        </span>
        <p className="mt-5 font-mono text-[11px] uppercase tracking-[0.2em] text-red-300">
          Error inesperado
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-white">
          Algo salió mal
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-400">
          La pantalla no pudo completarse. Podés reintentar la operación; si el problema
          persiste, revisá el log del servidor o avisá a un administrador.
        </p>
        {error.digest ? (
          <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.14em] text-slate-600">
            Referencia: {error.digest}
          </p>
        ) : null}
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button type="button" onClick={reset} className="btn btn-primary">
            Reintentar
          </button>
          <a className="btn btn-ghost" href="/admin/dashboard">
            Ir al dashboard
          </a>
        </div>
        <span className="mt-6 flex items-center justify-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-slate-600">
          <BrandMark className="h-4 w-4" /> OptiFlow
        </span>
      </div>
    </main>
  );
}
