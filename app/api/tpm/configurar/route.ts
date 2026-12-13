import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';

import { db } from '@/lib/db';
import { maquinasTpm, sectores } from '@/lib/db/schema';
import { obtenerSesionActual } from '@/lib/auth/session';
import { tieneCapacidad } from '@/lib/auth/permisos';
import { registrarAuditoria } from '@/lib/configuracion/auditoria';
import { validarMaquinaTpm } from '@/lib/tpm/estado';

export async function POST(request: Request) {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });
  if (!tieneCapacidad(sesion.rol, 'configurar_tpm')) {
    return NextResponse.json(
      { error: 'Sin permisos para configurar el mantenimiento preventivo.' },
      { status: 403 },
    );
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json({ error: 'El cuerpo de la solicitud es inválido.' }, { status: 400 });
  }

  const modo = body.id !== undefined && body.id !== null && body.id !== '' ? 'editar' : 'crear';
  const validacion = validarMaquinaTpm(body, modo);
  if (!validacion.ok) {
    return NextResponse.json({ error: validacion.error }, { status: validacion.status });
  }
  const datos = validacion.datos;

  try {
    if (modo === 'editar' && datos.id) {
      const [existente] = await db
        .select({ id: maquinasTpm.id })
        .from(maquinasTpm)
        .where(eq(maquinasTpm.id, datos.id))
        .limit(1);

      if (!existente) {
        return NextResponse.json({ error: 'La máquina indicada no existe.' }, { status: 404 });
      }

      await db
        .update(maquinasTpm)
        .set({
          nombreMaquina: datos.nombreMaquina,
          tareaMantenimiento: datos.tareaMantenimiento,
          intervaloHorasTarget: datos.intervaloHorasTarget,
          activo: datos.activo,
          fechaActualizacion: new Date(),
        })
        .where(eq(maquinasTpm.id, datos.id));

      await registrarAuditoria({
        usuarioId: sesion.id,
        entidad: 'maquinas_tpm',
        entidadId: datos.id,
        accion: 'tpm:maquina:editar',
        detalle: {
          nombre_maquina: datos.nombreMaquina,
          intervalo_horas_target: datos.intervaloHorasTarget,
          activo: datos.activo,
        },
      });

      return NextResponse.json({ ok: true, id: datos.id, modo });
    }

    if (!datos.sectorId) {
      return NextResponse.json({ error: 'El sector es obligatorio.' }, { status: 400 });
    }

    const [sector] = await db
      .select({ id: sectores.id })
      .from(sectores)
      .where(eq(sectores.id, datos.sectorId))
      .limit(1);

    if (!sector) {
      return NextResponse.json({ error: 'El sector indicado no existe.' }, { status: 404 });
    }

    const [creada] = await db
      .insert(maquinasTpm)
      .values({
        sectorId: datos.sectorId,
        nombreMaquina: datos.nombreMaquina,
        tareaMantenimiento: datos.tareaMantenimiento,
        intervaloHorasTarget: datos.intervaloHorasTarget,
        horasUltimoMantenimiento: 0,
        activo: datos.activo,
      })
      .returning({ id: maquinasTpm.id });

    await registrarAuditoria({
      usuarioId: sesion.id,
      entidad: 'maquinas_tpm',
      entidadId: Number(creada.id),
      accion: 'tpm:maquina:crear',
      detalle: {
        sector_id: datos.sectorId,
        nombre_maquina: datos.nombreMaquina,
        intervalo_horas_target: datos.intervaloHorasTarget,
      },
    });

    return NextResponse.json({ ok: true, id: Number(creada.id), modo }, { status: 201 });
  } catch (error) {
    console.error('[TPM POST configurar]', error);
    return NextResponse.json(
      { error: 'No se pudo guardar la configuración de la máquina. Intentá nuevamente.' },
      { status: 500 },
    );
  }
}
