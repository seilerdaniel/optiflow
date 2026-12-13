import { NextResponse } from 'next/server';
import { and, eq, inArray } from 'drizzle-orm';

import { db } from '@/lib/db';
import { noConformidades, ordenesTrabajo } from '@/lib/db/schema';
import { obtenerSesionActual } from '@/lib/auth/session';
import { tieneCapacidad } from '@/lib/auth/permisos';
import { registrarAuditoria } from '@/lib/configuracion/auditoria';
import { esEstadoResuelto, validarResolucionNC } from '@/lib/qms/validacion';

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });
  if (!tieneCapacidad(sesion.rol, 'resolver_nc')) {
    return NextResponse.json({ error: 'Sin permisos para resolver no conformidades.' }, { status: 403 });
  }

  const { id: idRaw } = await params;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json({ error: 'El cuerpo de la solicitud es inválido.' }, { status: 400 });
  }

  const validacion = validarResolucionNC(idRaw, body);
  if (!validacion.ok) {
    return NextResponse.json({ error: validacion.error }, { status: validacion.status });
  }
  const { id, estado, accionCorrectiva } = validacion.datos;

  try {
    const [existente] = await db
      .select({ id: noConformidades.id, otId: noConformidades.otId, estadoAnterior: noConformidades.estado })
      .from(noConformidades)
      .where(eq(noConformidades.id, id))
      .limit(1);

    if (!existente) {
      return NextResponse.json({ error: 'La no conformidad no existe.' }, { status: 404 });
    }

    const resuelta = esEstadoResuelto(estado);
    const ahora = new Date();

    const [actualizada] = await db
      .update(noConformidades)
      .set({
        estado,
        accionCorrectiva,
        resueltoPor: sesion.nombre,
        fechaResolucion: resuelta ? ahora : null,
        fechaActualizacion: ahora,
      })
      .where(eq(noConformidades.id, id))
      .returning({ id: noConformidades.id, otId: noConformidades.otId, estado: noConformidades.estado });

    if (resuelta) {
      const abiertas = await db
        .select({ id: noConformidades.id })
        .from(noConformidades)
        .where(
          and(
            eq(noConformidades.otId, actualizada.otId),
            inArray(noConformidades.estado, ['Pendiente', 'En Reproceso']),
          ),
        );

      if (abiertas.length === 0) {
        await db
          .update(ordenesTrabajo)
          .set({ estadoGeneral: 'En Producción', fechaActualizacion: ahora })
          .where(eq(ordenesTrabajo.id, actualizada.otId));
      }
    }

    await registrarAuditoria({
      usuarioId: sesion.id,
      entidad: 'no_conformidades',
      entidadId: id,
      accion: resuelta ? 'qms:nc:resolver' : 'qms:nc:actualizar',
      detalle: {
        estado_anterior: existente.estadoAnterior,
        estado_nuevo: estado,
        accion_correctiva: Boolean(accionCorrectiva),
      },
    });

    return NextResponse.json({
      ok: true,
      no_conformidad: {
        id: actualizada.id,
        ot_id: actualizada.otId,
        estado: actualizada.estado,
        fecha_resolucion: resuelta ? ahora.toISOString() : null,
      },
    });
  } catch (error) {
    console.error('[QMS PATCH resolver]', error);
    return NextResponse.json(
      { error: 'No se pudo resolver la no conformidad. Intentá nuevamente.' },
      { status: 500 },
    );
  }
}
