import { NextResponse } from 'next/server';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import {
  eventosPausa,
  ordenesTrabajo,
  otDespiecePiezas,
  otHerrajesLista,
  registrosTiempos,
  sectores,
} from '@/lib/db/schema';
import { obtenerSesionActual } from '@/lib/auth/session';
import { puedeOperarRegistro } from '@/lib/auth/acceso-registros';
import {
  evaluarHojaDeRuta,
  puedeFinalizar,
  puedePasarALogistica,
  type OrdenFlujoContexto,
} from '@/core/flujo/reglas';
import { mapearRegistroAPI, mapearSectorFlujo } from '@/lib/flujo/servicio';
import { leerConfiguracionPlanta } from '@/lib/configuracion/planta';

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });

  const { id } = await params;
  const regId = Number(id);
  const body = await request.json().catch(() => ({}));
  const observacion = body.observacion ? String(body.observacion).trim() : null;

  const [reg] = await db
    .select()
    .from(registrosTiempos)
    .where(eq(registrosTiempos.id, regId))
    .limit(1);

  if (!reg) return NextResponse.json({ error: 'Registro no encontrado.' }, { status: 404 });
  if (!puedeOperarRegistro(sesion, reg.operarioNombre)) {
    return NextResponse.json(
      { error: 'No podés operar una etapa de otro operario.' },
      { status: 403 },
    );
  }
  if (reg.estadoEtapa === 'Finalizado') {
    return NextResponse.json({ error: 'Esta etapa ya fue finalizada.' }, { status: 409 });
  }

  const ahora = new Date();
  let segPausaTotal = reg.segundosPausados ?? 0;

  if (reg.pausaInicio) {
    const segExtra = Math.max(0, (ahora.getTime() - reg.pausaInicio.getTime()) / 1000);
    segPausaTotal += segExtra;
    await db
      .update(eventosPausa)
      .set({ finPausa: ahora, segundos: segExtra })
      .where(and(eq(eventosPausa.registroId, regId), isNull(eventosPausa.finPausa)));
  }

  const msBrutos = Math.max(0, ahora.getTime() - reg.fechaHoraInicio.getTime());
  const duracionMinutos = Math.max(0, Math.round(((msBrutos / 1000 - segPausaTotal) / 60) * 100) / 100);

  const [actualizado] = await db
    .update(registrosTiempos)
    .set({
      estadoEtapa: 'Finalizado',
      fechaHoraFin: ahora,
      duracionMinutos,
      pausaInicio: null,
      segundosPausados: segPausaTotal,
      observacion: observacion ?? reg.observacion,
      fechaActualizacion: ahora,
    })
    .where(eq(registrosTiempos.id, regId))
    .returning();

  // Verificar si con esta etapa la OT completó toda su hoja de ruta
  const [[ot], todosSectores, regsOt, [herrajesPend], [bultosStats], configPlanta] = await Promise.all([
    db.select().from(ordenesTrabajo).where(eq(ordenesTrabajo.id, reg.otId)).limit(1),
    db.select().from(sectores),
    db.select().from(registrosTiempos).where(eq(registrosTiempos.otId, reg.otId)),
    db
      .select({ pendientes: sql<number>`count(*)::int` })
      .from(otHerrajesLista)
      .where(
        and(
          eq(otHerrajesLista.otId, reg.otId),
          eq(otHerrajesLista.entregadoPorPanol, false),
        ),
      ),
    db
      .select({
        totales: sql<number>`count(distinct ${otDespiecePiezas.numeroBulto})::int`,
        cargados: sql<number>`count(distinct case when ${otDespiecePiezas.cargadoEnFlete} then ${otDespiecePiezas.numeroBulto} end)::int`,
      })
      .from(otDespiecePiezas)
      .where(eq(otDespiecePiezas.otId, reg.otId)),
    leerConfiguracionPlanta(),
  ]);

  let cierre: { listo: boolean; pendientes: string[]; estado_ot: string } | null = null;

  if (ot) {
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
      herrajesPendientesPanol: Number(herrajesPend?.pendientes ?? 0),
      bultosTotales: Number(bultosStats?.totales ?? 0),
      bultosCargados: Number(bultosStats?.cargados ?? 0),
      exigirPanolAntesHerrajes: configPlanta.configuracion.exigir_panol_antes_herrajes,
    };

    const hoja = evaluarHojaDeRuta(contexto, todosSectores.map(mapearSectorFlujo), finalizadosIds, abiertosMap);
    const paraLogistica = puedePasarALogistica(contexto, hoja);
    const paraCerrar = puedeFinalizar(contexto, hoja);

    let nuevoEstado: 'Finalizado' | 'Lista para Despacho' | null = null;
    if (paraCerrar.listo) {
      nuevoEstado = 'Finalizado';
    } else if (paraLogistica.listo) {
      nuevoEstado = 'Lista para Despacho';
    }

    if (nuevoEstado && nuevoEstado !== ot.estadoGeneral) {
      await db
        .update(ordenesTrabajo)
        .set({ estadoGeneral: nuevoEstado, fechaActualizacion: ahora })
        .where(eq(ordenesTrabajo.id, ot.id));
    }

    cierre = {
      listo: paraCerrar.listo,
      pendientes: paraCerrar.pendientes,
      estado_ot: nuevoEstado ?? ot.estadoGeneral,
    };
  }

  return NextResponse.json({ registro: mapearRegistroAPI(actualizado), cierre });
}