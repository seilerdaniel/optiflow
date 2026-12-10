import { NextResponse } from 'next/server';
import { desc, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { noConformidades, ordenesTrabajo, sectores } from '@/lib/db/schema';
import { obtenerSesionActual } from '@/lib/auth/session';

export async function GET(request: Request) {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const limite = Math.min(Number(searchParams.get('limite') ?? 100), 300);

  const filas = await db
    .select({
      nc: noConformidades,
      numeroOt: ordenesTrabajo.numeroOt,
      cliente: ordenesTrabajo.cliente,
      lineaArea: ordenesTrabajo.lineaArea,
      nombreSector: sectores.nombreSector,
    })
    .from(noConformidades)
    .innerJoin(ordenesTrabajo, eq(noConformidades.otId, ordenesTrabajo.id))
    .innerJoin(sectores, eq(noConformidades.sectorId, sectores.id))
    .orderBy(desc(noConformidades.fechaRegistro))
    .limit(limite);

  const lista = filas.map(({ nc, numeroOt, cliente, lineaArea, nombreSector }) => ({
    id: nc.id,
    ot_id: nc.otId,
    numero_ot: numeroOt,
    cliente,
    linea_area: lineaArea,
    sector_id: nc.sectorId,
    nombre_sector: nombreSector,
    operario_responsable: nc.operarioResponsable ?? null,
    encargado_reporta: nc.encargadoReporta,
    tipo_falla: nc.tipoFalla,
    observacion: nc.observacion ?? null,
    foto_url: nc.fotoUrl ?? null,
    estado: nc.estado,
    accion_correctiva: nc.accionCorrectiva ?? null,
    resuelto_por: nc.resueltoPor ?? null,
    fecha_resolucion: nc.fechaResolucion ? nc.fechaResolucion.toISOString() : null,
    fecha_resolucion_local: null,
    fecha_registro: nc.fechaRegistro.toISOString(),
    fecha_registro_local: null,
  }));

  const pendientes = lista.filter((x) => x.estado === 'Pendiente').length;
  const enReproceso = lista.filter((x) => x.estado === 'En Reproceso').length;
  const resueltas = lista.filter((x) => x.estado === 'Resuelto').length;
  const descartadas = lista.filter((x) => x.estado === 'Descartado').length;
  const periodo = new Date().toISOString().slice(0, 7);

  return NextResponse.json({
    no_conformidades: lista,
    resumen: {
      periodo,
      desde: `${periodo}-01`,
      hasta: `${periodo}-31`,
      total_mes: lista.length,
      pendientes,
      en_reproceso: enReproceso,
      resueltas_mes: resueltas,
      descartadas_mes: descartadas,
      abiertas: pendientes + enReproceso,
      por_tipo: [],
      tipo_mas_recurrente: null,
      ftt: { evaluadas: lista.length, conformes: resueltas + descartadas, porcentaje: 100 },
    },
    filtros: {
      ot_id: null,
      sector_id: null,
      estado: null,
      tipo_falla: null,
      desde: null,
      hasta: null,
      limite,
    },
  });
}

export async function POST(request: Request) {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });

  const body = await request.json();
  const otId = Number(body.ot_id);
  const sectorId = Number(body.sector_id);
  const tipoFalla = String(body.tipo_falla ?? 'Otro').trim();

  if (!Number.isFinite(otId) || !Number.isFinite(sectorId)) {
    return NextResponse.json({ error: 'OT y sector son obligatorios.' }, { status: 400 });
  }

  const [creada] = await db
    .insert(noConformidades)
    .values({
      otId,
      sectorId,
      operarioResponsable: body.operario_responsable ? String(body.operario_responsable) : null,
      encargadoReporta: String(body.encargado_reporta ?? sesion.nombre),
      tipoFalla,
      observacion: body.observacion ? String(body.observacion) : null,
      fotoUrl: body.foto_url ? String(body.foto_url) : null,
      estado: 'Pendiente',
    })
    .returning();

  await db
    .update(ordenesTrabajo)
    .set({ estadoGeneral: 'Detenido', fechaActualizacion: new Date() })
    .where(eq(ordenesTrabajo.id, otId));

  return NextResponse.json({ no_conformidad: creada }, { status: 201 });
}