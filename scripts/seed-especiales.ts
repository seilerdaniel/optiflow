import 'dotenv/config';
import { asc, eq } from 'drizzle-orm';

import { db, pool } from '../lib/db';
import { operarios, sectores } from '../lib/db/schema';

/**
 * Carga idempotente del equipo del sector Especiales.
 *
 *   npm run seed:especiales
 *
 * - Resuelve el sector canónico por `clave_especial` (menor orden de flujo) sin
 *   crear duplicados ni borrar sectores heredados.
 * - Crea/actualiza operarios por `nombre_norm` (sin duplicar "Matías"/"Matias").
 * - Deja a Pablo como encargado del sector y a Tomás asociado a Vidrio.
 */

function normalizar(texto: string): string {
  return texto
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

const EQUIPO_ESPECIALES = [
  'Mario',
  'Polaco',
  'Diego',
  'Gabriel',
  'Ariel',
  'Mauro',
  'Matías',
  'Guille',
  'Walter',
  'El gringo',
] as const;

const ENCARGADO_ESPECIALES = 'Pablo';
const RESPONSABLE_VIDRIO = 'Tomás';

async function resolverSector(clave: 'especiales' | 'vidrio') {
  const [sector] = await db
    .select()
    .from(sectores)
    .where(eq(sectores.claveEspecial, clave))
    .orderBy(asc(sectores.ordenFlujo), asc(sectores.id))
    .limit(1);
  return sector ?? null;
}

async function upsertOperario(
  nombre: string,
  cambios: { sectorHabitualId: number | null; esEncargado?: boolean },
) {
  const [fila] = await db
    .insert(operarios)
    .values({
      nombre,
      nombreNorm: normalizar(nombre),
      sectorHabitualId: cambios.sectorHabitualId,
      esEncargado: cambios.esEncargado ?? false,
      activo: true,
    })
    .onConflictDoUpdate({
      target: operarios.nombreNorm,
      set: {
        nombre,
        sectorHabitualId: cambios.sectorHabitualId,
        activo: true,
        ...(cambios.esEncargado === undefined ? {} : { esEncargado: cambios.esEncargado }),
      },
    })
    .returning({ id: operarios.id, nombre: operarios.nombre });

  return fila;
}

async function main() {
  const especiales = await resolverSector('especiales');
  if (!especiales) {
    throw new Error(
      'No existe un sector activo con clave_especial = "especiales". Creá el sector antes de sembrar el equipo.',
    );
  }

  const vidrio = await resolverSector('vidrio');

  console.log(
    `[→] Sector Especiales: [${especiales.id}] ${especiales.nombreSector} (${especiales.lineaArea}).`,
  );

  const creados: string[] = [];

  for (const nombre of EQUIPO_ESPECIALES) {
    const fila = await upsertOperario(nombre, { sectorHabitualId: especiales.id });
    if (fila) creados.push(`${fila.nombre} (#${fila.id})`);
  }

  const pablo = await upsertOperario(ENCARGADO_ESPECIALES, {
    sectorHabitualId: especiales.id,
    esEncargado: true,
  });

  if (vidrio) {
    const tomas = await upsertOperario(RESPONSABLE_VIDRIO, {
      sectorHabitualId: vidrio.id,
    });
    console.log(`[✓] ${tomas?.nombre ?? RESPONSABLE_VIDRIO} asociado a Vidrio (#${vidrio.id}).`);
  } else {
    console.log('[!] Sin sector activo con clave "vidrio": Tomás quedó sin sector habitual.');
  }

  await db
    .update(sectores)
    .set({ operariosSugeridos: EQUIPO_ESPECIALES.join(', ') })
    .where(eq(sectores.id, especiales.id));

  console.log(`[✓] Equipo de Especiales: ${creados.join(', ')}.`);
  console.log(`[✓] ${pablo?.nombre ?? ENCARGADO_ESPECIALES} es encargado de Especiales.`);
  console.log('[✓] Seed de Especiales completado (idempotente).');
}

main()
  .catch((error: unknown) => {
    console.error('Error sembrando Especiales:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
