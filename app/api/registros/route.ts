import { NextResponse } from 'next/server';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import {
  operarios,
  ordenesTrabajo,
  otDespiecePiezas,
  otHerrajesLista,
  registrosTiempos,
  sectores,
} from '@/lib/db/schema';
import { obtenerSesionActual } from '@/lib/auth/session';
import { evaluarHojaDeRuta, type OrdenFlujoContexto } from '@/core/flujo/reglas';
import { mapearRegistroAPI, mapearSectorFlujo } from '@/lib/flujo/servicio';
import { leerConfiguracionPlanta } from '@/lib/configuracion/planta';

export async function GET(request: Request) {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const otIdParam = searchParams.get('ot_id');
  let otId: number | null = null;

  if (otIdParam !== null && otIdParam.trim() !== '') {
    const parsed = Number(otIdParam);
    if (!Number.isSafeInteger(parsed) || parsed <= 0) {
      return NextResponse.json({ error: 'El identificador de OT es inválido.' }, { status: 400 });
    }
    otId = parsed;
  }

  const limiteParam = Number(searchParams.get('limite') ?? '100');
  const limite = Number.isFinite(limiteParam)
    ? Math.min(Math.max(Math.trunc(limiteParam), 1), 500)
    : 100;

  try {
    const filas = await db
      .select({
        reg: registrosTiempos,
        numeroOt: ordenesTrabajo.numeroOt,
        cliente: ordenesTrabajo.cliente,
        modelo: ordenesTrabajo.modelo,
        nombreSector: sectores.nombreSector,
        nombreCorto: sectores.nombreCorto,
      })
      .from(registrosTiempos)
      .innerJoin(ordenesTrabajo, eq(registrosTiempos.otId, ordenesTrabajo.id))
      .innerJoin(sectores, eq(registrosTiempos.sectorId, sectores.id))
      .where(otId !== null ? eq(registrosTiempos.otId, otId) : undefined)
      .orderBy(desc(registrosTiempos.fechaHoraInicio))
      .limit(limite);

    const registros = filas.map(({ reg, numeroOt, cliente, modelo, nombreSector, nombreCorto }) =>
      mapearRegistroAPI(reg, {
        numero_ot: numeroOt,
        cliente,
        modelo,
        nombre_sector: nombreSector,
        nombre_corto: nombreCorto,
      }),
    );

    return NextResponse.json({ total: registros.length, registros });
  } catch (error) {
    console.error('GET /api/registros', error);
    return NextResponse.json(
      { error: 'No se pudieron obtener los registros de tiempos. Intentá nuevamente.' },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'El cuerpo de la solicitud es inválido.' }, { status: 400 });
  }

  const otId = Number(body.ot_id);
  const sectorId = Number(body.sector_id);
  const operarioNombre = String(body.operario_nombre ?? '').trim();

  if (
    !Number.isSafeInteger(otId) ||
    otId <= 0 ||
    !Number.isSafeInteger(sectorId) ||
    sectorId <= 0 ||
    !operarioNombre
  ) {
    return NextResponse.json(
      { error: 'OT, sector y nombre del operario son obligatorios.' },
      { status: 400 },
    );
  }
  if (operarioNombre.length > 120) {
    return NextResponse.json(
      { error: 'El nombre del operario no puede superar los 120 caracteres.' },
      { status: 400 },
    );
  }

  try {
    const [[ot], [sector], todosSectores, regsOt, abiertasOperario, herrajesPend, bultosStats, [opRecord], configPlanta] =
      await Promise.all([
      db.select().from(ordenesTrabajo).where(eq(ordenesTrabajo.id, otId)).limit(1),
      db.select().from(sectores).where(eq(sectores.id, sectorId)).limit(1),
      db.select().from(sectores),
      db.select().from(registrosTiempos).where(eq(registrosTiempos.otId, otId)),
      db
        .select({
          id: registrosTiempos.id,
          numeroOt: ordenesTrabajo.numeroOt,
          nombreCorto: sectores.nombreCorto,
        })
        .from(registrosTiempos)
        .innerJoin(ordenesTrabajo, eq(registrosTiempos.otId, ordenesTrabajo.id))
        .innerJoin(sectores, eq(registrosTiempos.sectorId, sectores.id))
        .where(
          and(
            sql`lower(${registrosTiempos.operarioNombre}) = lower(${operarioNombre})`,
            inArray(registrosTiempos.estadoEtapa, ['En Proceso', 'Pausado']),
          ),
        )
        .limit(1),
      db
        .select({ pendientes: sql<number>`count(*)::int` })
        .from(otHerrajesLista)
        .where(and(eq(otHerrajesLista.otId, otId), eq(otHerrajesLista.entregadoPorPanol, false))),
      db
        .select({
          totales: sql<number>`count(distinct ${otDespiecePiezas.numeroBulto})::int`,
          cargados: sql<number>`count(distinct case when ${otDespiecePiezas.cargadoEnFlete} then ${otDespiecePiezas.numeroBulto} end)::int`,
        })
        .from(otDespiecePiezas)
        .where(eq(otDespiecePiezas.otId, otId)),
      db
        .select()
        .from(operarios)
        .where(sql`lower(${operarios.nombre}) = lower(${operarioNombre})`)
        .limit(1),
      leerConfiguracionPlanta(),
    ]);

  if (!ot) return NextResponse.json({ error: 'La OT no existe.' }, { status: 404 });
  if (!sector || !sector.activo) {
    return NextResponse.json(
      { error: 'El sector seleccionado no existe o está desactivado.' },
      { status: 409 },
    );
  }
  if (ot.estadoGeneral === 'Finalizado' || ot.estadoGeneral === 'Entregado') {
    return NextResponse.json({ error: 'La OT ya se encuentra finalizada.' }, { status: 409 });
  }
  if (ot.estadoGeneral === 'Detenido') {
    return NextResponse.json(
      { error: 'La OT está detenida por una No Conformidad abierta en Calidad.' },
      { status: 409 },
    );
  }

  // R1: El operario no puede tener dos etapas abiertas simultáneas
  if (abiertasOperario.length > 0) {
    const act = abiertasOperario[0];
    return NextResponse.json(
      {
        error: `${operarioNombre} ya tiene una sesión activa en ${act.numeroOt} (${act.nombreCorto}). Finalizala antes de iniciar otra.`,
        detalle: act,
      },
      { status: 409 },
    );
  }

  // R2: El sector en esa OT no puede estar ya abierto o finalizado
  const regMismoSector = regsOt.find(
    (r) => r.sectorId === sectorId && (r.estadoEtapa === 'En Proceso' || r.estadoEtapa === 'Pausado'),
  );
  if (regMismoSector) {
    return NextResponse.json(
      { error: `El sector ${sector.nombreCorto} ya está en curso para la OT ${ot.numeroOt}.` },
      { status: 409 },
    );
  }

  // R6/R8: Evaluar precedencias del motor de flujo
  const finalizadosIds = new Set(
    regsOt.filter((r) => r.estadoEtapa === 'Finalizado').map((r) => r.sectorId),
  );
  const abiertosMap = new Map<number, 'En Proceso' | 'Pausado'>();
  for (const r of regsOt) {
    if (r.estadoEtapa === 'En Proceso' || r.estadoEtapa === 'Pausado') {
      abiertosMap.set(r.sectorId, r.estadoEtapa);
    }
  }

  const contexto: OrdenFlujoContexto = {
    id: ot.id,
    lineaArea: ot.lineaArea === 'Cocinas' ? 'Cocinas' : 'Placares',
    estadoGeneral: ot.estadoGeneral,
    requiereVidrio: ot.requiereVidrio,
    requiereLustre: ot.requiereLustre,
    requiereHerreria: ot.requiereHerreria,
    requiereEspeciales: ot.requiereEspeciales,
    herrajesPendientesPanol: Number(herrajesPend[0]?.pendientes ?? 0),
    bultosTotales: Number(bultosStats[0]?.totales ?? 0),
    bultosCargados: Number(bultosStats[0]?.cargados ?? 0),
    exigirPanolAntesHerrajes: configPlanta.configuracion.exigir_panol_antes_herrajes,
  };

  const hoja = evaluarHojaDeRuta(contexto, todosSectores.map(mapearSectorFlujo), finalizadosIds, abiertosMap);
  const evaluado = hoja.find((h) => h.sector.id === sectorId);

  if (!evaluado) {
    return NextResponse.json(
      { error: `El sector ${sector.nombreSector} no corresponde a la ruta de esta OT.` },
      { status: 409 },
    );
  }
  if (evaluado.estado === 'Bloqueado') {
    return NextResponse.json(
      {
        error: `Etapa bloqueada: ${evaluado.motivosBloqueo.join(' · ')}`,
        detalle: { motivos: evaluado.motivosBloqueo },
      },
      { status: 409 },
    );
  }

  const ahora = new Date();
  const [creado] = await db
    .insert(registrosTiempos)
    .values({
      otId,
      sectorId,
      operarioId: opRecord?.id ?? null,
      operarioNombre,
      fechaHoraInicio: ahora,
      estadoEtapa: 'En Proceso',
      segundosPausados: 0,
      fechaCreacion: ahora,
      fechaActualizacion: ahora,
    })
    .returning();

  if (ot.estadoGeneral === 'En Cola') {
    await db
      .update(ordenesTrabajo)
      .set({ estadoGeneral: 'En Producción', fechaActualizacion: ahora })
      .where(eq(ordenesTrabajo.id, otId));
  }

  return NextResponse.json(
    {
      registro: mapearRegistroAPI(creado, {
        numero_ot: ot.numeroOt,
        cliente: ot.cliente,
        modelo: ot.modelo,
        nombre_sector: sector.nombreSector,
        nombre_corto: sector.nombreCorto,
      }),
    },
    { status: 201 },
  );
  } catch (error) {
    console.error('POST /api/registros', error);
    return NextResponse.json(
      { error: 'No se pudo iniciar la etapa. Intentá nuevamente.' },
      { status: 500 },
    );
  }
}