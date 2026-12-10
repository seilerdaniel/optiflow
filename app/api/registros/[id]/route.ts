import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { ordenesTrabajo, registrosTiempos, sectores } from '@/lib/db/schema';
import { obtenerSesionActual } from '@/lib/auth/session';
import { mapearRegistroAPI } from '@/lib/flujo/servicio';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });

  const { id } = await params;
  const regId = Number(id);
  const [fila] = await db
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
    .where(eq(registrosTiempos.id, regId))
    .limit(1);

  if (!fila) return NextResponse.json({ error: 'Registro no encontrado.' }, { status: 404 });

  return NextResponse.json({
    registro: mapearRegistroAPI(fila.reg, {
      numero_ot: fila.numeroOt,
      cliente: fila.cliente,
      modelo: fila.modelo,
      nombre_sector: fila.nombreSector,
      nombre_corto: fila.nombreCorto,
    }),
  });
}