import { NextResponse } from 'next/server';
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
  const linea = searchParams.get('linea');

  let ordenes = await obtenerOrdenesEnriquecidas();
  if (estado) ordenes = ordenes.filter((o) => o.estado_general === estado);
  if (linea) ordenes = ordenes.filter((o) => o.linea_area === linea);

  return NextResponse.json({ total: ordenes.length, ordenes });
}

export async function POST(request: Request) {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });
  if (!tieneCapacidad(sesion.rol, 'gestionar_ot')) {
    return NextResponse.json({ error: 'Sin permisos de gestión.' }, { status: 403 });
  }

  const body = await request.json();
  const numeroOt = String(body.numero_ot ?? '').trim().toUpperCase();
  const cliente = String(body.cliente ?? '').trim();
  const modelo = String(body.modelo ?? 'A MEDIDA').trim();

  if (!numeroOt || !cliente) {
    return NextResponse.json({ error: 'Número de OT y cliente son obligatorios.' }, { status: 400 });
  }

  const [creada] = await db
    .insert(ordenesTrabajo)
    .values({
      numeroOt,
      cliente,
      modelo,
      lineaArea: body.linea_area === 'Cocinas' ? 'Cocinas' : 'Placares',
      metrosLineales: String(Number(body.metros_lineales ?? 0).toFixed(2)),
      fechaPrometida: body.fecha_prometida || null,
      requiereVidrio: Boolean(body.requiere_vidrio),
      requiereLustre: Boolean(body.requiere_lustre),
      requiereHerreria: Boolean(body.requiere_herreria),
      requiereEspeciales: Boolean(body.requiere_especiales),
      estadoGeneral: 'En Cola',
    })
    .returning();

  const [enriquecida] = await obtenerOrdenesEnriquecidas(creada.id);
  return NextResponse.json({ orden: enriquecida }, { status: 201 });
}