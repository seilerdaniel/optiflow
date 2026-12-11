import 'dotenv/config';
import crypto from 'node:crypto';
import { eq } from 'drizzle-orm';

import { db, pool } from '../lib/db';
import { usuarios } from '../lib/db/schema';

/**
 * Alta idempotente de cuentas individuales de Encargado de Planta.
 *
 * Uso recomendado (la contraseña no queda en el historial del shell):
 *   $env:OPTIFLOW_ENCARGADO_PASSWORD = '...'
 *   npm run crear-encargado -- --usuario jperez --nombre "Juan Pérez"
 *
 * Para rotar la contraseña o reactivar una cuenta existente:
 *   npm run crear-encargado -- --usuario jperez --nombre "Juan Pérez" --reset
 *
 * Sin `--reset` nunca pisa una cuenta existente ni su contraseña.
 */

interface Argumentos {
  usuario: string;
  nombre: string;
  password: string;
  reset: boolean;
}

function normalizar(texto: string): string {
  return texto
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function leerArgumentos(argv: string[]): Argumentos {
  const valores = new Map<string, string>();
  let reset = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--reset') {
      reset = true;
      continue;
    }
    if (arg.startsWith('--')) {
      const [clave, inline] = arg.slice(2).split('=', 2);
      const valor = inline ?? argv[i + 1];
      if (inline === undefined) i += 1;
      if (valor !== undefined) valores.set(clave, valor);
    }
  }

  const usuario = (valores.get('usuario') ?? '').trim().toLowerCase();
  const nombre = (valores.get('nombre') ?? '').trim();
  const password = valores.get('password') ?? process.env.OPTIFLOW_ENCARGADO_PASSWORD ?? '';

  if (!/^[a-z0-9][a-z0-9._-]{2,31}$/.test(usuario)) {
    throw new Error(
      'Usuario inválido. Usá entre 3 y 32 caracteres: letras minúsculas, números, punto, guion o guion bajo.',
    );
  }
  if (nombre.length < 3) {
    throw new Error('Falta --nombre con el nombre real del encargado.');
  }
  if (password.length < 8) {
    throw new Error(
      'Contraseña demasiado corta (mínimo 8). Pasala con --password o con la variable OPTIFLOW_ENCARGADO_PASSWORD.',
    );
  }

  return { usuario, nombre, password, reset };
}

function crearHashPassword(password: string) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

async function main() {
  const args = leerArgumentos(process.argv.slice(2));

  const [existente] = await db
    .select({ id: usuarios.id, rol: usuarios.rol })
    .from(usuarios)
    .where(eq(usuarios.usuario, args.usuario))
    .limit(1);

  if (existente && !args.reset) {
    console.log(
      `[=] La cuenta "${args.usuario}" ya existe (id ${existente.id}, rol ${existente.rol}). ` +
        'No se modificó nada. Usá --reset para rotar la contraseña.',
    );
    return;
  }

  const { salt, hash } = crearHashPassword(args.password);

  if (existente) {
    await db
      .update(usuarios)
      .set({
        nombre: args.nombre,
        nombreNorm: normalizar(args.nombre),
        passwordHash: hash,
        passwordSalt: salt,
        rol: 'encargado',
        activo: true,
        intentosFallidos: 0,
        bloqueadoHasta: null,
      })
      .where(eq(usuarios.id, existente.id));
    console.log(`[✓] Cuenta "${args.usuario}" actualizada como encargado (id ${existente.id}).`);
    return;
  }

  const [creada] = await db
    .insert(usuarios)
    .values({
      usuario: args.usuario,
      nombre: args.nombre,
      nombreNorm: normalizar(args.nombre),
      passwordHash: hash,
      passwordSalt: salt,
      rol: 'encargado',
      activo: true,
    })
    .returning({ id: usuarios.id });

  console.log(`[✓] Cuenta de encargado "${args.usuario}" creada (id ${creada?.id}).`);
  console.log('    Ya puede iniciar sesión y abrir /admin/centro-encargado.');
}

main()
  .catch((error: unknown) => {
    console.error('Error:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
