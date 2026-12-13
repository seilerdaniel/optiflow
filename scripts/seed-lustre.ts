import 'dotenv/config';

import { pool } from '../lib/db';

/**
 * Garantiza el sector canónico de Lustre de forma idempotente.
 *
 *   npm run seed:lustre
 *
 * - Si ya existe un sector con clave_especial = "lustre", no crea otro.
 * - Si no existe, lo inserta como sector compartido sin tocar la ruta troncal.
 * - No modifica etapas ni registros existentes.
 */
async function main() {
  const { rows: existentes } = await pool.query<{
    id: string;
    nombre_sector: string;
    linea_area: string;
  }>(
    `select id, nombre_sector, linea_area
       from sectores
      where clave_especial = 'lustre'
      order by orden_flujo, id`,
  );

  if (existentes.length > 0) {
    console.log(
      `[✓] Sector Lustre ya existe: ${existentes
        .map((s) => `#${s.id} ${s.nombre_sector} (${s.linea_area})`)
        .join(' · ')}`,
    );
    console.log('[✓] Seed de Lustre idempotente: no se crearon duplicados.');
  } else {
    const { rows } = await pool.query<{ id: string; nombre_sector: string }>(
      `insert into sectores (
         nombre_sector, nombre_corto, linea_area, orden_flujo,
         es_compartido, clave_especial, umbral_alerta_minutos, activo
       )
       values ('Lustre y Laqueado', 'Lustre', 'Compartido', 36, true, 'lustre', 360, true)
       on conflict (nombre_sector) do update
         set clave_especial = 'lustre', activo = true
       returning id, nombre_sector`,
    );
    const creado = rows[0];
    console.log(`[✓] Sector Lustre creado: #${creado.id} ${creado.nombre_sector}.`);
  }

  const { rows: conteo } = await pool.query<{ total: string }>(
    `select count(*)::text as total from sectores where clave_especial = 'lustre'`,
  );
  console.log(`[✓] Sectores Lustre activos: ${conteo[0]?.total ?? '0'}.`);
}

main()
  .catch((error: unknown) => {
    console.error('Error sembrando Lustre:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
