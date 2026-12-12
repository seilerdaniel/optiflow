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

  console.log(`[✓] Columnas en configuracion_planta: ${columnas.length}`);
  console.log(`    ${columnas.map((c) => c.column_name).join(', ')}`);
  console.log(`[✓] Filas de configuración: ${filas.length}`);
  for (const fila of filas) {
    console.log(`    #${fila.id} · ${fila.nombre_planta}`);
  }

  if (columnas.length === 0 || filas.length === 0) {
    throw new Error('La migración no dejó la tabla/fila esperada.');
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
