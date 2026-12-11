import React from 'react';
import { redirect } from 'next/navigation';
import { asc, desc, eq, isNull } from 'drizzle-orm';
import { db } from '@/lib/db';
import {
  etapasSector,
  modulosProduccion,
  operarios,
  sectores,
  seguimientoPiezas,
} from '@/lib/db/schema';
import { obtenerSesionActual } from '@/lib/auth/session';
import { obtenerOrdenesEnriquecidas } from '@/lib/flujo/servicio';
import { SeguimientoWorkspace } from '@/components/seguimiento/SeguimientoWorkspace';

export const dynamic = 'force-dynamic';

export default async function SeguimientoPiezasPage() {
  // Defensa en profundidad: el layout ya redirige, pero esta página accede a la
  // base directamente y no debe renderizar datos sin sesión válida.
  const sesion = await obtenerSesionActual();
  if (!sesion) redirect('/login?siguiente=/admin/seguimiento-piezas');

  const [piezasRows, sectoresRows, etapasRows, operariosRows, modulosRows, ordenes] =
    await Promise.all([
      db
        .select()
        .from(seguimientoPiezas)
        .where(isNull(seguimientoPiezas.archivadoEn))
        .orderBy(desc(seguimientoPiezas.id)),
      db.select().from(sectores).orderBy(asc(sectores.ordenFlujo), asc(sectores.id)),
      db.select().from(etapasSector).orderBy(asc(etapasSector.orden), asc(etapasSector.id)),
      db.select().from(operarios).where(eq(operarios.activo, true)).orderBy(asc(operarios.nombre)),
      db.select().from(modulosProduccion).orderBy(asc(modulosProduccion.nombre)),
      obtenerOrdenesEnriquecidas(),
    ]);

  const secMap = new Map(sectoresRows.map((s) => [s.id, s]));
  const etaMap = new Map(etapasRows.map((e) => [e.id, e]));
  const opeMap = new Map(operariosRows.map((o) => [o.id, o]));
  const modMap = new Map(modulosRows.map((m) => [m.id, m]));

  const etapasPorSector = new Map<number, typeof etapasRows>();
  for (const et of etapasRows) {
    const arr = etapasPorSector.get(et.sectorId) ?? [];
    arr.push(et);
    etapasPorSector.set(et.sectorId, arr);
  }

  const sectoresConEtapas = sectoresRows.map((s) => ({
    ...s,
    etapas: (etapasPorSector.get(s.id) ?? []).map((et) => ({
      ...et,
      id: Number(et.id),
    })),
  }));

  const piezasIniciales = piezasRows.map((p) => {
    const sec = p.sectorActualId ? secMap.get(p.sectorActualId) : undefined;
    const eta = p.etapaActualId ? etaMap.get(p.etapaActualId) : undefined;
    const enc = p.encargadoSeguimientoId ? opeMap.get(p.encargadoSeguimientoId) : undefined;
    const corteEnc = p.encargadoCorteId ? opeMap.get(p.encargadoCorteId) : undefined;
    const mod = p.moduloId ? modMap.get(p.moduloId) : undefined;

    return {
      ...p,
      id: Number(p.id),
      fechaOrdenCorte: p.fechaOrdenCorte?.toISOString() ?? null,
      nombre_sector: sec?.nombreSector ?? null,
      nombre_corto_sector: sec?.nombreCorto ?? null,
      nombre_etapa: eta?.nombreEtapa ?? null,
      color_etapa: eta?.colorBadge ?? null,
      encargado_nombre: enc?.nombre ?? null,
      encargado_corte_nombre: corteEnc?.nombre ?? null,
      modulo_nombre: mod?.nombre ?? null,
    };
  });

  const operariosSerializados = operariosRows.map((o) => ({
    id: o.id,
    nombre: o.nombre,
    activo: o.activo,
    fecha_creacion: o.fechaCreacion.toISOString(),
  }));

  const modulosSerializados = modulosRows.map((m) => ({
    ...m,
    id: Number(m.id),
  }));

  return (
    <SeguimientoWorkspace
      piezasIniciales={piezasIniciales}
      sectoresIniciales={sectoresConEtapas}
      operariosIniciales={operariosSerializados}
      modulosIniciales={modulosSerializados}
      ordenesIniciales={ordenes}
    />
  );
}