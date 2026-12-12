import { NextResponse } from 'next/server';
import { desc, eq, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import {
  historialMantenimiento,
  maquinasTpm,
  registrosTiempos,
  sectores,
} from '@/lib/db/schema';
import { obtenerSesionActual } from '@/lib/auth/session';
import { leerConfiguracionPlanta } from '@/lib/configuracion/planta';

export async function GET() {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });

  const [{ configuracion }, maquinasRows, horasPorSector, historialRows] = await Promise.all([
    leerConfiguracionPlanta(),
    db
      .select({
        maq: maquinasTpm,
        nombreSector: sectores.nombreSector,
        lineaArea: sectores.lineaArea,
      })
      .from(maquinasTpm)
      .innerJoin(sectores, eq(maquinasTpm.sectorId, sectores.id)),
    db
      .select({
        sectorId: registrosTiempos.sectorId,
        minutos: sql<number>`coalesce(sum(${registrosTiempos.duracionMinutos}), 0)`,
      })
      .from(registrosTiempos)
      .where(eq(registrosTiempos.estadoEtapa, 'Finalizado'))
      .groupBy(registrosTiempos.sectorId),
    db
      .select({
        hist: historialMantenimiento,
        nombreMaquina: maquinasTpm.nombreMaquina,
        tarea: maquinasTpm.tareaMantenimiento,
        nombreSector: sectores.nombreSector,
      })
      .from(historialMantenimiento)
      .innerJoin(maquinasTpm, eq(historialMantenimiento.maquinaTpmId, maquinasTpm.id))
      .innerJoin(sectores, eq(maquinasTpm.sectorId, sectores.id))
      .orderBy(desc(historialMantenimiento.fechaHora))
      .limit(50),
  ]);

  const horasMap = new Map(horasPorSector.map((h) => [h.sectorId, Number(h.minutos) / 60]));
  const umbralAdvertencia = configuracion.tpm_umbral_advertencia_pct;

  const maquinas = maquinasRows.map(({ maq, nombreSector, lineaArea }) => {
    const acum = Math.round((horasMap.get(maq.sectorId) ?? 0) * 100) / 100;
    const desdeUltimo = Math.max(0, Math.round((acum - maq.horasUltimoMantenimiento) * 100) / 100);
    const restantes = Math.max(0, Math.round((maq.intervaloHorasTarget - desdeUltimo) * 100) / 100);
    const pct = maq.intervaloHorasTarget > 0 ? Math.round((desdeUltimo / maq.intervaloHorasTarget) * 100) : 0;
    const estado =
      pct >= 100 ? 'critico' : pct >= umbralAdvertencia ? 'advertencia' : 'ok';

    return {
      id: maq.id,
      sector_id: maq.sectorId,
      nombre_sector: nombreSector,
      linea_area: lineaArea,
      nombre_maquina: maq.nombreMaquina,
      tarea_mantenimiento: maq.tareaMantenimiento,
      intervalo_horas_target: maq.intervaloHorasTarget,
      horas_acumuladas_sector: acum,
      horas_ultimo_mantenimiento: maq.horasUltimoMantenimiento,
      horas_desde_ultimo_mantenimiento: desdeUltimo,
      horas_restantes: restantes,
      pct_uso: pct,
      estado,
      activo: maq.activo,
    };
  });

  const activas = maquinas.filter((m) => m.activo);
  return NextResponse.json({
    maquinas,
    historial: historialRows.map(({ hist, nombreMaquina, tarea, nombreSector }) => ({
      id: hist.id,
      maquina_tpm_id: hist.maquinaTpmId,
      nombre_maquina: nombreMaquina,
      tarea_mantenimiento: tarea,
      nombre_sector: nombreSector,
      tecnico_operario: hist.tecnicoOperario,
      fecha_hora: hist.fechaHora.toISOString(),
      horas_acumuladas_al_service: hist.horasAcumuladasAlService,
      observaciones: hist.observaciones ?? null,
    })),
    resumen: {
      total: activas.length,
      ok: activas.filter((m) => m.estado === 'ok').length,
      advertencia: activas.filter((m) => m.estado === 'advertencia').length,
      critico: activas.filter((m) => m.estado === 'critico').length,
      inactivas: maquinas.length - activas.length,
    },
  });
}