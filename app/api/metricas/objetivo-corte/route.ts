import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { objetivosProduccion, ordenesTrabajo } from '@/lib/db/schema';
import { obtenerSesionActual } from '@/lib/auth/session';
import { tieneCapacidad } from '@/lib/auth/permisos';

export async function GET(request: Request) {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const hoy = new Date();
  const periodoActual = hoy.toISOString().slice(0, 7);
  const periodo = searchParams.get('periodo') || periodoActual;

  const [[obj], ots] = await Promise.all([
    db.select().from(objetivosProduccion).where(eq(objetivosProduccion.periodo, periodo)).limit(1),
    db.select().from(ordenesTrabajo),
  ]);

  const otsPeriodo = ots.filter((o) => o.fechaCreacion.toISOString().startsWith(periodo));
  const cortadosPlacares = otsPeriodo
    .filter((o) => o.lineaArea === 'Placares')
    .reduce((acc, o) => acc + Number(o.metrosLineales), 0);
  const cortadosCocinas = otsPeriodo
    .filter((o) => o.lineaArea === 'Cocinas')
    .reduce((acc, o) => acc + Number(o.metrosLineales), 0);
  const cortados = Math.round((cortadosPlacares + cortadosCocinas) * 100) / 100;

  const metaTotales = obj ? Number(obj.metaMetrosTotales) : 1200;
  const metaPlacares = obj ? Number(obj.metaMetrosPlacares) : 800;
  const metaCocinas = obj ? Number(obj.metaMetrosCocinas) : 400;

  const diasTranscurridos = Math.max(1, hoy.getDate());
  const diasTotales = 30;
  const ritmoDiario = Math.round((cortados / diasTranscurridos) * 100) / 100;
  const proyeccion = Math.round(ritmoDiario * diasTotales * 100) / 100;

  return NextResponse.json({
    periodo,
    es_mes_en_curso: periodo === periodoActual,
    meta_configurada: Boolean(obj),
    meta: {
      totales: metaTotales,
      placares: metaPlacares,
      cocinas: metaCocinas,
      unidades: obj?.metaUnidadesTotales ? Number(obj.metaUnidadesTotales) : null,
      monto: obj?.metaMontoTotal ? Number(obj.metaMontoTotal) : null,
    },
    categoria_o_area: obj?.categoriaOArea ?? null,
    cortados,
    porcentaje: metaTotales > 0 ? Math.round((cortados / metaTotales) * 100) : null,
    dias: {
      transcurridos: diasTranscurridos,
      totales: diasTotales,
      restantes: Math.max(0, diasTotales - diasTranscurridos),
    },
    ritmo_diario: ritmoDiario,
    ritmo_necesario: Math.max(0, Math.round(((metaTotales - cortados) / Math.max(1, diasTotales - diasTranscurridos)) * 100) / 100),
    proyeccion_cierre: proyeccion,
    diferencia_proyeccion: Math.round((proyeccion - metaTotales) * 100) / 100,
    por_linea: [
      {
        linea: 'Placares',
        meta: metaPlacares,
        cortados: cortadosPlacares,
        porcentaje: metaPlacares > 0 ? Math.round((cortadosPlacares / metaPlacares) * 100) : null,
      },
      {
        linea: 'Cocinas',
        meta: metaCocinas,
        cortados: cortadosCocinas,
        porcentaje: metaCocinas > 0 ? Math.round((cortadosCocinas / metaCocinas) * 100) : null,
      },
    ],
    serie: [],
    ots_contadas: otsPeriodo.length,
    generado_en: hoy.toISOString(),
  });
}

export async function POST(request: Request) {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });
  if (!tieneCapacidad(sesion.rol, 'configurar_objetivos')) {
    return NextResponse.json({ error: 'Sin permisos de gestión.' }, { status: 403 });
  }

  const body = await request.json();
  const periodo = String(body.periodo ?? new Date().toISOString().slice(0, 7));

  await db
    .insert(objetivosProduccion)
    .values({
      periodo,
      metaMetrosTotales: String(Number(body.meta_metros_totales ?? 1200).toFixed(2)),
      metaMetrosPlacares: String(Number(body.meta_metros_placares ?? 800).toFixed(2)),
      metaMetrosCocinas: String(Number(body.meta_metros_cocinas ?? 400).toFixed(2)),
    })
    .onConflictDoUpdate({
      target: objetivosProduccion.periodo,
      set: {
        metaMetrosTotales: String(Number(body.meta_metros_totales ?? 1200).toFixed(2)),
        metaMetrosPlacares: String(Number(body.meta_metros_placares ?? 800).toFixed(2)),
        metaMetrosCocinas: String(Number(body.meta_metros_cocinas ?? 400).toFixed(2)),
      },
    });

  return NextResponse.json({ ok: true });
}