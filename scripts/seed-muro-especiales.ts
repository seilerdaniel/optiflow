import 'dotenv/config';

import { pool } from '../lib/db';
import { sembrarEquipoMuroEspeciales } from '../lib/db/seed';

/**
 * Seed idempotente del Muro de Especiales: equipo del sector, encargado Pablo
 * y fila única de la Cruz de Seguridad.
 *
 *   npm run seed:muro-especiales
 */
async function main() {
  await sembrarEquipoMuroEspeciales();
  console.log('[✓] Seed del Muro de Especiales completado (idempotente).');
}

main()
  .catch((error: unknown) => {
    console.error(
      'Error sembrando el Muro de Especiales:',
      error instanceof Error ? error.message : error,
    );
    process.exitCode = 1;
  })
  .finally(() => pool.end());
