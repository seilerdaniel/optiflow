import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';

import { pool } from '../lib/db';

/**
 * Aplica scripts/migracion-configuracion.sql (idempotente) y verifica el
 * resultado.
 *
 *   npm run migrar:configuracion
 */
async function main() {
  const archivo = path.join(process.cwd(), 'scripts', 'migracion-configuracion.sql');
  const sql = fs.readFileSync(archivo, 'utf8');

  console.log(`[→] Aplicando ${path.relative(process.cwd(), archivo)} ...`);
  await pool.query(sql);

  const { rows: columnas } = await pool.query<{ column_name: string }>(
    `select column_name
       from information_schema.columns
      where table_name = 'configuracion_planta'
      order by ordinal_position`,
  );

  const { rows: filas } = await pool.query<{ id: number; nombre_planta: string }>(
    `select id, nombre_planta from configuracion_planta order by id`,
  );

  const { rows: catalogos } = await pool.query<{ tipo: string; total: string }>(
    `select tipo, count(*)::text as total
       from catalogos_operativos
      group by tipo
      order by tipo`,
  );

  const { rows: auditoria } = await pool.query<{ total: string }>(
    `select count(*)::text as total from audit_logs`,
  );

  console.log(`[✓] Columnas en configuracion_planta: ${columnas.length}`);
  console.log(`    ${columnas.map((c) => c.column_name).join(', ')}`);
  console.log(`[✓] Filas de configuración: ${filas.length}`);
  for (const fila of filas) {
    console.log(`    #${fila.id} · ${fila.nombre_planta}`);
  }
  console.log('[✓] Catálogos operativos:');
  for (const catalogo of catalogos) {
    console.log(`    ${catalogo.tipo}: ${catalogo.total} ítem(s)`);
  }
  console.log(`[✓] audit_logs: ${auditoria[0]?.total ?? 0} evento(s)`);

  const faltantesTanda3 = [
    'placa_ancho_estandar_mm',
    'placa_alto_estandar_mm',
    'desperdicio_placa_pct',
    'exigir_panol_antes_herrajes',
    'exigir_bultos_y_nc_para_entregado',
    'densidad_tactil',
    'auto_refresco_segundos',
    'etiqueta_ancho_mm',
    'etiqueta_alto_mm',
    'copias_hoja_ruta',
  ].filter((columna) => !columnas.some((c) => c.column_name === columna));

  if (columnas.length === 0 || filas.length === 0 || catalogos.length === 0) {
    throw new Error('La migración no dejó las tablas/filas esperadas.');
  }
  if (faltantesTanda3.length > 0) {
    throw new Error(`Faltan columnas de Tanda 3: ${faltantesTanda3.join(', ')}`);
  }
}

main()
  .then(async () => {
    await pool.end();
    process.exit(0);
  })
  .catch(async (error) => {
    console.error('[x] Error aplicando la migración de configuración:', error);
    await pool.end().catch(() => undefined);
    process.exit(1);
  });
