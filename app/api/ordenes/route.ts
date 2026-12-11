import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { ordenesTrabajo } from '@/lib/db/schema';
import { obtenerSesionActual } from '@/lib/auth/session';
import { tieneCapacidad } from '@/lib/auth/permisos';
import { obtenerOrdenesEnriquecidas } from '@/lib/flujo/servicio';

export async function GET(request: Request) {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const estado = searchParams.get('estado');
  const linea = searchParams.get('linea_area') ?? searchParams.get('linea');
  const q = searchParams.get('q')?.trim().toLowerCase();

  try {
    let ordenes = await obtenerOrdenesEnriquecidas();
    if (estado) ordenes = ordenes.filter((o) => o.estado_general === estado);
    if (linea) ordenes = ordenes.filter((o) => o.linea_area === linea);
    if (q) {
      ordenes = ordenes.filter((o) =>
        [o.numero_ot, o.cliente, o.modelo ?? ''].some((valor) =>
          valor.toLowerCase().includes(q),
        ),
      );
    }

    return NextResponse.json({ total: ordenes.length, ordenes });
  } catch (error) {
    console.error('GET /api/ordenes', error);
    return NextResponse.json(
      { error: 'No se pudieron obtener las órdenes de trabajo. Intentá nuevamente.' },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });
  if (!tieneCapacidad(sesion.rol, 'gestionar_ot')) {
    return NextResponse.json({ error: 'Sin permisos de gestión.' }, { status: 403 });
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'El cuerpo de la solicitud es inválido.' }, { status: 400 });
  }

  const numeroOt = String(body.numero_ot ?? '').trim().toUpperCase();
  const cliente = String(body.cliente ?? '').trim();
  const modelo = String(body.modelo ?? 'A MEDIDA').trim() || 'A MEDIDA';
  const metros = Number(body.metros_lineales ?? 0);

  if (!numeroOt || !cliente) {
    return NextResponse.json({ error: 'Número de OT y cliente son obligatorios.' }, { status: 400 });
  }
  if (!Number.isFinite(metros) || metros < 0) {
    return NextResponse.json(
      { error: 'Los metros lineales deben ser un número mayor o igual a 0.' },
      { status: 400 },
    );
  }

  try {
    const [existente] = await db
      .select({ id: ordenesTrabajo.id })
      .from(ordenesTrabajo)
      .where(eq(ordenesTrabajo.numeroOt, numeroOt))
      .limit(1);

    if (existente) {
      return NextResponse.json(
        { error: `Ya existe una OT con el número ${numeroOt} (#${existente.id}).` },
        { status: 409 },
      );
    }

    const [creada] = await db
      .insert(ordenesTrabajo)
      .values({
        numeroOt,
        cliente,
        modelo,
        lineaArea: body.linea_area === 'Cocinas' ? 'Cocinas' : 'Placares',
        metrosLineales: metros.toFixed(2),
        fechaPrometida: body.fecha_prometida ? String(body.fecha_prometida) : null,
        requiereVidrio: Boolean(body.requiere_vidrio),
        requiereLustre: Boolean(body.requiere_lustre),
        requiereHerreria: Boolean(body.requiere_herreria),
        requiereEspeciales: Boolean(body.requiere_especiales),
        estadoGeneral: 'En Cola',
      })
      .returning();

    const [enriquecida] = await obtenerOrdenesEnriquecidas(creada.id);

    if (!enriquecida) {
      console.error('POST /api/ordenes: la OT creada no pudo enriquecerse', creada.id);
      return NextResponse.json(
        { error: 'La OT se creó, pero no se pudo cargar su detalle. Reintentá la búsqueda.' },
        { status: 500 },
      );
    }

    // Devolvemos el `id` también en el nivel superior para que cualquier cliente
    // pueda navegar sin depender de la forma anidada (`orden` / `ot`).
    return NextResponse.json(
      { id: creada.id, orden: enriquecida, ot: enriquecida },
      { status: 201 },
    );
  } catch (error) {
    console.error('POST /api/ordenes', error);
    return NextResponse.json(
      { error: 'No se pudo crear la orden de trabajo. Intentá nuevamente.' },
      { status: 500 },
    );
  }
}