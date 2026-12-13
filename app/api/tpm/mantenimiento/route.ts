import { NextResponse } from 'next/server';
import { and, eq, sql } from 'drizzle-orm';

import { db } from '@/lib/db';
import { historialMantenimiento, maquinasTpm, registrosTiempos } from '@/lib/db/schema';
import { obtenerSesionActual } from '@/lib/auth/session';
import { tieneCapacidad } from '@/lib/auth/permisos';
import { registrarAuditoria } from '@/lib/configuracion/auditoria';
import { validarMantenimiento } from '@/lib/tpm/estado';

export async function POST(request: Request) {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });
  if (!tieneCapacidad(sesion.rol, 'registrar_mantenimiento')) {
    return NextResponse.json(
      { error: 'Sin permisos para registrar mantenimientos.' },
      { status: 403 },
    );
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json({ error: 'El cuerpo de la solicitud es inválido.' }, { status: 400 });
  }

  const validacion = validarMantenimiento(body, sesion.nombre);
  if (!validacion.ok) {
    return NextResponse.json({ error: validacion.error }, { status: validacion.status });
  }
  const { maquinaTpmId, tecnicoOperario, observaciones } = validacion.datos;

  try {
    const [maq] = await db
      .select()
      .from(maquinasTpm)
      .where(eq(maquinasTpm.id, maquinaTpmId))
      .limit(1);

    if (!maq) {
      return NextResponse.json({ error: 'La máquina indicada no existe.' }, { status: 404 });
    }

    const [acumRow] = await db
      .select({ minutos: sql<number>`coalesce(sum(${registrosTiempos.duracionMinutos}), 0)` })
      .from(registrosTiempos)
      .where(
        and(
          eq(registrosTiempos.sectorId, maq.sectorId),
          eq(registrosTiempos.estadoEtapa, 'Finalizado'),
        ),
      );

    const horasAcum = Math.round((Number(acumRow?.minutos ?? 0) / 60) * 100) / 100;
    const ahora = new Date();

    const [historial] = await db
      .insert(historialMantenimiento)
      .values({
        maquinaTpmId,
        tecnicoOperario: tecnicoOperario ?? sesion.nombre,
        fechaHora: ahora,
        horasAcumuladasAlService: horasAcum,
        observaciones,
        fechaCreacion: ahora,
      })
      .returning({ id: historialMantenimiento.id });

    await db
      .update(maquinasTpm)
      .set({ horasUltimoMantenimiento: horasAcum, fechaActualizacion: ahora })
      .where(eq(maquinasTpm.id, maquinaTpmId));

    await registrarAuditoria({
      usuarioId: sesion.id,
      entidad: 'historial_mantenimiento',
      entidadId: Number(historial.id),
      accion: 'tpm:service',
      detalle: {
        maquina_tpm_id: maquinaTpmId,
        nombre_maquina: maq.nombreMaquina,
        horas_acumuladas: horasAcum,
        tecnico: tecnicoOperario ?? sesion.nombre,
      },
    });

    return NextResponse.json({ ok: true, historial_id: Number(historial.id), horas_acumuladas: horasAcum });
  } catch (error) {
    console.error('[TPM POST mantenimiento]', error);
    return NextResponse.json(
      { error: 'No se pudo registrar el mantenimiento. Intentá nuevamente.' },
      { status: 500 },
    );
  }
}
