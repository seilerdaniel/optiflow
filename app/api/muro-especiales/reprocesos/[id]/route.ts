import { NextResponse } from 'next/server';

import { parseIdPositivo, requerirGestion } from '@/lib/seguimiento/helpers';
import { validarReprocesoMuro } from '@/lib/muro-especiales/dominio';
import { ErrorMuro, actualizarReproceso } from '@/lib/muro-especiales/servicio';

export const dynamic = 'force-dynamic';

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requerirGestion();
  if (auth.error || !auth.sesion) return auth.error!;

  const { id } = await params;
  const reprocesoId = parseIdPositivo(id);
  if (!reprocesoId) return NextResponse.json({ error: 'ID inválido.' }, { status: 400 });

  const body = await request.json().catch(() => null);
  const validacion = validarReprocesoMuro(body, 'editar');
  if (!validacion.ok) {
    return NextResponse.json({ error: validacion.error }, { status: 400 });
  }

  try {
    const reproceso = await actualizarReproceso(
      reprocesoId,
      validacion.datos,
      validacion.campos,
      auth.sesion,
    );
    return NextResponse.json({ ok: true, reproceso });
  } catch (error) {
    if (error instanceof ErrorMuro) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('[muro-especiales] error al actualizar reproceso', error);
    return NextResponse.json({ error: 'No se pudo actualizar el reproceso.' }, { status: 500 });
  }
}
