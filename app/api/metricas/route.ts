// app/api/metricas/route.ts
import { NextResponse } from 'next/server';
import { GET as getObjetivo } from './objetivo-corte/route';

export async function GET(request: Request) {
  return getObjetivo(request);
}