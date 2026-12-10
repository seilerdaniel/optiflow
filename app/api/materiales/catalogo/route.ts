import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { otMateriales } from '@/lib/db/schema';
import { obtenerSesionActual } from '@/lib/auth/session';

export async function GET() {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });

  const filas = await db.select().from(otMateriales);
  const mapa = new Map<
    string,
    {
      material_nombre: string;
      familia: string;
      espesor_mm: number | null;
      placas_requeridas: number;
      placas_consumidas: number;
      placas_restantes: number;
      pct_consumo: number;
      ots: Set<number>;
      ultima_fecha: string | null;
    }
  >();

  for (const m of filas) {
    const req = Number(m.cantidadPlacas);
    const cons = Number(m.cantidadConsumida);
    const curr = mapa.get(m.materialNombre) ?? {
      material_nombre: m.materialNombre,
      familia: 'Tableros',
      espesor_mm: 18,
      placas_requeridas: 0,
      placas_consumidas: 0,
      placas_restantes: 0,
      pct_consumo: 0,
      ots: new Set<number>(),
      ultima_fecha: null,
    };
    curr.placas_requeridas += req;
    curr.placas_consumidas += cons;
    curr.placas_restantes = Math.max(0, curr.placas_requeridas - curr.placas_consumidas);
    curr.pct_consumo =
      curr.placas_requeridas > 0 ? Math.round((curr.placas_consumidas / curr.placas_requeridas) * 100) : 0;
    curr.ots.add(m.otId);
    curr.ultima_fecha = m.fechaActualizacion.toISOString();
    mapa.set(m.materialNombre, curr);
  }

  const catalogo = Array.from(mapa.values()).map(({ ots, ...rest }) => ({
    ...rest,
    ots_usan: ots.size,
  }));

  return NextResponse.json({
    total: catalogo.length,
    espesores_disponibles: [18],
    resumen_familias: [
      {
        familia: 'Tableros',
        materiales: catalogo.length,
        requeridas: catalogo.reduce((a, c) => a + c.placas_requeridas, 0),
        consumidas: catalogo.reduce((a, c) => a + c.placas_consumidas, 0),
      },
    ],
    catalogo,
    nota: 'Consolidado en tiempo real desde Neon PostgreSQL.',
  });
}