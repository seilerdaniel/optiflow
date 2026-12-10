// app/login/page.tsx
import { redirect } from 'next/navigation';
import { obtenerSesionActual } from '@/lib/auth/session';
// Cambiamos la ruta de importación para usar tu alias '@' que apunta a la raíz
import LoginForm from '@/components/auth/LoginForm'; 

export const metadata = { title: 'Iniciar Sesión' };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ siguiente?: string }>;
}) {
  const sesion = await obtenerSesionActual();
  const params = await searchParams;

  if (sesion) {
    redirect(params.siguiente || '/terminal');
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-16">
      <div className="panel w-full max-w-md p-8 relative overflow-hidden">
        <div className="absolute -top-20 -right-20 h-40 w-40 rounded-full bg-cian/10 blur-3xl"></div>
        
        <div className="mb-8 text-center relative z-10">
          <h1 className="text-3xl font-bold tracking-tight text-white">
            OptiFlow
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            Inicia sesión para acceder a la Terminal
          </p>
        </div>
        
        <div className="relative z-10">
          {/* Aquí usamos el componente importado */}
          <LoginForm siguiente={params.siguiente} />
        </div>
      </div>
    </main>
  );
}