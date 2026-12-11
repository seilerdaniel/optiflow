import { NextResponse } from 'next/server';
import { eq, inArray } from 'drizzle-orm';
import { db } from '@/lib/db';
import { ordenesTrabajo, registrosTiempos, sectores } from '@/lib/db/schema';
import { obtenerSesionActual } from '@/lib/auth/session';
import { mapearRegistroAPI } from '@/lib/flujo/servicio';

export async function GET() {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });

  try {
    const ahora = new Date();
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
      .where(inArray(registrosTiempos.estadoEtapa, ['En Proceso', 'Pausado']));

    const abiertas = filas.map(({ reg, numeroOt, cliente, modelo, nombreSector, nombreCorto }) => {
      const inicio = reg.fechaHoraInicio ? new Date(reg.fechaHoraInicio).getTime() : ahora.getTime();
      const inicioValido = Number.isFinite(inicio) ? inicio : ahora.getTime();
      const ms = Math.max(0, ahora.getTime() - inicioValido);
      let segPausa = reg.segundosPausados ?? 0;
      if (reg.pausaInicio) {
        const pausa = new Date(reg.pausaInicio).getTime();
        if (Number.isFinite(pausa)) {
          segPausa += Math.max(0, (ahora.getTime() - pausa) / 1000);
        }
      }
      const minTranscurridos = Math.max(0, Math.round(((ms / 1000 - segPausa) / 60) * 10) / 10);

      return {
        ...mapearRegistroAPI(reg, {
          numero_ot: numeroOt,
          cliente,
          modelo,
          nombre_sector: nombreSector,
          nombre_corto: nombreCorto,
        }),
        minutos_transcurridos: minTranscurridos,
      };
    });

    const porSector = new Map<number, { sector_id: number; nombre_sector: string; ordenes_activas: string[] }>();
    for (const item of abiertas) {
      const actual = porSector.get(item.sector_id) ?? {
        sector_id: item.sector_id,
        nombre_sector: item.nombre_sector ?? '',
        ordenes_activas: [],
      };
      if (item.numero_ot) actual.ordenes_activas.push(item.numero_ot);
      porSector.set(item.sector_id, actual);
    }

    return NextResponse.json({
      ahora: ahora.toISOString(),
      etapas_abiertas: abiertas,
      actividad_sectores: Array.from(porSector.values()).map((s) => ({
        ...s,
        abiertas: s.ordenes_activas.length,
      })),
    });
  } catch (error) {
    console.error('GET /api/estado', error);
    return NextResponse.json(
      { error: 'No se pudo obtener el estado de planta. Intentá nuevamente.' },
      { status: 500 },
    );
  }
}