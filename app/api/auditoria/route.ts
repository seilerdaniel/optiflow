import { NextResponse } from 'next/server';

import { tieneCapacidad } from '@/lib/auth/permisos';
import { obtenerSesionActual } from '@/lib/auth/session';
import { leerAuditoria } from '@/lib/configuracion/auditoria';

export async function GET(request: Request) {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });

  if (!tieneCapacidad(sesion.rol, 'ver_auditoria')) {
    return NextResponse.json(
      { error: 'Sin permisos para ver la auditoría del sistema.' },
      { status: 403 },
    );
  }

  const { searchParams } = new URL(request.url);
  const limiteParam = Number(searchParams.get('limite') ?? '50');
  const limite = Number.isFinite(limiteParam)
    ? Math.min(Math.max(Math.trunc(limiteParam), 1), 200)
    : 50;

  try {
    const data = await leerAuditoria(limite);

    if (searchParams.get('formato') === 'json') {
      const cuerpo = JSON.stringify(data, null, 2);
      return new NextResponse(cuerpo, {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': `attachment; filename="optiflow-auditoria-${new Date()
            .toISOString()
            .slice(0, 10)}.json"`,
          'Cache-Control': 'no-store',
        },
      });
    }

    return NextResponse.json(data);
  } catch (error) {
    console.error('[GET /api/auditoria]', error);
    return NextResponse.json(
      { error: 'No se pudo leer la auditoría del sistema.' },
      { status: 500 },
    );
  }
}
