import { NextResponse } from 'next/server';

import { tieneCapacidad } from '@/lib/auth/permisos';
import { obtenerSesionActual } from '@/lib/auth/session';
import {
  actualizarCatalogo,
  eliminarCatalogo,
  esConflictoUnico,
  esTablaFaltante,
  obtenerCatalogo,
  validarCatalogo,
} from '@/lib/configuracion/catalogos';

async function autorizar() {
  const sesion = await obtenerSesionActual();
  if (!sesion) {
    return {
      error: NextResponse.json({ error: 'No autenticado.' }, { status: 401 }),
    };
  }
  if (!tieneCapacidad(sesion.rol, 'configurar_planta')) {
    return {
      error: NextResponse.json(
        { error: 'Sin permisos para editar catálogos operativos.' },
        { status: 403 },
      ),
    };
  }
  return { error: null };
}

function parsearId(id: string): number | null {
  return /^\d+$/.test(id) ? Number(id) : null;
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await autorizar();
  if (auth.error) return auth.error;

  const { id } = await params;
  const catalogoId = parsearId(id);
  if (!catalogoId) {
    return NextResponse.json({ error: 'Identificador de catálogo inválido.' }, { status: 400 });
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json({ error: 'El cuerpo de la solicitud es inválido.' }, { status: 400 });
  }

  try {
    const actual = await obtenerCatalogo(catalogoId);
    if (!actual) {
      return NextResponse.json({ error: 'Ítem de catálogo no encontrado.' }, { status: 404 });
    }

    const validacion = validarCatalogo(
      {
        ...body,
        tipo: actual.tipo,
        nombre: body.nombre ?? actual.nombre,
        activo: body.activo ?? actual.activo,
        aplica_reproceso: body.aplica_reproceso ?? actual.aplica_reproceso,
        orden: body.orden ?? actual.orden,
      },
      actual.tipo,
    );
    if (!validacion.ok) {
      return NextResponse.json({ error: validacion.error }, { status: validacion.status });
    }

    const catalogo = await actualizarCatalogo(catalogoId, validacion.datos);
    if (!catalogo) {
      return NextResponse.json({ error: 'Ítem de catálogo no encontrado.' }, { status: 404 });
    }

    return NextResponse.json({ catalogo });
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
    console.error('[PATCH /api/catalogos/[id]]', error);
    return NextResponse.json({ error: 'No se pudo actualizar el ítem del catálogo.' }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await autorizar();
  if (auth.error) return auth.error;

  const { id } = await params;
  const catalogoId = parsearId(id);
  if (!catalogoId) {
    return NextResponse.json({ error: 'Identificador de catálogo inválido.' }, { status: 400 });
  }

  try {
    const eliminado = await eliminarCatalogo(catalogoId);
    if (!eliminado) {
      return NextResponse.json({ error: 'Ítem de catálogo no encontrado.' }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (esTablaFaltante(error)) {
      return NextResponse.json(
        {
          error:
            'La tabla de catálogos no existe. Aplicá la migración con "npm run migrar:configuracion".',
        },
        { status: 503 },
      );
    }
    console.error('[DELETE /api/catalogos/[id]]', error);
    return NextResponse.json({ error: 'No se pudo eliminar el ítem del catálogo.' }, { status: 500 });
  }
}
