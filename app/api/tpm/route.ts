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
import {
  calcularUsoTpm,
  normalizarUmbralAdvertencia,
} from '@/lib/tpm/estado';

export async function GET() {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });

  try {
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
    const umbralAdvertencia = normalizarUmbralAdvertencia(
      configuracion.tpm_umbral_advertencia_pct,
    );

    const maquinas = maquinasRows.map(({ maq, nombreSector, lineaArea }) => {
      const uso = calcularUsoTpm({
        horasAcumuladasSector: horasMap.get(maq.sectorId) ?? 0,
        horasUltimoMantenimiento: maq.horasUltimoMantenimiento,
        intervaloHorasTarget: maq.intervaloHorasTarget,
        umbralAdvertencia,
      });

      return {
        id: maq.id,
        sector_id: maq.sectorId,
        nombre_sector: nombreSector,
        linea_area: lineaArea,
        nombre_maquina: maq.nombreMaquina,
        tarea_mantenimiento: maq.tareaMantenimiento,
        intervalo_horas_target: maq.intervaloHorasTarget,
        horas_acumuladas_sector: uso.horasAcumuladas,
        horas_ultimo_mantenimiento: maq.horasUltimoMantenimiento,
        horas_desde_ultimo_mantenimiento: uso.horasDesdeUltimo,
        horas_restantes: uso.horasRestantes,
        pct_uso: uso.pctUso,
        estado: uso.estado,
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
  } catch (error) {
    console.error('[TPM GET]', error);
    return NextResponse.json(
      { error: 'No se pudo obtener el estado de mantenimiento. Intentá nuevamente.' },
      { status: 500 },
    );
  }
}
