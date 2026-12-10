import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { eventosPausa, registrosTiempos } from '@/lib/db/schema';
import { obtenerSesionActual } from '@/lib/auth/session';
import { puedeOperarRegistro } from '@/lib/auth/acceso-registros';
import { mapearRegistroAPI } from '@/lib/flujo/servicio';

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });

  const { id } = await params;
  const regId = Number(id);
  const body = await request.json().catch(() => ({}));
  const motivo = String(body.motivo_pausa ?? 'Otro').trim();
  const observacion = body.observacion ? String(body.observacion).trim() : null;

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
  if (reg.estadoEtapa !== 'En Proceso') {
    return NextResponse.json({ error: 'Solo se puede pausar una etapa en proceso.' }, { status: 409 });
  }

  const ahora = new Date();
  await db.insert(eventosPausa).values({
    registroId: regId,
    motivoPausa: motivo,
    observacion,
    inicioPausa: ahora,
    segundos: 0,
    fechaCreacion: ahora,
  });

  const [actualizado] = await db
    .update(registrosTiempos)
    .set({
      estadoEtapa: 'Pausado',
      motivoPausa: motivo,
      observacion: observacion ?? reg.observacion,
      pausaInicio: ahora,
      fechaActualizacion: ahora,
    })
    .where(eq(registrosTiempos.id, regId))
    .returning();

  return NextResponse.json({ registro: mapearRegistroAPI(actualizado) });
}