import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';

import { pool } from '../lib/db';

/**
 * Aplica scripts/migracion-lustre.sql (idempotente) y verifica el resultado.
 *
 *   npm run migrar:lustre
 */
async function main() {
  const archivo = path.join(process.cwd(), 'scripts', 'migracion-lustre.sql');
  const sql = fs.readFileSync(archivo, 'utf8');

  console.log(`[→] Aplicando ${path.relative(process.cwd(), archivo)} ...`);
  await pool.query(sql);

  const { rows: columnas } = await pool.query<{ column_name: string }>(
    `select column_name
       from information_schema.columns
      where table_name = 'seguimiento_piezas'
        and column_name in (
          'lustre_terminacion', 'lustre_acabado', 'lustre_poro', 'lustre_producto',
          'lustre_estado', 'lustre_fecha_inicio', 'lustre_fecha_fin', 'lustre_etapas'
        )
      order by column_name`,
  );

  const { rows: indice } = await pool.query<{ indexname: string }>(
    `select indexname from pg_indexes
      where tablename = 'seguimiento_piezas'
        and indexname = 'idx_seg_piezas_lustre'`,
  );

  const { rows: sectores } = await pool.query<{ id: string; nombre_sector: string }>(
    `select id, nombre_sector
       from sectores
      where clave_especial = 'lustre'
      order by orden_flujo, id`,
  );

  console.log(`[✓] seguimiento_piezas: ${columnas.length}/8 columnas de Lustre.`);
  console.log(
    indice.length === 1
      ? '[✓] Índice idx_seg_piezas_lustre presente.'
      : '[!] Falta el índice idx_seg_piezas_lustre.',
  );
  console.log(`[✓] Sectores Lustre: ${sectores.length} (${sectores.map((s) => `#${s.id} ${s.nombre_sector}`).join(' · ')})`);

  const faltantes = [
    'lustre_terminacion',
    'lustre_acabado',
    'lustre_poro',
    'lustre_producto',
    'lustre_estado',
    'lustre_fecha_inicio',
    'lustre_fecha_fin',
    'lustre_etapas',
  ].filter((columna) => !columnas.some((c) => c.column_name === columna));

  if (faltantes.length > 0) {
    throw new Error(`Faltan columnas de Lustre: ${faltantes.join(', ')}`);
  }
  if (indice.length !== 1) {
    throw new Error('La migración no dejó el índice idx_seg_piezas_lustre.');
  }
  if (sectores.length === 0) {
    throw new Error('La migración no dejó un sector activo con clave_especial = "lustre".');
  }
}

main()
  .catch((error: unknown) => {
    console.error('Error aplicando la migración de Lustre:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
