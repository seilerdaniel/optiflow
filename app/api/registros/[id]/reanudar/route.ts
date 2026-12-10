import { NextResponse } from 'next/server';
import { and, eq, isNull } from 'drizzle-orm';
import { db } from '@/lib/db';
import { eventosPausa, registrosTiempos } from '@/lib/db/schema';
import { obtenerSesionActual } from '@/lib/auth/session';
import { puedeOperarRegistro } from '@/lib/auth/acceso-registros';
import { mapearRegistroAPI } from '@/lib/flujo/servicio';

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });

  const { id } = await params;
  const regId = Number(id);

  const [reg] = await db
    .select()
    .from(registrosTiempos)
    .where(eq(registrosTiempos.id, regId))
    .limit(1);

  if (!reg) return NextResponse.json({ error: 'Registro no encontrado.' }, { status: 404 });
  if (!puedeOperarRegistro(sesion, reg.operarioNombre)) {
    return NextResponse.json(
      { error: 'No podés operar una etapa de otro operario.' },
      { status: 403 },
    );
  }
  if (reg.estadoEtapa !== 'Pausado') {
    return NextResponse.json({ error: 'La etapa no está pausada.' }, { status: 409 });
  }

  const ahora = new Date();
  const segTranscurridos = reg.pausaInicio
    ? Math.max(0, (ahora.getTime() - reg.pausaInicio.getTime()) / 1000)
    : 0;

  await db
    .update(eventosPausa)
    .set({ finPausa: ahora, segundos: segTranscurridos })
    .where(and(eq(eventosPausa.registroId, regId), isNull(eventosPausa.finPausa)));

  const [actualizado] = await db
    .update(registrosTiempos)
    .set({
      estadoEtapa: 'En Proceso',
      pausaInicio: null,
      segundosPausados: (reg.segundosPausados ?? 0) + segTranscurridos,
      fechaActualizacion: ahora,
    })
    .where(eq(registrosTiempos.id, regId))
    .returning();

  return NextResponse.json({ registro: mapearRegistroAPI(actualizado) });
}