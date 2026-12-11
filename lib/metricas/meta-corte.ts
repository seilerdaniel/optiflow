import type { MetricasObjetivo } from '@/types/optiflow';

interface ObjetivoMetaCorte {
  metaMetrosTotales: string;
  metaMetrosPlacares: string;
  metaMetrosCocinas: string;
  metaUnidadesTotales: string | null;
  metaMontoTotal: string | null;
  categoriaOArea: string | null;
}

interface OtMetaCorte {
  lineaArea: string;
  metrosLineales: string;
  fechaCreacion: Date;
}

/**
 * Cálculo único de la meta de corte. Lo consumen tanto
 * `GET /api/metricas/objetivo-corte` como el Centro de Encargados para que
 * ambos muestren exactamente el mismo número.
 */
export function calcularMetaCorte(
  objetivo: ObjetivoMetaCorte | undefined,
  ots: OtMetaCorte[],
  periodo: string,
  hoy: Date,
): MetricasObjetivo {
  const periodoActual = hoy.toISOString().slice(0, 7);
  const otsPeriodo = ots.filter((o) => o.fechaCreacion.toISOString().startsWith(periodo));

  const cortadosPlacares = otsPeriodo
    .filter((o) => o.lineaArea === 'Placares')
    .reduce((acc, o) => acc + Number(o.metrosLineales), 0);
  const cortadosCocinas = otsPeriodo
    .filter((o) => o.lineaArea === 'Cocinas')
    .reduce((acc, o) => acc + Number(o.metrosLineales), 0);
  const cortados = Math.round((cortadosPlacares + cortadosCocinas) * 100) / 100;

  const metaTotales = objetivo ? Number(objetivo.metaMetrosTotales) : 1200;
  const metaPlacares = objetivo ? Number(objetivo.metaMetrosPlacares) : 800;
  const metaCocinas = objetivo ? Number(objetivo.metaMetrosCocinas) : 400;

  const diasTranscurridos = Math.max(1, hoy.getDate());
  const diasTotales = 30;
  const ritmoDiario = Math.round((cortados / diasTranscurridos) * 100) / 100;
  const proyeccion = Math.round(ritmoDiario * diasTotales * 100) / 100;
  const diasRestantes = Math.max(0, diasTotales - diasTranscurridos);

  return {
    periodo,
    es_mes_en_curso: periodo === periodoActual,
    meta_configurada: Boolean(objetivo),
    meta: {
      totales: metaTotales,
      placares: metaPlacares,
      cocinas: metaCocinas,
      unidades: objetivo?.metaUnidadesTotales ? Number(objetivo.metaUnidadesTotales) : null,
      monto: objetivo?.metaMontoTotal ? Number(objetivo.metaMontoTotal) : null,
    },
    categoria_o_area: objetivo?.categoriaOArea ?? null,
    cortados,
    porcentaje: metaTotales > 0 ? Math.round((cortados / metaTotales) * 100) : null,
    dias: {
      transcurridos: diasTranscurridos,
      totales: diasTotales,
      restantes: diasRestantes,
    },
    ritmo_diario: ritmoDiario,
    ritmo_necesario:
      Math.round(((metaTotales - cortados) / Math.max(1, diasRestantes)) * 100) / 100,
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
  };
}
