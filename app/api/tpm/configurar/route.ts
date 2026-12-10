import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { maquinasTpm } from '@/lib/db/schema';
import { obtenerSesionActual } from '@/lib/auth/session';
import { tieneCapacidad } from '@/lib/auth/permisos';

export async function POST(request: Request) {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });
  if (!tieneCapacidad(sesion.rol, 'configurar_tpm')) {
    return NextResponse.json({ error: 'Sin permisos de gestión.' }, { status: 403 });
  }

  const body = await request.json();
  if (body.id) {
    await db
      .update(maquinasTpm)
      .set({
        nombreMaquina: String(body.nombre_maquina ?? '').trim(),
        tareaMantenimiento: String(body.tarea_mantenimiento ?? '').trim(),
        intervaloHorasTarget: Number(body.intervalo_horas_target ?? 100),
        activo: body.activo !== undefined ? Boolean(body.activo) : true,
        fechaActualizacion: new Date(),
      })
      .where(eq(maquinasTpm.id, Number(body.id)));
  } else {
    await db.insert(maquinasTpm).values({
      sectorId: Number(body.sector_id),
      nombreMaquina: String(body.nombre_maquina ?? '').trim(),
      tareaMantenimiento: String(body.tarea_mantenimiento ?? '').trim(),
      intervaloHorasTarget: Number(body.intervalo_horas_target ?? 100),
      horasUltimoMantenimiento: 0,
      activo: true,
    });
  }

  return NextResponse.json({ ok: true });
}