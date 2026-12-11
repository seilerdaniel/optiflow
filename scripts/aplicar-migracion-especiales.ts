import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';

import { pool } from '../lib/db';

/**
 * Aplica scripts/migracion-especiales.sql (idempotente) y verifica el resultado.
 *
 *   npm run migrar:especiales
 */
async function main() {
  const archivo = path.join(process.cwd(), 'scripts', 'migracion-especiales.sql');
  const sql = fs.readFileSync(archivo, 'utf8');

  console.log(`[→] Aplicando ${path.relative(process.cwd(), archivo)} ...`);
  await pool.query(sql);

  const { rows: columnas } = await pool.query<{ column_name: string }>(
    `select column_name
       from information_schema.columns
      where table_name = 'seguimiento_piezas'
        and column_name in (
          'linea_area', 'ot_cliente', 'detalles', 'especificaciones',
          'operario_responsable_id', 'estado_especial', 'fecha_real', 'etapas_especiales'
        )
      order by column_name`,
  );

  const { rows: operarios } = await pool.query<{ column_name: string }>(
    `select column_name
       from information_schema.columns
      where table_name = 'operarios' and column_name = 'es_encargado'`,
  );

  console.log(`[✓] seguimiento_piezas: ${columnas.length}/8 columnas nuevas.`);
  console.log(
    operarios.length === 1
      ? '[✓] operarios.es_encargado presente.'
      : '[!] operarios.es_encargado no se encontró.',
  );
}

main()
  .catch((error: unknown) => {
    console.error('Error aplicando la migración:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
