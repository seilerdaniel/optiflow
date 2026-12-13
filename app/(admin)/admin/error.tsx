'use client';

import { useEffect } from 'react';

import { AlertIcon } from '@/components/icons';

/** Boundary de errores del área administrativa (conserva sidebar y layout). */
export default function AdminError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[admin/error]', error);
  }, [error]);

  return (
    <div className="panel mx-auto w-full max-w-2xl p-8 text-center" role="alert">
      <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-cocinas/30 bg-cocinas/10 text-red-200">
        <AlertIcon className="h-6 w-6" />
      </span>
      <h1 className="mt-4 text-xl font-semibold tracking-tight text-white">
        No se pudo cargar esta sección
      </h1>
      <p className="mt-2 text-sm leading-6 text-slate-400">
        El panel encontró un error al consultar los datos. Reintentá la carga o volvé al
        dashboard. Las demás secciones siguen disponibles.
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
          Volver al dashboard
        </a>
      </div>
    </div>
  );
}
