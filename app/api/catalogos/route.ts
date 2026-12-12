import { NextResponse } from 'next/server';

import { tieneCapacidad } from '@/lib/auth/permisos';
import { obtenerSesionActual } from '@/lib/auth/session';
import {
  crearCatalogo,
  esConflictoUnico,
  esTipoCatalogo,
  leerCatalogos,
  validarCatalogo,
} from '@/lib/configuracion/catalogos';

function esTablaFaltante(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === '42P01'
  );
}

export async function GET(request: Request) {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const tipoRaw = searchParams.get('tipo');
  const tipo = tipoRaw && esTipoCatalogo(tipoRaw) ? tipoRaw : undefined;
  if (tipoRaw && !tipo) {
    return NextResponse.json({ error: 'Tipo de catálogo inválido.' }, { status: 400 });
  }

  const todos = searchParams.get('todos') === '1';
  if (todos && !tieneCapacidad(sesion.rol, 'configurar_planta')) {
    return NextResponse.json(
      { error: 'Sin permisos para ver catálogos inactivos.' },
      { status: 403 },
    );
  }

  try {
    const data = await leerCatalogos({ tipo, incluirInactivos: todos });
    return NextResponse.json(data);
  } catch (error) {
    console.error('[GET /api/catalogos]', error);
    return NextResponse.json({ error: 'No se pudieron leer los catálogos.' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });
  if (!tieneCapacidad(sesion.rol, 'configurar_planta')) {
    return NextResponse.json(
      { error: 'Sin permisos para editar catálogos operativos.' },
      { status: 403 },
    );
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json({ error: 'El cuerpo de la solicitud es inválido.' }, { status: 400 });
  }

  const validacion = validarCatalogo(body);
  if (!validacion.ok) {
    return NextResponse.json({ error: validacion.error }, { status: validacion.status });
  }

  try {
    const catalogo = await crearCatalogo(validacion.datos);
    return NextResponse.json({ catalogo }, { status: 201 });
  } catch (error) {
    if (esConflictoUnico(error)) {
      return NextResponse.json(
        { error: 'Ya existe un ítem con ese nombre en el catálogo.' },
        { status: 409 },
      );
    }
    if (esTablaFaltante(error)) {
      return NextResponse.json(
        {
          error:
            'La tabla de catálogos no existe. Aplicá la migración con "npm run migrar:configuracion".',
        },
        { status: 503 },
      );
    }
    console.error('[POST /api/catalogos]', error);
    return NextResponse.json({ error: 'No se pudo crear el ítem del catálogo.' }, { status: 500 });
  }
}
