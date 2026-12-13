import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import {
  etapasSector,
  modulosProduccion,
  sectores,
  seguimientoPiezas,
  seguimientoPiezasHistorial,
} from '@/lib/db/schema';
import { limpiarTexto, parseIdPositivo, requerirGestion } from '@/lib/seguimiento/helpers';
import { esEstadoCompletitudValido, normalizarSubproceso } from '@/lib/seguimiento/estados';
import {
  etapasEspecialesConDefaults,
  normalizarEstadoEspecial,
} from '@/lib/seguimiento/especiales';
import {
  etapasLustreConDefaults,
  normalizarAcabadoLustre,
  normalizarEstadoLustre,
  normalizarPoroLustre,
  normalizarProductoLustre,
} from '@/lib/seguimiento/lustre';
import { registrarAuditoria } from '@/lib/configuracion/auditoria';
import type { LineaArea } from '@/types/optiflow';

const LINEAS_ESPECIALES: readonly LineaArea[] = ['Placares', 'Cocinas', 'Compartido', 'General'];

function estadoCompletitudDesdeEspecial(estado: 'pendiente' | 'en proceso' | 'completado'): string {
  if (estado === 'completado') return 'Listo';
  if (estado === 'en proceso') return 'En Ruta';
  return 'Pendiente';
}

function estadoCompletitudDesdeLustre(estado: 'pendiente' | 'en proceso' | 'completado'): string {
  if (estado === 'completado') return 'Listo';
  if (estado === 'en proceso') return 'En Ruta';
  return 'Pendiente';
}

const CAMPOS_LUSTRE = [
  'lustre_terminacion',
  'termino',
  'terminacion',
  'acabado',
  'poro',
  'producto',
  'estado_lustre',
  'lustre_estado',
  'fecha_inicio',
  'fecha_fin',
  'etapas_lustre',
] as const;

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requerirGestion();
  if (auth.error || !auth.sesion) return auth.error!;

  const { id } = await params;
  const piezaId = parseIdPositivo(id);
  if (!piezaId) return NextResponse.json({ error: 'ID inválido.' }, { status: 400 });

  const [actual] = await db
    .select()
    .from(seguimientoPiezas)
    .where(eq(seguimientoPiezas.id, piezaId))
    .limit(1);
  if (!actual) return NextResponse.json({ error: 'Pieza no encontrada.' }, { status: 404 });

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 });
  }

  const tocaLustre = CAMPOS_LUSTRE.some((campo) => campo in body);
  if (tocaLustre && actual.subproceso !== 'Lustre') {
    return NextResponse.json(
      { error: 'La pieza no pertenece al subproceso Lustre.' },
      { status: 400 },
    );
  }

  const updates: Partial<typeof seguimientoPiezas.$inferInsert> = {
    actualizadoEn: new Date(),
  };
  const cambios: string[] = [];

  if ('cliente_nombre' in body) {
    const v = limpiarTexto(body.cliente_nombre, 160);
    if (!v) return NextResponse.json({ error: 'Cliente inválido.' }, { status: 400 });
    updates.clienteNombre = v;
  }
  if ('numero_ot' in body) {
    const v = limpiarTexto(body.numero_ot, 60);
    if (!v) return NextResponse.json({ error: 'N° de OT inválido.' }, { status: 400 });
    updates.numeroOt = v;
  }
  if ('tipo_pieza' in body) {
    const v = limpiarTexto(body.tipo_pieza, 120);
    if (!v) return NextResponse.json({ error: 'Tipo de pieza inválido.' }, { status: 400 });
    if (v !== actual.tipoPieza) cambios.push(`Pieza: ${actual.tipoPieza} → ${v}`);
    updates.tipoPieza = v;
  }
  if ('fecha_registro' in body) {
    updates.fechaRegistro = limpiarTexto(body.fecha_registro, 20) ?? actual.fechaRegistro;
  }
  if ('fecha_entrega' in body) {
    const nuevaFecha = limpiarTexto(body.fecha_entrega, 20);
    if (nuevaFecha !== actual.fechaEntrega) {
      updates.fechaEntrega = nuevaFecha;
      cambios.push(`Entrega: ${nuevaFecha ?? 'sin fecha'}`);
    }
  }
  if ('medidas' in body) updates.medidas = limpiarTexto(body.medidas, 120);
  if ('color' in body) updates.color = limpiarTexto(body.color, 120);
  if ('notas' in body) {
    const nuevasNotas = limpiarTexto(body.notas, 2000);
    if (nuevasNotas !== actual.notas) {
      updates.notas = nuevasNotas;
      cambios.push('Notas actualizadas');
    }
  }
  if ('cantidad' in body) {
    updates.cantidad = Math.max(1, Number(body.cantidad) || actual.cantidad);
  }
  if ('estado_completitud' in body) {
    const est = limpiarTexto(body.estado_completitud, 32);
    if (!est || !esEstadoCompletitudValido(est)) {
      return NextResponse.json(
        {
          error:
            'Estado de completitud inválido. Valores permitidos: Pendiente, En Ruta, Listo, Reproceso.',
        },
        { status: 400 },
      );
    }
    if (est !== actual.estadoCompletitud) {
      updates.estadoCompletitud = est;
      cambios.push(`Estado: ${actual.estadoCompletitud} → ${est}`);
    }
  }
  if ('subproceso' in body) {
    const raw = body.subproceso;
    const vacio = raw === null || raw === undefined || raw === '';
    const subproceso = vacio ? null : normalizarSubproceso(raw);
    if (!vacio && !subproceso) {
      return NextResponse.json(
        {
          error:
            'Subproceso inválido. Valores permitidos: Troncal, Vidrio, Lustre, Herrería, Especiales, Mecanizado.',
        },
        { status: 400 },
      );
    }
    if (subproceso !== actual.subproceso) {
      updates.subproceso = subproceso;
      cambios.push(`Subproceso: ${subproceso ?? 'Sin definir'}`);
    }
  }
  if ('modulo_id' in body) {
    const nuevoModuloId = body.modulo_id ? parseIdPositivo(String(body.modulo_id)) : null;
    if (nuevoModuloId !== actual.moduloId) {
      updates.moduloId = nuevoModuloId;
      const [mod] = nuevoModuloId
        ? await db
            .select({ nombre: modulosProduccion.nombre })
            .from(modulosProduccion)
            .where(eq(modulosProduccion.id, nuevoModuloId))
            .limit(1)
        : [];
      cambios.push(`Módulo: ${mod?.nombre ?? 'Sin módulo'}`);
    }
  }
  if ('encargado_corte_id' in body) {
    const nuevoCorteId = body.encargado_corte_id
      ? parseIdPositivo(String(body.encargado_corte_id))
      : null;
    if (nuevoCorteId !== actual.encargadoCorteId) {
      updates.encargadoCorteId = nuevoCorteId;
      cambios.push('Encargado de corte actualizado');
    }
  }
  if ('encargado_seguimiento_id' in body) {
    const nuevoEncargadoId = body.encargado_seguimiento_id
      ? parseIdPositivo(String(body.encargado_seguimiento_id))
      : null;
    if (nuevoEncargadoId !== actual.encargadoSeguimientoId) {
      updates.encargadoSeguimientoId = nuevoEncargadoId;
      cambios.push('Encargado de seguimiento actualizado');
    }
  }
  if ('orden_corte_enviada' in body) {
    const enviada = Boolean(body.orden_corte_enviada);
    if (enviada !== actual.ordenCorteEnviada) {
      updates.ordenCorteEnviada = enviada;
      if (enviada) {
        updates.fechaOrdenCorte = new Date();
        cambios.push('Orden enviada a Encargado de Corte');
      } else {
        updates.fechaOrdenCorte = null;
        cambios.push('Orden de corte retirada');
      }
    }
  }

  let nuevoSectorId = actual.sectorActualId;
  if ('sector_actual_id' in body) {
    nuevoSectorId = body.sector_actual_id
      ? parseIdPositivo(String(body.sector_actual_id))
      : null;
    updates.sectorActualId = nuevoSectorId;
    if (nuevoSectorId !== actual.sectorActualId) {
      const [sec] = nuevoSectorId
        ? await db.select().from(sectores).where(eq(sectores.id, nuevoSectorId)).limit(1)
        : [];
      cambios.push(`Sector: ${sec?.nombreSector ?? 'Sin sector'}`);
    }
  }

  let nombreEtapaHist: string | null = null;
  if ('etapa_actual_id' in body) {
    const nuevaEtapaId = body.etapa_actual_id
      ? parseIdPositivo(String(body.etapa_actual_id))
      : null;
    updates.etapaActualId = nuevaEtapaId;
    if (nuevaEtapaId) {
      const [eta] = await db
        .select()
        .from(etapasSector)
        .where(eq(etapasSector.id, nuevaEtapaId))
        .limit(1);
      nombreEtapaHist = eta?.nombreEtapa ?? null;
      if (nuevaEtapaId !== actual.etapaActualId && nombreEtapaHist) {
        cambios.push(`Etapa: ${nombreEtapaHist}`);
      }
    }
  }

  // --- Módulo Especiales (campos editables en cualquier momento) ---
  if ('linea_area' in body) {
    const linea = body.linea_area === null || body.linea_area === '' ? null : (String(body.linea_area) as LineaArea);
    if (linea && !LINEAS_ESPECIALES.includes(linea)) {
      return NextResponse.json({ error: 'Línea inválida.' }, { status: 400 });
    }
    updates.lineaArea = linea;
  }
  if ('ot_cliente' in body) updates.otCliente = limpiarTexto(body.ot_cliente, 60);
  if ('detalles' in body) updates.detalles = limpiarTexto(body.detalles, 4000);
  if ('especificaciones' in body) updates.especificaciones = limpiarTexto(body.especificaciones, 4000);
  if ('operario_responsable_id' in body) {
    const nuevoResp = body.operario_responsable_id
      ? parseIdPositivo(String(body.operario_responsable_id))
      : null;
    if (nuevoResp !== actual.operarioResponsableId) {
      updates.operarioResponsableId = nuevoResp;
      cambios.push('Operario responsable actualizado');
    }
  }
  if ('estado_especial' in body) {
    const estado = normalizarEstadoEspecial(body.estado_especial);
    if (!estado) {
      return NextResponse.json(
        { error: 'Estado inválido. Valores permitidos: pendiente, en proceso, completado.' },
        { status: 400 },
      );
    }
    if (estado !== actual.estadoEspecial) {
      updates.estadoEspecial = estado;
      updates.estadoCompletitud = estadoCompletitudDesdeEspecial(estado);
      cambios.push(`Estado Especiales: ${actual.estadoEspecial} → ${estado}`);
    }
  }
  if ('fecha_real' in body) {
    const nuevaFecha = limpiarTexto(body.fecha_real, 20);
    if (nuevaFecha !== actual.fechaReal) {
      updates.fechaReal = nuevaFecha;
      cambios.push(`Fecha real: ${nuevaFecha ?? 'sin fecha'}`);
    }
  }
  // Al completar sin fecha real explícita, se registra el día de hoy.
  if (updates.estadoEspecial === 'completado' && !updates.fechaReal && !actual.fechaReal) {
    updates.fechaReal = new Date().toISOString().slice(0, 10);
  }
  if ('etapas_especiales' in body) {
    updates.etapasEspeciales = etapasEspecialesConDefaults(body.etapas_especiales);
    cambios.push('Etapas de máquinas actualizadas');
  }

  // --- Módulo Lustre (campos editables en cualquier momento) ---
  if (tocaLustre) {
    if ('lustre_terminacion' in body || 'termino' in body || 'terminacion' in body) {
      const valor =
        limpiarTexto(body.lustre_terminacion ?? body.termino ?? body.terminacion, 160) ?? null;
      if (valor !== actual.lustreTerminacion) {
        updates.lustreTerminacion = valor;
        cambios.push(`Terminación: ${valor ?? 'sin definir'}`);
      }
    }
    if ('acabado' in body) {
      const acabado = body.acabado ? normalizarAcabadoLustre(body.acabado) : null;
      if (body.acabado && !acabado) {
        return NextResponse.json(
          { error: 'Acabado inválido. Valores permitidos: brillo, satinado, mate.' },
          { status: 400 },
        );
      }
      if (acabado !== actual.lustreAcabado) {
        updates.lustreAcabado = acabado;
        cambios.push(`Acabado: ${acabado ?? 'sin definir'}`);
      }
    }
    if ('poro' in body) {
      const poro = body.poro ? normalizarPoroLustre(body.poro) : null;
      if (body.poro && !poro) {
        return NextResponse.json(
          { error: 'Poro inválido. Valores permitidos: abierto, semiabierto, cerrado.' },
          { status: 400 },
        );
      }
      if (poro !== actual.lustrePoro) {
        updates.lustrePoro = poro;
        cambios.push(`Poro: ${poro ?? 'sin definir'}`);
      }
    }
    if ('producto' in body) {
      const producto = body.producto ? normalizarProductoLustre(body.producto) : null;
      if (body.producto && !producto) {
        return NextResponse.json(
          { error: 'Producto inválido. Valores permitidos: laca, poliuretano, otro.' },
          { status: 400 },
        );
      }
      if (producto !== actual.lustreProducto) {
        updates.lustreProducto = producto;
        cambios.push(`Producto: ${producto ?? 'sin definir'}`);
      }
    }
    let nuevoEstadoLustre = actual.lustreEstado;
    if ('estado_lustre' in body || 'lustre_estado' in body) {
      const estado = normalizarEstadoLustre(body.estado_lustre ?? body.lustre_estado);
      if (!estado) {
        return NextResponse.json(
          { error: 'Estado inválido. Valores permitidos: pendiente, en proceso, completado.' },
          { status: 400 },
        );
      }
      nuevoEstadoLustre = estado;
      if (estado !== actual.lustreEstado) {
        updates.lustreEstado = estado;
        updates.estadoCompletitud = estadoCompletitudDesdeLustre(estado);
        cambios.push(`Estado Lustre: ${actual.lustreEstado} → ${estado}`);
      }
    }
    if ('fecha_inicio' in body) {
      const fecha = limpiarTexto(body.fecha_inicio, 20);
      if (fecha !== actual.lustreFechaInicio) {
        updates.lustreFechaInicio = fecha;
        cambios.push(`Inicio Lustre: ${fecha ?? 'sin fecha'}`);
      }
    }
    if ('fecha_fin' in body) {
      const fecha = limpiarTexto(body.fecha_fin, 20);
      if (fecha !== actual.lustreFechaFin) {
        updates.lustreFechaFin = fecha;
        updates.fechaReal = fecha;
        cambios.push(`Fin Lustre: ${fecha ?? 'sin fecha'}`);
      }
    }
    // Al completar sin fecha fin explícita, se registra el día de hoy.
    if (nuevoEstadoLustre === 'completado' && !updates.lustreFechaFin && !actual.lustreFechaFin) {
      const hoy = new Date().toISOString().slice(0, 10);
      updates.lustreFechaFin = hoy;
      updates.fechaReal = hoy;
    }
    if ('etapas_lustre' in body) {
      updates.lustreEtapas = etapasLustreConDefaults(body.etapas_lustre);
      cambios.push('Procesos de Lustre actualizados');
    }
  }

  const [editada] = await db
    .update(seguimientoPiezas)
    .set(updates)
    .where(eq(seguimientoPiezas.id, piezaId))
    .returning();

  if (cambios.length > 0) {
    await db.insert(seguimientoPiezasHistorial).values({
      piezaId,
      sectorAnteriorId: actual.sectorActualId,
      sectorNuevoId: nuevoSectorId,
      etapaNombre: nombreEtapaHist,
      tipoEvento: 'actualizacion',
      detalleCambio: cambios.join(' · '),
      usuarioNombre: auth.sesion.nombre,
    });
  }

  if (actual.subproceso === 'Lustre' && cambios.length > 0) {
    await registrarAuditoria({
      usuarioId: auth.sesion.id,
      entidad: 'seguimiento_piezas',
      entidadId: piezaId,
      accion: 'lustre:actualizar',
      detalle: { cambios: cambios.join(' · ') },
    });
  }

  return NextResponse.json({ ok: true, pieza: editada });
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requerirGestion();
  if (auth.error || !auth.sesion) return auth.error!;

  const { id } = await params;
  const piezaId = parseIdPositivo(id);
  if (!piezaId) return NextResponse.json({ error: 'ID inválido.' }, { status: 400 });

  const [actual] = await db
    .select()
    .from(seguimientoPiezas)
    .where(eq(seguimientoPiezas.id, piezaId))
    .limit(1);
  if (!actual) return NextResponse.json({ error: 'Pieza no encontrada.' }, { status: 404 });

  // Borrado lógico: conserva la trazabilidad y el historial. Si ya estaba
  // archivada, la operación es idempotente.
  if (actual.archivadoEn) {
    return NextResponse.json({ ok: true, id: piezaId, archivada: true });
  }

  await db
    .update(seguimientoPiezas)
    .set({
      archivadoEn: new Date(),
      archivadoPorUsuarioId: auth.sesion.id,
      actualizadoEn: new Date(),
    })
    .where(eq(seguimientoPiezas.id, piezaId));

  await db.insert(seguimientoPiezasHistorial).values({
    piezaId,
    sectorAnteriorId: actual.sectorActualId,
    sectorNuevoId: actual.sectorActualId,
    etapaNombre: null,
    tipoEvento: 'archivado',
    detalleCambio: 'Pieza archivada (baja lógica, historial conservado)',
    usuarioNombre: auth.sesion.nombre,
  });

  if (actual.subproceso === 'Lustre') {
    await registrarAuditoria({
      usuarioId: auth.sesion.id,
      entidad: 'seguimiento_piezas',
      entidadId: piezaId,
      accion: 'lustre:archivar',
      detalle: { numero_ot: actual.numeroOt, tipo_pieza: actual.tipoPieza },
    });
  }

  return NextResponse.json({ ok: true, id: piezaId, archivada: true });
}