import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { obtenerSesionActual } from '@/lib/auth/session';
import { TerminalFichaje } from '@/components/terminal/TerminalFichaje';
import { TutorialGuiado } from '@/components/tutorial/TutorialGuiado';

export const metadata: Metadata = { title: 'Terminal de planta' };
export const dynamic = 'force-dynamic';

interface TerminalPageProps {
  searchParams: Promise<{ ot?: string | string[] }>;
}

export default async function TerminalPage({ searchParams }: TerminalPageProps) {
  const sesion = await obtenerSesionActual();
  if (!sesion) {
    redirect('/login?siguiente=/terminal');
  }

  const params = await searchParams;
  const raw = Array.isArray(params.ot) ? params.ot[0] : params.ot;
  const trimmed = raw?.trim();
  const initialOt = trimmed && /^\d+$/.test(trimmed) ? Number(trimmed) : null;

  const variante = sesion.rol === 'operario' ? 'terminal' : 'oficina';

  return (
    <>
      <TerminalFichaje initialOt={initialOt} />
      <TutorialGuiado rol={sesion.rol} usuarioId={sesion.id} variante={variante} />
    </>
  );
}
