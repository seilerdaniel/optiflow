import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema';

const globalForDb = globalThis as unknown as { pool?: Pool };

function getConnectionString(): string {
  const url = process.env.DATABASE_URL || process.env.SUPABASE_DB_URL;
  if (!url) {
    throw new Error('Falta la variable de entorno DATABASE_URL (Neon o Supabase PostgreSQL URI).');
  }
  return url;
}

function isLocalhost(url: string): boolean {
  try {
    const { hostname } = new URL(url);
    return /^(localhost|127\.0\.0\.1|0\.0\.0\.0|[?::1]?)$/i.test(hostname);
  } catch {
    return false;
  }
}

const connectionString = getConnectionString();

const pool =
  globalForDb.pool ??
  new Pool({
    connectionString,
    max: process.env.VERCEL ? 3 : 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
    ssl: isLocalhost(connectionString) ? false : { rejectUnauthorized: false },
  });

if (process.env.NODE_ENV !== 'production') {
  globalForDb.pool = pool;
}

export const db = drizzle(pool, { schema });
export { pool };