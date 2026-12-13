import { NextResponse } from 'next/server';
import { and, desc, eq, gte, lte, sql, type SQL } from 'drizzle-orm';

import { db } from '@/lib/db';
import { noConformidades, ordenesTrabajo, sectores } from '@/lib/db/schema';
import { obtenerSesionActual } from '@/lib/auth/session';
import { tieneCapacidad } from '@/lib/auth/permisos';
import { registrarAuditoria } from '@/lib/configuracion/auditoria';
import {
  normalizarEstadoNC,
  normalizarLimite,
  validarCreacionNC,
  validarFechaISO,
} from '@/lib/qms/validacion';
import type { QMSResponse, TipoFalla } from '@/types/optiflow';

function errorInterno(contexto: string, error: unknown) {
  console.error(`[QMS ${contexto}]`, error);
  return NextResponse.json(
    { error: 'No se pudo completar la operación de calidad. Intentá nuevamente.' },
    { status: 500 },
  );
}

export async function GET(request: Request) {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });

  try {
    const { searchParams } = new URL(request.url);

    const limite = normalizarLimite(searchParams.get('limite'), 100, 300);
    if (limite === null) {
      return NextResponse.json(
        { error: 'El límite debe ser un entero entre 1 y 300.' },
        { status: 400 },
      );
    }

    const estadoRaw = searchParams.get('estado');
    const estado = estadoRaw ? normalizarEstadoNC(estadoRaw) : null;
    if (estadoRaw && !estado) {
      return NextResponse.json(
        { error: 'Estado inválido. Valores permitidos: Pendiente, En Reproceso, Resuelto, Descartado.' },
        { status: 400 },
      );
    }

    const tipoFalla = searchParams.get('tipo_falla')?.trim().slice(0, 80) || null;

    const desdeRaw = searchParams.get('desde');
    const hastaRaw = searchParams.get('hasta');
    const desde = desdeRaw ? validarFechaISO(desdeRaw) : null;
    const hasta = hastaRaw ? validarFechaISO(hastaRaw) : null;
    if ((desdeRaw && !desde) || (hastaRaw && !hasta)) {
      return NextResponse.json(
        { error: 'Las fechas de filtro deben tener formato YYYY-MM-DD.' },
        { status: 400 },
      );
    }

    const otIdRaw = searchParams.get('ot_id');
    const sectorIdRaw = searchParams.get('sector_id');
    const otId = otIdRaw && /^\d+$/.test(otIdRaw) ? Number(otIdRaw) : null;
    const sectorId = sectorIdRaw && /^\d+$/.test(sectorIdRaw) ? Number(sectorIdRaw) : null;
    if ((otIdRaw && !otId) || (sectorIdRaw && !sectorId)) {
      return NextResponse.json(
        { error: 'Los filtros de OT y sector deben ser IDs numéricos válidos.' },
        { status: 400 },
      );
    }

    const condiciones: SQL[] = [];
    if (estado) condiciones.push(eq(noConformidades.estado, estado));
    if (tipoFalla) condiciones.push(eq(noConformidades.tipoFalla, tipoFalla));
    if (otId) condiciones.push(eq(noConformidades.otId, otId));
    if (sectorId) condiciones.push(eq(noConformidades.sectorId, sectorId));
    if (desde) condiciones.push(gte(noConformidades.fechaRegistro, new Date(`${desde}T00:00:00.000Z`)));
    if (hasta) condiciones.push(lte(noConformidades.fechaRegistro, new Date(`${hasta}T23:59:59.999Z`)));

    // Proyección ligera: nunca se trae `foto_url` (puede ser un data-URI pesado).
    const filas = await db
      .select({
        id: noConformidades.id,
        otId: noConformidades.otId,
        numeroOt: ordenesTrabajo.numeroOt,
        cliente: ordenesTrabajo.cliente,
        lineaArea: ordenesTrabajo.lineaArea,
        sectorId: noConformidades.sectorId,
        nombreSector: sectores.nombreSector,
        operarioResponsable: noConformidades.operarioResponsable,
        encargadoReporta: noConformidades.encargadoReporta,
        tipoFalla: noConformidades.tipoFalla,
        observacion: noConformidades.observacion,
        tieneFoto: sql<boolean>`(${noConformidades.fotoUrl} is not null and length(${noConformidades.fotoUrl}) > 0)`,
        estado: noConformidades.estado,
        accionCorrectiva: noConformidades.accionCorrectiva,
        resueltoPor: noConformidades.resueltoPor,
        fechaResolucion: noConformidades.fechaResolucion,
        fechaRegistro: noConformidades.fechaRegistro,
      })
      .from(noConformidades)
      .innerJoin(ordenesTrabajo, eq(noConformidades.otId, ordenesTrabajo.id))
      .innerJoin(sectores, eq(noConformidades.sectorId, sectores.id))
      .where(condiciones.length > 0 ? and(...condiciones) : undefined)
      .orderBy(desc(noConformidades.fechaRegistro))
      .limit(limite);

    const lista = filas.map((fila) => ({
      id: fila.id,
      ot_id: fila.otId,
      numero_ot: fila.numeroOt,
      cliente: fila.cliente,
      linea_area: fila.lineaArea,
      sector_id: fila.sectorId,
      nombre_sector: fila.nombreSector,
      operario_responsable: fila.operarioResponsable ?? null,
      encargado_reporta: fila.encargadoReporta,
      tipo_falla: fila.tipoFalla as TipoFalla,
      observacion: fila.observacion ?? null,
      tiene_foto: filtroBooleano(fila.tieneFoto),
      estado: fila.estado,
      accion_correctiva: fila.accionCorrectiva ?? null,
      resuelto_por: fila.resueltoPor ?? null,
      fecha_resolucion: fila.fechaResolucion ? fila.fechaResolucion.toISOString() : null,
      fecha_resolucion_local: null,
      fecha_registro: fila.fechaRegistro.toISOString(),
      fecha_registro_local: null,
    }));

    const pendientes = lista.filter((x) => x.estado === 'Pendiente').length;
    const enReproceso = lista.filter((x) => x.estado === 'En Reproceso').length;
    const resueltas = lista.filter((x) => x.estado === 'Resuelto').length;
    const descartadas = lista.filter((x) => x.estado === 'Descartado').length;

    const porTipoMap = new Map<string, number>();
    for (const nc of lista) {
      porTipoMap.set(nc.tipo_falla, (porTipoMap.get(nc.tipo_falla) ?? 0) + 1);
    }
    const porTipo = [...porTipoMap.entries()]
      .map(([tipo, cantidad]) => ({ tipo_falla: tipo as TipoFalla, cantidad }))
      .sort((a, b) => b.cantidad - a.cantidad || a.tipo_falla.localeCompare(b.tipo_falla));

    const evaluadas = lista.length;
    const conformes = resueltas + descartadas;
    const porcentaje = evaluadas > 0 ? Math.round((conformes / evaluadas) * 1000) / 10 : null;
    const periodo = new Date().toISOString().slice(0, 7);

    const respuesta: QMSResponse = {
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
        por_tipo: porTipo,
        tipo_mas_recurrente: porTipo[0] ?? null,
        ftt: { evaluadas, conformes, porcentaje },
      },
      filtros: {
        ot_id: otIdRaw,
        sector_id: sectorIdRaw,
        estado: estado ?? null,
        tipo_falla: (tipoFalla as TipoFalla | null) ?? null,
        desde,
        hasta,
        limite,
      },
    };

    return NextResponse.json(respuesta);
  } catch (error) {
    return errorInterno('GET no-conformidades', error);
  }
}

/** Postgres puede devolver el booleano como boolean o string según el driver. */
function filtroBooleano(valor: unknown): boolean {
  return valor === true || valor === 't' || valor === 'true' || valor === 1;
}

export async function POST(request: Request) {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });
  if (!tieneCapacidad(sesion.rol, 'registrar_nc')) {
    return NextResponse.json({ error: 'Sin permisos para registrar no conformidades.' }, { status: 403 });
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json({ error: 'El cuerpo de la solicitud es inválido.' }, { status: 400 });
  }

  const validacion = validarCreacionNC(body, sesion.nombre);
  if (!validacion.ok) {
    return NextResponse.json({ error: validacion.error }, { status: validacion.status });
  }
  const datos = validacion.datos;

  try {
    const [ot] = await db
      .select({ id: ordenesTrabajo.id })
      .from(ordenesTrabajo)
      .where(eq(ordenesTrabajo.id, datos.otId))
      .limit(1);
    if (!ot) {
      return NextResponse.json({ error: 'La OT indicada no existe.' }, { status: 404 });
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
      .insert(noConformidades)
      .values({
        otId: datos.otId,
        sectorId: datos.sectorId,
        operarioResponsable: datos.operarioResponsable,
        encargadoReporta: datos.encargadoReporta,
        tipoFalla: datos.tipoFalla,
        observacion: datos.observacion,
        fotoUrl: datos.fotoUrl,
        estado: 'Pendiente',
      })
      .returning({ id: noConformidades.id });

    await db
      .update(ordenesTrabajo)
      .set({ estadoGeneral: 'Detenido', fechaActualizacion: new Date() })
      .where(eq(ordenesTrabajo.id, datos.otId));

    await registrarAuditoria({
      usuarioId: sesion.id,
      entidad: 'no_conformidades',
      entidadId: Number(creada.id),
      accion: 'qms:nc:alta',
      detalle: {
        ot_id: datos.otId,
        sector_id: datos.sectorId,
        tipo_falla: datos.tipoFalla,
        tiene_foto: Boolean(datos.fotoUrl),
      },
    });

    return NextResponse.json(
      {
        no_conformidad: {
          id: Number(creada.id),
          ot_id: datos.otId,
          sector_id: datos.sectorId,
          tipo_falla: datos.tipoFalla,
          estado: 'Pendiente',
          tiene_foto: Boolean(datos.fotoUrl),
        },
      },
      { status: 201 },
    );
  } catch (error) {
    return errorInterno('POST no-conformidades', error);
  }
}
