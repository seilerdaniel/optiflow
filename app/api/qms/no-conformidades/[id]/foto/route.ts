import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';

import { db } from '@/lib/db';
import { noConformidades } from '@/lib/db/schema';
import { obtenerSesionActual } from '@/lib/auth/session';
import { parseIdPositivo } from '@/lib/qms/validacion';

/**
 * Lectura puntual de la evidencia fotográfica de una NC.
 *
 * El listado general nunca trae `foto_url` (puede ser un data-URI de varios MB);
 * la foto se pide sólo cuando el detalle la necesita.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });

  const { id: idRaw } = await params;
  const id = parseIdPositivo(idRaw);
  if (!id) {
    return NextResponse.json({ error: 'El ID de la no conformidad no es válido.' }, { status: 400 });
  }

  try {
    const [fila] = await db
      .select({ id: noConformidades.id, fotoUrl: noConformidades.fotoUrl })
      .from(noConformidades)
      .where(eq(noConformidades.id, id))
      .limit(1);

    if (!fila) {
      return NextResponse.json({ error: 'La no conformidad no existe.' }, { status: 404 });
    }
    if (!fila.fotoUrl) {
      return NextResponse.json(
        { error: 'La no conformidad no tiene evidencia fotográfica.' },
        { status: 404 },
      );
    }

    return NextResponse.json(
      { id: fila.id, tiene_foto: true, foto_url: fila.fotoUrl },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (error) {
    console.error('[QMS GET foto]', error);
    return NextResponse.json(
      { error: 'No se pudo obtener la evidencia fotográfica.' },
      { status: 500 },
    );
  }
}
