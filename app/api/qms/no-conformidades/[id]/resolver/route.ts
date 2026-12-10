import { NextResponse } from 'next/server';
import { and, eq, inArray } from 'drizzle-orm';
import { db } from '@/lib/db';
import { noConformidades, ordenesTrabajo } from '@/lib/db/schema';
import { obtenerSesionActual } from '@/lib/auth/session';
import { tieneCapacidad } from '@/lib/auth/permisos';

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });
  if (!tieneCapacidad(sesion.rol, 'resolver_nc')) {
    return NextResponse.json({ error: 'Sin permisos de gestión.' }, { status: 403 });
  }

  const { id } = await params;
  const ncId = Number(id);
  const body = await request.json();
  const nuevoEstado =
    body.estado === 'En Reproceso' || body.estado === 'Descartado' ? body.estado : 'Resuelto';

  const [actualizada] = await db
    .update(noConformidades)
    .set({
      estado: nuevoEstado,
      accionCorrectiva: body.accion_correctiva ? String(body.accion_correctiva) : null,
      resueltoPor: sesion.nombre,
      fechaResolucion: nuevoEstado === 'Resuelto' || nuevoEstado === 'Descartado' ? new Date() : null,
      fechaActualizacion: new Date(),
    })
    .where(eq(noConformidades.id, ncId))
    .returning();

  if (actualizada && (nuevoEstado === 'Resuelto' || nuevoEstado === 'Descartado')) {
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
        .set({ estadoGeneral: 'En Producción', fechaActualizacion: new Date() })
        .where(eq(ordenesTrabajo.id, actualizada.otId));
    }
  }

  return NextResponse.json({ ok: true, no_conformidad: actualizada });
}