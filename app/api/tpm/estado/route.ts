import { NextResponse } from 'next/server';
import { GET as getTpm } from '../route';

export async function GET() {
  const res = await getTpm();
  if (!res.ok) return res;
  const data = await res.json();
  const activas = (data.maquinas ?? []).filter((m: { activo: boolean }) => m.activo);
  return NextResponse.json({
    maquinas: activas,
    criticas: activas.filter((m: { estado: string }) => m.estado === 'critico'),
    advertencias: activas.filter((m: { estado: string }) => m.estado === 'advertencia'),
  });
}