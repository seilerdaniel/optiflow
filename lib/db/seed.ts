import 'dotenv/config';
import crypto from 'node:crypto';
import { asc, eq } from 'drizzle-orm';
import { db, pool } from './index';
import {
  sectores,
  operarios,
  usuarios,
  objetivosProduccion,
  muroEspecialesSeguridad,
} from './schema';

function normalizar(texto: string): string {
  return texto
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function crearHashPassword(password: string) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

const EQUIPO_MURO_ESPECIALES = [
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

const ENCARGADO_MURO_ESPECIALES = 'Pablo';

/**
 * Garantiza el equipo del Muro de Especiales y la fila única de la Cruz de
 * Seguridad. Es idempotente: usa `nombre_norm` para no duplicar "Matías" y
 * sólo inserta la seguridad si todavía no existe.
 */
export async function sembrarEquipoMuroEspeciales(): Promise<void> {
  const [sectorEspeciales] = await db
    .select()
    .from(sectores)
    .where(eq(sectores.claveEspecial, 'especiales'))
    .orderBy(asc(sectores.ordenFlujo), asc(sectores.id))
    .limit(1);

  if (!sectorEspeciales) {
    console.warn('[!] Sin sector clave_especial = "especiales": no se sembró el equipo del Muro.');
    return;
  }

  const upsert = async (nombre: string, esEncargado: boolean) => {
    await db
      .insert(operarios)
      .values({
        nombre,
        nombreNorm: normalizar(nombre),
        sectorHabitualId: sectorEspeciales.id,
        esEncargado,
        activo: true,
      })
      .onConflictDoUpdate({
        target: operarios.nombreNorm,
        set: {
          nombre,
          sectorHabitualId: sectorEspeciales.id,
          esEncargado,
          activo: true,
        },
      });
  };

  for (const nombre of EQUIPO_MURO_ESPECIALES) {
    await upsert(nombre, false);
  }
  await upsert(ENCARGADO_MURO_ESPECIALES, true);

  await db
    .update(sectores)
    .set({ operariosSugeridos: EQUIPO_MURO_ESPECIALES.join(', ') })
    .where(eq(sectores.id, sectorEspeciales.id));

  await db
    .insert(muroEspecialesSeguridad)
    .values({
      sectorNombre: 'Especiales',
      diasSinAccidentes: 0,
      maquinasRiesgo:
        'Sierra Garlopa, Cepillo, Escuadradora, Tupí, Pantógrafo, Lijado, Armado, Pegado',
      notasSeguridad:
        'Cruz de Seguridad del sector Especiales. Registrar incidentes y mantener actualizada la racha.',
    })
    .onConflictDoNothing({ target: muroEspecialesSeguridad.sectorNombre });

  console.log(
    `[✓] Equipo del Muro de Especiales: ${EQUIPO_MURO_ESPECIALES.length} operarios + ${ENCARGADO_MURO_ESPECIALES} (encargado).`,
  );
}

/**
 * Detecta el estado previo a la reconciliación: sectores heredados activos,
 * especiales duplicados por clave y etapas superpuestas por línea.
 * No modifica nada; aborta el seed con instrucciones si hay inconsistencias.
 */
async function validarMaestroSectores(
  sectoresBase: Array<typeof sectores.$inferInsert>,
): Promise<void> {
  const filas = await db.select().from(sectores);
  const canonicos = new Set(sectoresBase.map((s) => s.nombreSector));
  const activos = filas.filter((f) => f.activo);
  const problemas: string[] = [];

  const porClave = new Map<string, string[]>();
  for (const s of activos) {
    if (!s.claveEspecial) continue;
    const lista = porClave.get(s.claveEspecial) ?? [];
    lista.push(`[${s.id}] ${s.nombreSector}`);
    porClave.set(s.claveEspecial, lista);
  }
  for (const [clave, lista] of porClave) {
    if (lista.length > 1) {
      problemas.push(`Especial '${clave}' duplicado: ${lista.join(', ')}`);
    }
  }

  const porEtapa = new Map<string, string[]>();
  for (const s of activos) {
    if (s.claveEspecial || s.lineaArea === 'General') continue;
    const clave = `${s.lineaArea}|${s.ordenFlujo}`;
    const lista = porEtapa.get(clave) ?? [];
    lista.push(`[${s.id}] ${s.nombreSector}`);
    porEtapa.set(clave, lista);

    if (!canonicos.has(s.nombreSector)) {
      problemas.push(
        `Sector no canónico activo: [${s.id}] ${s.nombreSector} (${s.lineaArea}, orden ${s.ordenFlujo})`,
      );
    }
  }
  for (const [etapa, lista] of porEtapa) {
    if (lista.length > 1) {
      problemas.push(`Etapas superpuestas en ${etapa}: ${lista.join(', ')}`);
    }
  }

  if (problemas.length > 0) {
    throw new Error(
      'Maestro de sectores inconsistente. Ejecutá scripts/reconciliar-sectores.sql ' +
        'en Neon antes de volver a sembrar:\n- ' +
        problemas.join('\n- '),
    );
  }
}

export async function ejecutarSeed() {
  console.log('Iniciando sincronización de maestros de planta...');

  // 1. Sectores de planta (Placares, Cocinas, Compartidos y Especiales)
  const sectoresBase = [
    // Línea Placares
    { nombreSector: 'Corte Placares', nombreCorto: 'Corte PL', lineaArea: 'Placares', ordenFlujo: 10, esCompartido: false, claveEspecial: null, umbralAlertaMinutos: 240 },
    { nombreSector: 'Pegado de Cantos Placares', nombreCorto: 'Cantos PL', lineaArea: 'Placares', ordenFlujo: 20, esCompartido: false, claveEspecial: null, umbralAlertaMinutos: 180 },
    { nombreSector: 'Mecanizado CNC Placares', nombreCorto: 'CNC PL', lineaArea: 'Placares', ordenFlujo: 30, esCompartido: false, claveEspecial: null, umbralAlertaMinutos: 240 },
    { nombreSector: 'Armado Placares', nombreCorto: 'Armado PL', lineaArea: 'Placares', ordenFlujo: 40, esCompartido: false, claveEspecial: null, umbralAlertaMinutos: 300 },

    // Línea Cocinas
    { nombreSector: 'Corte Cocinas', nombreCorto: 'Corte CO', lineaArea: 'Cocinas', ordenFlujo: 10, esCompartido: false, claveEspecial: null, umbralAlertaMinutos: 240 },
    { nombreSector: 'Pegado de Cantos Cocinas', nombreCorto: 'Cantos CO', lineaArea: 'Cocinas', ordenFlujo: 20, esCompartido: false, claveEspecial: null, umbralAlertaMinutos: 180 },
    { nombreSector: 'Mecanizado CNC Cocinas', nombreCorto: 'CNC CO', lineaArea: 'Cocinas', ordenFlujo: 30, esCompartido: false, claveEspecial: null, umbralAlertaMinutos: 240 },
    { nombreSector: 'Armado Cocinas', nombreCorto: 'Armado CO', lineaArea: 'Cocinas', ordenFlujo: 40, esCompartido: false, claveEspecial: null, umbralAlertaMinutos: 300 },

    // Compartidos Troncales
    { nombreSector: 'Colocación de Herrajes', nombreCorto: 'Herrajes', lineaArea: 'Compartido', ordenFlujo: 50, esCompartido: true, claveEspecial: null, umbralAlertaMinutos: 180 },
    { nombreSector: 'Control de Calidad', nombreCorto: 'Calidad', lineaArea: 'Compartido', ordenFlujo: 60, esCompartido: true, claveEspecial: null, umbralAlertaMinutos: 120 },
    { nombreSector: 'Embalaje Final', nombreCorto: 'Embalaje', lineaArea: 'Compartido', ordenFlujo: 70, esCompartido: true, claveEspecial: null, umbralAlertaMinutos: 120 },

    // Sub-flujos Especiales (paralelos tras Corte)
    { nombreSector: 'Vidriería / Rometal', nombreCorto: 'Vidrio', lineaArea: 'Compartido', ordenFlujo: 35, esCompartido: true, claveEspecial: 'vidrio', umbralAlertaMinutos: 240 },
    { nombreSector: 'Lustre y Laqueado', nombreCorto: 'Lustre', lineaArea: 'Compartido', ordenFlujo: 36, esCompartido: true, claveEspecial: 'lustre', umbralAlertaMinutos: 360 },
    { nombreSector: 'Herrería', nombreCorto: 'Herrería', lineaArea: 'Compartido', ordenFlujo: 37, esCompartido: true, claveEspecial: 'herreria', umbralAlertaMinutos: 240 },
    { nombreSector: 'Especiales a Medida', nombreCorto: 'Especiales', lineaArea: 'Compartido', ordenFlujo: 38, esCompartido: true, claveEspecial: 'especiales', umbralAlertaMinutos: 300 },
  ] satisfies Array<typeof sectores.$inferInsert>;

  // Fail closed: si el maestro todavía tiene sectores heredados o duplicados,
  // sembrar agregaría otra capa de duplicados. Se exige la reconciliación.
  await validarMaestroSectores(sectoresBase);

  for (const sec of sectoresBase) {
    await db
      .insert(sectores)
      .values(sec)
      // Upsert por nombre: repara linea/orden/flags de los canónicos ya existentes
      // sin crear una segunda fila.
      .onConflictDoUpdate({
        target: sectores.nombreSector,
        set: {
          nombreCorto: sec.nombreCorto,
          lineaArea: sec.lineaArea,
          ordenFlujo: sec.ordenFlujo,
          esCompartido: sec.esCompartido,
          claveEspecial: sec.claveEspecial,
          umbralAlertaMinutos: sec.umbralAlertaMinutos,
          activo: true,
        },
      });
  }

  // 3. Equipo del Muro de Especiales + Cruz de Seguridad (idempotente).
  await sembrarEquipoMuroEspeciales();

  // 4. Usuario Administrador por defecto (si no existe)
  const adminPass = process.env.OPTIFLOW_ADMIN_PASSWORD || '1369ringo';
  const { salt, hash } = crearHashPassword(adminPass);

  await db
    .insert(usuarios)
    .values({
      usuario: 'admin',
      nombre: 'Administrador Planta',
      nombreNorm: normalizar('Administrador Planta'),
      passwordHash: hash,
      passwordSalt: salt,
      rol: 'admin',
      activo: true,
    })
    .onConflictDoNothing({ target: usuarios.usuario });

  // 5. Objetivo mensual vigente (2026-11)
  const periodoActual = new Date().toISOString().slice(0, 7);
  await db
    .insert(objetivosProduccion)
    .values({
      periodo: periodoActual,
      metaMetrosTotales: '1200.00',
      metaMetrosPlacares: '800.00',
      metaMetrosCocinas: '400.00',
    })
    .onConflictDoNothing({ target: objetivosProduccion.periodo });

  console.log('[✓] Seed completado sin pisar datos existentes.');
}

// Ejecución directa por CLI
if (require.main === module) {
  ejecutarSeed()
    .catch((err) => {
      console.error('Error ejecutando seed:', err);
      process.exitCode = 1;
    })
    .finally(() => pool.end());
}