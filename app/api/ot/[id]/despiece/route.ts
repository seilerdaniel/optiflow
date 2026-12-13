import { NextResponse } from 'next/server';
import { asc, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import {
  ordenesTrabajo,
  otDespieceModulos,
  otDespiecePiezas,
  otHerrajesLista,
} from '@/lib/db/schema';
import { obtenerSesionActual } from '@/lib/auth/session';
import { tieneCapacidad } from '@/lib/auth/permisos';
import { leerConfiguracionPlanta } from '@/lib/configuracion/planta';
import type { DespieceOT, ResumenBulto, ResumenPlaca } from '@/types/optiflow';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });

  const { id } = await params;
  const otId = Number(id);

  const [[ot], modulos, piezas, herrajes, configPlanta] = await Promise.all([
    db.select().from(ordenesTrabajo).where(eq(ordenesTrabajo.id, otId)).limit(1),
    db
      .select()
      .from(otDespieceModulos)
      .where(eq(otDespieceModulos.otId, otId))
      .orderBy(asc(otDespieceModulos.muebleNumero), asc(otDespieceModulos.moduloNumero), asc(otDespieceModulos.id)),
    db
      .select()
      .from(otDespiecePiezas)
      .where(eq(otDespiecePiezas.otId, otId))
      .orderBy(asc(otDespiecePiezas.numeroBulto), asc(otDespiecePiezas.id)),
    db
      .select()
      .from(otHerrajesLista)
      .where(eq(otHerrajesLista.otId, otId))
      .orderBy(asc(otHerrajesLista.muebleNumero), asc(otHerrajesLista.id)),
    leerConfiguracionPlanta(),
  ]);

  if (!ot) return NextResponse.json({ error: 'OT no encontrada.' }, { status: 404 });

  const modulosMap = new Map(modulos.map((m) => [m.id, m]));

  const piezasMapeadas = piezas.map((p) => {
    const mod = modulosMap.get(p.moduloId);
    return {
      id: p.id,
      modulo_id: p.moduloId,
      mueble_numero: mod?.muebleNumero ?? 1,
      modulo_numero: mod?.moduloNumero ?? 1,
      nombre_modulo: mod?.nombreModulo ?? 'Módulo',
      numero_bulto: p.numeroBulto,
      tipo_pieza: p.tipoPieza,
      nombre_pieza: p.nombrePieza,
      cantidad: p.cantidad,
      ancho_mm: Number(p.anchoMm),
      profundidad_mm: Number(p.profundidadMm),
      espesor_mm: Number(p.espesorMm),
      tipo_placa: p.tipoPlaca,
      color_codigo: p.colorCodigo,
      es_laqueado: p.esLaqueado,
      es_enchapado: p.esEnchapado,
      filos_cantidad: p.filosCantidad,
      filos_detalle: p.filosDetalle ?? null,
      observacion: p.observacion ?? null,
      cargado_en_flete: p.cargadoEnFlete,
      fecha_cargado: p.fechaCargado ? p.fechaCargado.toISOString() : null,
    };
  });

  const modulosMapeados = modulos.map((m) => ({
    id: m.id,
    mueble_numero: m.muebleNumero,
    modulo_numero: m.moduloNumero,
    nombre_modulo: m.nombreModulo,
    metros_lineales: Number(m.metrosLineales),
    posee_puertas_vidrio_rometal: m.poseePuertasVidrioRometal,
    cantidad_cajoneras: m.cantidadCajoneras,
    observaciones: m.observaciones ?? null,
    piezas: piezasMapeadas.filter((p) => p.modulo_id === m.id),
  }));

  const herrajesMapeados = herrajes.map((h) => ({
    id: h.id,
    ot_id: h.otId,
    mueble_numero: h.muebleNumero,
    herraje_nombre: h.herrajeNombre,
    codigo_sku: h.codigoSku ?? null,
    cantidad: h.cantidad,
    entregado_por_panol: h.entregadoPorPanol,
    observaciones: h.observaciones ?? null,
  }));

  // Resumen por placa
  const placasMap = new Map<string, ResumenPlaca>();
  let totalM2 = 0;
  let totalPiezas = 0;
  let totalLaqueadas = 0;

  for (const p of piezasMapeadas) {
    const m2 = ((p.ancho_mm * p.profundidad_mm) / 1_000_000) * p.cantidad;
    totalM2 += m2;
    totalPiezas += p.cantidad;
    if (p.es_laqueado) totalLaqueadas += p.cantidad;

    const key = `${p.tipo_placa}|${p.espesor_mm}|${p.color_codigo}`;
    const curr = placasMap.get(key) ?? {
      tipo_placa: p.tipo_placa,
      espesor_mm: p.espesor_mm,
      color_codigo: p.color_codigo,
      filas: 0,
      piezas: 0,
      laqueadas: 0,
      m2: 0,
      m2_con_desperdicio: 0,
      placas_estimadas: 0,
    };
    curr.filas += 1;
    curr.piezas += p.cantidad;
    if (p.es_laqueado) curr.laqueadas += p.cantidad;
    curr.m2 = Math.round((curr.m2 + m2) * 100) / 100;
    placasMap.set(key, curr);
  }

  // Resumen por bulto
  const bultosMap = new Map<number, ResumenBulto & { modsSet: Set<string> }>();
  for (const p of piezasMapeadas) {
    const m2 = ((p.ancho_mm * p.profundidad_mm) / 1_000_000) * p.cantidad;
    const modDesc = `M${p.mueble_numero} · Mód. ${p.modulo_numero} (${p.nombre_modulo})`;
    const curr = bultosMap.get(p.numero_bulto) ?? {
      numero_bulto: p.numero_bulto,
      descripcion: modDesc,
      cantidad_piezas: 0,
      cargado_en_flete: true,
      filas: 0,
      unidades: 0,
      m2: 0,
      cargado: true,
      fecha_cargado: p.fecha_cargado,
      modulos: [],
      modsSet: new Set<string>(),
    };
    curr.filas += 1;
    curr.unidades += p.cantidad;
    curr.cantidad_piezas += p.cantidad;
    curr.m2 = Math.round((curr.m2 + m2) * 100) / 100;
    if (!p.cargado_en_flete) {
      curr.cargado_en_flete = false;
      curr.cargado = false;
    }
    curr.modsSet.add(modDesc);
    curr.modulos = Array.from(curr.modsSet);
    curr.descripcion = curr.modulos.join(' + ');
    bultosMap.set(p.numero_bulto, curr);
  }

  const bultos = Array.from(bultosMap.values())
    .sort((a, b) => a.numero_bulto - b.numero_bulto)
    .map(({ modsSet: _ignore, ...rest }) => rest);

  const parametrosPlacas = {
    ancho_mm: configPlanta.configuracion.placa_ancho_estandar_mm,
    alto_mm: configPlanta.configuracion.placa_alto_estandar_mm,
    desperdicio_pct: configPlanta.configuracion.desperdicio_placa_pct,
  };
  const areaPlacaM2 = (parametrosPlacas.ancho_mm * parametrosPlacas.alto_mm) / 1_000_000;
  const factorDesperdicio = 1 + parametrosPlacas.desperdicio_pct / 100;

  const resumenPlacas = Array.from(placasMap.values()).map((placa) => {
    const m2ConDesperdicio = Math.round(placa.m2 * factorDesperdicio * 100) / 100;
    return {
      ...placa,
      m2_con_desperdicio: m2ConDesperdicio,
      placas_estimadas:
        areaPlacaM2 > 0 ? Math.max(1, Math.ceil(m2ConDesperdicio / areaPlacaM2)) : 0,
    };
  });

  const respuesta: DespieceOT = {
    ot: {
      id: ot.id,
      numero_ot: ot.numeroOt,
      cliente: ot.cliente,
      modelo: ot.modelo,
      linea_area: ot.lineaArea === 'Cocinas' ? 'Cocinas' : 'Placares',
      metros_lineales: Number(ot.metrosLineales),
      estado_general:
        ot.estadoGeneral === 'Lista para Despacho' || ot.estadoGeneral === 'Entregado'
          ? 'Finalizado'
          : (ot.estadoGeneral as DespieceOT['ot']['estado_general']),
      fecha_prometida: ot.fechaPrometida ?? null,
      requiere_lustre: ot.requiereLustre,
    },
    modulos: modulosMapeados,
    piezas: piezasMapeadas,
    herrajes: herrajesMapeados,
    resumen_placas: resumenPlacas,
    bultos,
    resumen: {
      modulos: modulosMapeados.length,
      filas_piezas: piezasMapeadas.length,
      piezas: totalPiezas,
      bultos: bultos.length,
      m2: Math.round(totalM2 * 100) / 100,
      laqueadas: totalLaqueadas,
      herrajes: herrajesMapeados.length,
      unidades_herrajes: herrajesMapeados.reduce((acc, h) => acc + h.cantidad, 0),
    },
    parametros_placas: parametrosPlacas,
  };

  return NextResponse.json(respuesta);
}

type TipoModulo = typeof otDespieceModulos.$inferSelect;
type TipoPieza = typeof otDespiecePiezas.$inferSelect;
type TipoHerraje = typeof otHerrajesLista.$inferSelect;

function fingerprintPiezaExistente(pieza: TipoPieza, modulosMap: Map<number, TipoModulo>): string {
  const mod = modulosMap.get(pieza.moduloId);
  return [
    mod?.muebleNumero ?? 1,
    mod?.moduloNumero ?? 1,
    pieza.tipoPieza,
    pieza.nombrePieza.trim(),
    pieza.cantidad,
  ].join('|');
}

function fingerprintPiezaEntrante(mod: Record<string, unknown>, pieza: Record<string, unknown>): string {
  return [
    Number(mod.mueble_numero ?? 1),
    Number(mod.modulo_numero ?? 1),
    String(pieza.tipo_pieza ?? 'Pieza'),
    String(pieza.nombre_pieza ?? 'Pieza').trim(),
    Math.max(1, Number(pieza.cantidad ?? 1)),
  ].join('|');
}

function fingerprintHerrajeExistente(h: TipoHerraje): string {
  return [h.muebleNumero, h.herrajeNombre.trim().toLowerCase(), (h.codigoSku ?? '').trim().toLowerCase(), h.cantidad].join('|');
}

function fingerprintHerrajeEntrante(h: Record<string, unknown>): string {
  return [
    Number(h.mueble_numero ?? 1),
    String(h.herraje_nombre ?? '').trim().toLowerCase(),
    String(h.codigo_sku ?? '').trim().toLowerCase(),
    Math.max(1, Number(h.cantidad ?? 1)),
  ].join('|');
}

function mismaEstructura(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const ordenadoA = [...a].sort();
  const ordenadoB = [...b].sort();
  return ordenadoA.every((valor, indice) => valor === ordenadoB[indice]);
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });
  if (!tieneCapacidad(sesion.rol, 'editar_despiece')) {
    return NextResponse.json({ error: 'Sin permisos de gestión.' }, { status: 403 });
  }

  const { id } = await params;
  const otId = Number(id);
  if (!Number.isFinite(otId)) {
    return NextResponse.json({ error: 'ID inválido.' }, { status: 400 });
  }

  const body = await request.json();
  const modulosIn: Array<Record<string, unknown>> = Array.isArray(body.modulos) ? body.modulos : [];
  const herrajesIn: Array<Record<string, unknown>> = Array.isArray(body.herrajes) ? body.herrajes : [];

  const resultado = await db.transaction(async (tx) => {
    const [[ot], modulosExistentes, piezasExistentes, herrajesExistentes] = await Promise.all([
      tx.select().from(ordenesTrabajo).where(eq(ordenesTrabajo.id, otId)).limit(1),
      tx.select().from(otDespieceModulos).where(eq(otDespieceModulos.otId, otId)),
      tx.select().from(otDespiecePiezas).where(eq(otDespiecePiezas.otId, otId)),
      tx.select().from(otHerrajesLista).where(eq(otHerrajesLista.otId, otId)),
    ]);

    if (!ot) return { ok: false as const, status: 404, error: 'OT no encontrada.' };

    const modulosMap = new Map(modulosExistentes.map((m) => [m.id, m]));
    const piezasCargadas = piezasExistentes.filter((p) => p.cargadoEnFlete);
    const herrajesEntregados = herrajesExistentes.filter((h) => h.entregadoPorPanol);

    const entradaFps: string[] = [];
    for (const mod of modulosIn) {
      const piezasMod = Array.isArray(mod.piezas) ? (mod.piezas as Array<Record<string, unknown>>) : [];
      for (const p of piezasMod) entradaFps.push(fingerprintPiezaEntrante(mod, p));
    }

    // Evidencia de Logística: no se puede reescribir el despiece si se perdería
    // el estado de bultos ya cargados en flete.
    if (piezasCargadas.length > 0) {
      const existentesFps = piezasExistentes.map((p) => fingerprintPiezaExistente(p, modulosMap));
      if (!mismaEstructura(existentesFps, entradaFps)) {
        return {
          ok: false as const,
          status: 409,
          error:
            'El despiece ya tiene piezas cargadas en flete. No se puede eliminar ni reestructurar el despiece; ' +
            'descargá los bultos o creá una nueva revisión de la OT.',
        };
      }
    }

    // Evidencia de Pañol: todo herraje ya entregado debe seguir presente.
    const herrajesEntrantesFps = new Set(herrajesIn.map((h) => fingerprintHerrajeEntrante(h)));
    const herrajesPerdidos = herrajesEntregados.filter(
      (h) => !herrajesEntrantesFps.has(fingerprintHerrajeExistente(h)),
    );
    if (herrajesPerdidos.length > 0) {
      return {
        ok: false as const,
        status: 409,
        error:
          'La lista del pañol tiene herrajes ya entregados. No se puede eliminar ni modificar esos herrajes; ' +
          'revertí la entrega o creá una nueva revisión de la OT.',
      };
    }

    const cargadasPorFp = new Map<string, Array<Date | null>>();
    for (const p of piezasCargadas) {
      const fp = fingerprintPiezaExistente(p, modulosMap);
      const fechas = cargadasPorFp.get(fp) ?? [];
      fechas.push(p.fechaCargado);
      cargadasPorFp.set(fp, fechas);
    }

    const entregadosPorFp = new Map<string, TipoHerraje>();
    for (const h of herrajesEntregados) {
      entregadosPorFp.set(fingerprintHerrajeExistente(h), h);
    }

    await tx.delete(otDespieceModulos).where(eq(otDespieceModulos.otId, otId));
    await tx.delete(otHerrajesLista).where(eq(otHerrajesLista.otId, otId));

    let bultoSeq = 1;
    let tieneVidrio = false;
    let tieneLustre = false;
    let metrosTotales = 0;

    for (const mod of modulosIn) {
      const ml = Number(mod.metros_lineales ?? 0);
      metrosTotales += ml;
      if (mod.posee_puertas_vidrio_rometal) tieneVidrio = true;

      const [modCreado] = await tx
        .insert(otDespieceModulos)
        .values({
          otId,
          muebleNumero: Number(mod.mueble_numero ?? 1),
          moduloNumero: Number(mod.modulo_numero ?? 1),
          nombreModulo: String(mod.nombre_modulo ?? 'Módulo').trim(),
          metrosLineales: ml.toFixed(2),
          poseePuertasVidrioRometal: Boolean(mod.posee_puertas_vidrio_rometal),
          cantidadCajoneras: Number(mod.cantidad_cajoneras ?? 0),
          observaciones: mod.observaciones ? String(mod.observaciones) : null,
        })
        .returning();

      const piezasMod = Array.isArray(mod.piezas) ? (mod.piezas as Array<Record<string, unknown>>) : [];
      for (const p of piezasMod) {
        if (p.es_laqueado) tieneLustre = true;

        const [piezaCreada] = await tx
          .insert(otDespiecePiezas)
          .values({
            moduloId: modCreado.id,
            otId,
            numeroBulto: Number(p.numero_bulto) > 0 ? Number(p.numero_bulto) : bultoSeq,
            tipoPieza: String(p.tipo_pieza ?? 'Pieza'),
            nombrePieza: String(p.nombre_pieza ?? 'Pieza'),
            cantidad: Math.max(1, Number(p.cantidad ?? 1)),
            anchoMm: String(Number(p.ancho_mm ?? 0).toFixed(2)),
            profundidadMm: String(Number(p.profundidad_mm ?? 0).toFixed(2)),
            espesorMm: String(Number(p.espesor_mm ?? 18).toFixed(2)),
            tipoPlaca: String(p.tipo_placa ?? 'Melamina'),
            colorCodigo: String(p.color_codigo ?? 'Blanco'),
            esLaqueado: Boolean(p.es_laqueado),
            esEnchapado: Boolean(p.es_enchapado),
            filosCantidad: Number(p.filos_cantidad ?? 0),
            filosDetalle: p.filos_detalle ? String(p.filos_detalle) : null,
            observacion: p.observacion ? String(p.observacion) : null,
          })
          .returning();

        // Restituir la evidencia de flete de la pieza equivalente previa.
        const fechasPrevias = cargadasPorFp.get(fingerprintPiezaEntrante(mod, p));
        if (fechasPrevias && fechasPrevias.length > 0) {
          const fecha = fechasPrevias.shift() ?? null;
          await tx
            .update(otDespiecePiezas)
            .set({ cargadoEnFlete: true, fechaCargado: fecha ?? new Date() })
            .where(eq(otDespiecePiezas.id, piezaCreada.id));
        }
      }
      bultoSeq += 1;
    }

    for (const h of herrajesIn) {
      const previo = entregadosPorFp.get(fingerprintHerrajeEntrante(h));
      const entregado = Boolean(h.entregado_por_panol) || Boolean(previo);
      await tx.insert(otHerrajesLista).values({
        otId,
        muebleNumero: Number(h.mueble_numero ?? 1),
        herrajeNombre: String(h.herraje_nombre ?? '').trim(),
        codigoSku: h.codigo_sku ? String(h.codigo_sku).trim() : null,
        cantidad: Math.max(1, Number(h.cantidad ?? 1)),
        entregadoPorPanol: entregado,
        entregadoPorNombre: entregado ? (previo?.entregadoPorNombre ?? null) : null,
        fechaEntregaPanol: entregado ? (previo?.fechaEntregaPanol ?? new Date()) : null,
        observaciones: h.observaciones ? String(h.observaciones) : null,
      });
    }

    // Recalcular banderas en ambos sentidos a partir del despiece real.
    // `herreria` y `especiales` no se derivan del despiece: se respetan si el
    // cliente los envía explícitamente y, si no, se conserva la decisión de la OT.
    const requiereHerreria =
      typeof body.requiere_herreria === 'boolean' ? Boolean(body.requiere_herreria) : ot.requiereHerreria;
    const requiereEspeciales =
      typeof body.requiere_especiales === 'boolean' ? Boolean(body.requiere_especiales) : ot.requiereEspeciales;

    await tx
      .update(ordenesTrabajo)
      .set({
        metrosLineales: metrosTotales.toFixed(2),
        requiereVidrio: tieneVidrio,
        requiereLustre: tieneLustre,
        requiereHerreria,
        requiereEspeciales,
        fechaActualizacion: new Date(),
      })
      .where(eq(ordenesTrabajo.id, otId));

    return { ok: true as const, status: 200 };
  });

  if (!resultado.ok) {
    return NextResponse.json({ error: resultado.error }, { status: resultado.status });
  }

  return NextResponse.json({ ok: true });
}