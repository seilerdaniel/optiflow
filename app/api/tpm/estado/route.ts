import { NextResponse } from 'next/server';

import { GET as getTpm } from '../route';

export async function GET() {
  try {
    const res = await getTpm();
    if (!res.ok) return res;

    const data = (await res.json()) as { maquinas?: Array<{ activo: boolean; estado: string }> };
    const activas = (data.maquinas ?? []).filter((m) => m.activo);

    return NextResponse.json({
      maquinas: activas,
      criticas: activas.filter((m) => m.estado === 'critico'),
      advertencias: activas.filter((m) => m.estado === 'advertencia'),
    });
  } catch (error) {
    console.error('[TPM GET estado]', error);
    return NextResponse.json(
      { error: 'No se pudo obtener el estado preventivo. Intentá nuevamente.' },
      { status: 500 },
    );
  }
}
