import { BrandMark } from '@/components/icons';

/** Skeleton de carga del área administrativa, coherente con el tema oscuro. */
export default function AdminLoading() {
  return (
    <div className="animate-pulse space-y-4" aria-busy="true" aria-live="polite">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/[0.03] text-slate-600">
          <BrandMark className="h-5 w-5" />
        </span>
        <div className="space-y-2">
          <div className="h-3 w-40 rounded bg-white/10" />
          <div className="h-2 w-64 rounded bg-white/5" />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="rounded-xl border border-white/10 bg-white/[0.02] p-4">
            <div className="h-2 w-24 rounded bg-white/10" />
            <div className="mt-3 h-6 w-16 rounded bg-white/10" />
            <div className="mt-2 h-2 w-32 rounded bg-white/5" />
          </div>
        ))}
      </div>
      <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4">
        <div className="h-3 w-48 rounded bg-white/10" />
        <div className="mt-4 space-y-3">
          {Array.from({ length: 5 }).map((_, index) => (
            <div key={index} className="h-8 rounded bg-white/5" />
          ))}
        </div>
      </div>
      <span className="sr-only">Cargando información de planta…</span>
    </div>
  );
}
