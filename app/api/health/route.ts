import { NextResponse } from 'next/server';

import { pool } from '@/lib/db';

/**
 * Health check ligero: no requiere sesión y sólo verifica que PostgreSQL
 * responda. No expone credenciales ni detalles internos del error.
 */
export async function GET() {
  const inicio = Date.now();

  try {
    await pool.query('select 1');
    return NextResponse.json(
      {
        ok: true,
        base_datos: { conectada: true, latencia_ms: Date.now() - inicio },
        fecha: new Date().toISOString(),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    console.error('[health] PostgreSQL no responde', error);
    return NextResponse.json(
      {
        ok: false,
        base_datos: { conectada: false, latencia_ms: null },
        fecha: new Date().toISOString(),
      },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
