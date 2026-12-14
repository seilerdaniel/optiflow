import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';

import { pool } from '../lib/db';

/**
 * Aplica scripts/migracion-muro-especiales.sql (idempotente) y verifica el
 * resultado.
 *
 *   npm run migrar:muro-especiales
 */
async function main() {
  const archivo = path.join(process.cwd(), 'scripts', 'migracion-muro-especiales.sql');
  const sql = fs.readFileSync(archivo, 'utf8');

  console.log(`[→] Aplicando ${path.relative(process.cwd(), archivo)} ...`);
  await pool.query(sql);

  const { rows: tablas } = await pool.query<{ table_name: string }>(
    `select table_name
       from information_schema.tables
      where table_schema = 'public'
        and table_name in (
          'muro_especiales_items',
          'muro_especiales_etapas',
          'muro_especiales_reprocesos',
          'muro_especiales_seguridad'
        )
      order by table_name`,
  );

  const { rows: seguridad } = await pool.query<{ id: string; sector_nombre: string }>(
    `select id, sector_nombre
       from muro_especiales_seguridad
      where sector_nombre = 'Especiales'`,
  );

  console.log(`[✓] Tablas del Muro: ${tablas.map((t) => t.table_name).join(' · ')}`);
  console.log(
    seguridad.length === 1
      ? `[✓] Cruz de Seguridad lista (#${seguridad[0].id} ${seguridad[0].sector_nombre}).`
      : '[!] Falta la fila de seguridad del sector Especiales.',
  );

  if (tablas.length !== 4) {
    throw new Error('La migración no dejó las 4 tablas del Muro de Especiales.');
  }
  if (seguridad.length !== 1) {
    throw new Error('La migración no dejó la fila única de la Cruz de Seguridad.');
  }
}

main()
  .catch((error: unknown) => {
    console.error(
      'Error aplicando la migración del Muro de Especiales:',
      error instanceof Error ? error.message : error,
    );
    process.exitCode = 1;
  })
  .finally(() => pool.end());
