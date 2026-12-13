import { NextResponse } from 'next/server';

import { tieneCapacidad } from '@/lib/auth/permisos';
import { obtenerSesionActual } from '@/lib/auth/session';
import {
  esColumnaFaltante,
  esTablaFaltante,
  guardarConfiguracionPlanta,
  leerConfiguracionPlanta,
  validarCambiosConfiguracion,
} from '@/lib/configuracion/planta';
import { registrarAuditoria } from '@/lib/configuracion/auditoria';

async function manejarGuardado(request: Request) {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });

  if (!tieneCapacidad(sesion.rol, 'configurar_planta')) {
    return NextResponse.json({ error: 'Sin permisos para configurar la planta.' }, { status: 403 });
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json({ error: 'El cuerpo de la solicitud es inválido.' }, { status: 400 });
  }

  const permitePlanta = sesion.rol === 'admin';
  const validacion = validarCambiosConfiguracion(body, permitePlanta);
  if (!validacion.ok) {
    return NextResponse.json({ error: validacion.error }, { status: validacion.status });
  }

  try {
    const configuracion = await guardarConfiguracionPlanta(validacion.cambios, sesion.nombre);

    await registrarAuditoria({
      usuarioId: sesion.id,
      entidad: 'configuracion_planta',
      entidadId: 1,
      accion: 'actualizar',
      detalle: validacion.cambios as Record<string, unknown>,
    });

    return NextResponse.json({ configuracion, persistido: true });
  } catch (error) {
    console.error('[PUT/PATCH /api/configuracion]', error);
    if (esTablaFaltante(error) || esColumnaFaltante(error)) {
      return NextResponse.json(
        {
          error:
            'La configuración de Tanda 3 todavía no está migrada. Aplicá la migración con "npm run migrar:configuracion".',
        },
        { status: 503 },
      );
    }
    return NextResponse.json(
      { error: 'No se pudo guardar la configuración de planta.' },
      { status: 500 },
    );
  }
}

export async function GET() {
  const sesion = await obtenerSesionActual();
  if (!sesion) return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });

  if (!tieneCapacidad(sesion.rol, 'configurar_planta')) {
    return NextResponse.json({ error: 'Sin permisos para ver la configuración.' }, { status: 403 });
  }

  try {
    const { configuracion, persistido } = await leerConfiguracionPlanta();
    return NextResponse.json({
      configuracion,
      persistido,
      permisos: {
        planta: sesion.rol === 'admin',
        flujo: tieneCapacidad(sesion.rol, 'configurar_planta'),
        usuarios: tieneCapacidad(sesion.rol, 'gestionar_usuarios'),
        sesiones: tieneCapacidad(sesion.rol, 'gestionar_sesiones'),
        catalogos: tieneCapacidad(sesion.rol, 'configurar_planta'),
        auditoria: tieneCapacidad(sesion.rol, 'ver_auditoria'),
      },
    });
  } catch (error) {
    console.error('[GET /api/configuracion]', error);
    return NextResponse.json(
      { error: 'No se pudo leer la configuración de planta.' },
      { status: 500 },
    );
  }
}

export async function PUT(request: Request) {
  return manejarGuardado(request);
}

export async function PATCH(request: Request) {
  return manejarGuardado(request);
}
