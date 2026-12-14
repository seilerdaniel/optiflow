import { NextResponse } from 'next/server';

import { parseIdPositivo, requerirGestion } from '@/lib/seguimiento/helpers';
import { validarItemMuro } from '@/lib/muro-especiales/dominio';
import {
  ErrorMuro,
  actualizarItemMuro,
  archivarItemMuro,
  obtenerItemMuro,
} from '@/lib/muro-especiales/servicio';

export const dynamic = 'force-dynamic';

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requerirGestion();
  if (auth.error || !auth.sesion) return auth.error!;

  const { id } = await params;
  const itemId = parseIdPositivo(id);
  if (!itemId) return NextResponse.json({ error: 'ID inválido.' }, { status: 400 });

  const body = await request.json().catch(() => null);
  const validacion = validarItemMuro(body, 'editar');
  if (!validacion.ok) {
    return NextResponse.json({ error: validacion.error }, { status: 400 });
  }

  try {
    const item = await actualizarItemMuro(
      itemId,
      validacion.datos,
      validacion.campos,
      auth.sesion,
    );
    return NextResponse.json({ ok: true, item });
  } catch (error) {
    if (error instanceof ErrorMuro) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('[muro-especiales] error al actualizar', error);
    return NextResponse.json(
      { error: 'No se pudo actualizar el ítem del muro.' },
      { status: 500 },
    );
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requerirGestion();
  if (auth.error || !auth.sesion) return auth.error!;

  const { id } = await params;
  const itemId = parseIdPositivo(id);
  if (!itemId) return NextResponse.json({ error: 'ID inválido.' }, { status: 400 });

  try {
    const existente = await obtenerItemMuro(itemId);
    if (!existente) {
      return NextResponse.json({ error: 'Ítem del muro no encontrado.' }, { status: 404 });
    }
    await archivarItemMuro(itemId, auth.sesion);
    return NextResponse.json({ ok: true, id: itemId, archivado: true });
  } catch (error) {
    if (error instanceof ErrorMuro) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('[muro-especiales] error al archivar', error);
    return NextResponse.json({ error: 'No se pudo archivar el ítem.' }, { status: 500 });
  }
}
