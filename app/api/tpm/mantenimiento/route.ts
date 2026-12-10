import { NextResponse } from 'next/server';
import { eq, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { historialMantenimiento, maquinasTpm, registrosTiempos } from '@/lib/db/schema';
import { obtenerSesionActual } from '@/lib/auth/session';
import { tieneCapacidad } from '@/lib/auth/permisos';

export async function POST(request: Request) {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });
  if (!tieneCapacidad(sesion.rol, 'registrar_mantenimiento')) {
    return NextResponse.json({ error: 'Sin permisos de gestión.' }, { status: 403 });
  }

  const body = await request.json();
  const maquinaId = Number(body.maquina_tpm_id);
  const [maq] = await db.select().from(maquinasTpm).where(eq(maquinasTpm.id, maquinaId)).limit(1);
  if (!maq) return NextResponse.json({ error: 'Máquina no encontrada.' }, { status: 404 });

  const [acumRow] = await db
    .select({ minutos: sql<number>`coalesce(sum(${registrosTiempos.duracionMinutos}), 0)` })
    .from(registrosTiempos)
    .where(eq(registrosTiempos.sectorId, maq.sectorId));

  const horasAcum = Math.round((Number(acumRow?.minutos ?? 0) / 60) * 100) / 100;
  const ahora = new Date();

  await db.insert(historialMantenimiento).values({
    maquinaTpmId: maquinaId,
    tecnicoOperario: String(body.tecnico_operario ?? sesion.nombre),
    fechaHora: ahora,
    horasAcumuladasAlService: horasAcum,
    observaciones: body.observaciones ? String(body.observaciones) : null,
    fechaCreacion: ahora,
  });

  await db
    .update(maquinasTpm)
    .set({ horasUltimoMantenimiento: horasAcum, fechaActualizacion: ahora })
    .where(eq(maquinasTpm.id, maquinaId));

  return NextResponse.json({ ok: true });
}