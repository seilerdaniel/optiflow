import { tieneCapacidad, type Capacidad } from '@/lib/auth/permisos';
import type { RolUsuario } from '@/types/optiflow';

export type VarianteTutorial = 'oficina' | 'terminal';

export interface DestinoPaso {
  label: string;
  href: string;
}

export interface PasoTutorial {
  id: string;
  titulo: string;
  descripcion: string;
  puntos?: readonly string[];
  destino?: DestinoPaso;
  /** El paso sólo se muestra si el rol tiene todas estas capacidades. */
  capacidades?: readonly Capacidad[];
  /** El paso sólo se muestra a estos roles. */
  roles?: readonly RolUsuario[];
}

/**
 * Recorrido para el shell administrativo. El orden sigue el flujo real de una
 * OT: alta, despiece, planta, seguimiento, calidad y despacho.
 */
export const PASOS_OFICINA: readonly PasoTutorial[] = [
  {
    id: 'bienvenida',
    titulo: 'OptiFlow en tres minutos',
    descripcion:
      'Esta guía recorre las pantallas en el mismo orden en que se mueve una orden de trabajo en la planta.',
    puntos: [
      'La barra lateral agrupa todo en Planta, Maestros y Control.',
      'Una OT nace en Órdenes, se despieza en Oficina Técnica y se ejecuta en la Terminal.',
      'Podés cerrar con Esc y retomar después: el avance queda guardado.',
    ],
  },
  {
    id: 'dashboard',
    titulo: 'Dashboard de producción',
    descripcion:
      'Es el tablero de arranque del día: metas de corte, OTs en piso, etapas abiertas y cumplimiento del período.',
    puntos: [
      'Leé primero el cumplimiento de meta y la proyección del período.',
      'El bloque de OTs en piso muestra qué está en proceso y qué está detenido.',
      'Los indicadores los calcula el API; la pantalla sólo los presenta.',
    ],
    destino: { label: 'Dashboard', href: '/admin/dashboard' },
  },
  {
    id: 'metas',
    titulo: 'Metas de corte',
    descripcion:
      'La meta se fija por línea (Placares y Cocinas) y en totales. Sin meta configurada no hay porcentajes ni proyección.',
    puntos: [
      'Usá el botón de edición de meta del Dashboard para cargar los metros del período.',
      'Cargá primero Placares y Cocinas; el total se contrasta contra esos valores.',
      'El avance se alimenta de los metros cortados que registra la planta.',
    ],
    destino: { label: 'Editar meta en Dashboard', href: '/admin/dashboard' },
    capacidades: ['configurar_objetivos'],
  },
  {
    id: 'altas-ot',
    titulo: 'Alta y gestión de OTs',
    descripcion:
      'En Órdenes de trabajo se crean las OTs con cliente, obra, línea y prioridad, y se sigue su estado general.',
    puntos: [
      'La OT recorre Pendiente, En Producción, Lista para Despacho y Entregada.',
      'Desde el listado abrís la hoja de ruta y editás los datos de cabecera.',
      'La baja de una OT no borra su historial: queda archivada para auditoría.',
    ],
    destino: { label: 'Órdenes de trabajo', href: '/admin/ordenes' },
    capacidades: ['gestionar_ot'],
  },
  {
    id: 'despiece',
    titulo: 'Oficina Técnica y despiece',
    descripcion:
      'Acá se convierte la OT en piezas: módulos, medidas, materiales y observaciones por pieza.',
    puntos: [
      'Elegí la OT y cargá módulos y piezas; cada pieza admite su propia observación.',
      'Al guardar el despiece se generan los bultos numerados de esa OT.',
      'La hoja de ruta imprimible lleva un QR que abre la terminal con la OT ya elegida.',
    ],
    destino: { label: 'Oficina Técnica', href: '/admin/oficina-tecnica/despiece' },
    capacidades: ['editar_despiece'],
  },
  {
    id: 'despacho',
    titulo: 'Despacho y logística',
    descripcion:
      'El control de bultos vive en la hoja de ruta de la OT: qué bulto subió al flete y qué herrajes salieron del pañol.',
    puntos: [
      'Tildá cada bulto cuando se carga en el flete; el estado queda registrado con fecha.',
      'La entrega de herrajes se controla desde la lista del pañol de la misma OT.',
      'Una OT no debería pasar a Entregada con bultos pendientes de carga.',
    ],
    destino: { label: 'Hoja de ruta y despacho', href: '/admin/oficina-tecnica/despiece' },
    capacidades: ['gestionar_despacho'],
  },
  {
    id: 'centro-encargados',
    titulo: 'Centro de Encargados',
    descripcion:
      'Una sola vista diaria para el encargado: avance por OT, subflujos especiales, meta del día y alertas.',
    puntos: [
      'Revisá primero las OTs retrasadas: el sistema marca el desvío contra la fecha comprometida.',
      'Los subflujos (Vidrio, Lustre, Herrería, Especiales) muestran si traban el flujo principal.',
      'Las acciones rápidas te llevan derecho a la pantalla donde se resuelve cada alerta.',
    ],
    destino: { label: 'Centro de Encargados', href: '/admin/centro-encargado' },
    roles: ['admin', 'encargado'],
  },
  {
    id: 'seguimiento',
    titulo: 'Seguimiento de Piezas',
    descripcion:
      'El avance pieza por pieza: subproceso, estado de completitud y el historial completo de cada cambio.',
    puntos: [
      'Cada pieza tiene subproceso (Troncal, Vidrio, Lustre, Herrería, Especiales, Mecanizado) y estado.',
      'Los estados válidos son Pendiente, En Ruta, Listo y Reproceso.',
      'El botón de historial muestra quién cambió qué y cuándo, incluso de piezas archivadas.',
    ],
    destino: { label: 'Seguimiento de Piezas', href: '/admin/seguimiento-piezas' },
    capacidades: ['gestionar_seguimiento'],
  },
  {
    id: 'materiales',
    titulo: 'Materiales y pañol',
    descripcion:
      'El catálogo que usan el despiece y la planta: placas por espesor y color, más los herrajes del pañol.',
    puntos: [
      'Cargá espesor, color y descripción tal como los nombra el proveedor.',
      'Los herrajes del pañol se descuentan al registrar la entrega de una OT.',
      'Si falta un material, revisá acá antes de suponer un error de despiece.',
    ],
    destino: { label: 'Materiales', href: '/admin/materiales' },
    capacidades: ['gestionar_panol'],
  },
  {
    id: 'calidad',
    titulo: 'Calidad (QMS)',
    descripcion:
      'Registro de no conformidades por tipo de falla, con estados de reproceso y seguimiento del FTT.',
    puntos: [
      'Cargá la NC contra la OT y la pieza afectada, con tipo de falla y observación.',
      'Los estados son Pendiente, En Reproceso, Resuelto y Descartado.',
      'El FTT y los reprocesos se leen en esta misma pantalla, sin planillas aparte.',
    ],
    destino: { label: 'Calidad', href: '/admin/calidad' },
    capacidades: ['resolver_nc'],
  },
  {
    id: 'mantenimiento',
    titulo: 'Mantenimiento (TPM)',
    descripcion:
      'Mantenimiento preventivo calculado por horas netas de uso de cada máquina o sector.',
    puntos: [
      'Configurá las tareas y su intervalo en horas netas, no en días de calendario.',
      'El sistema acumula horas reales de etapa finalizada y avisa cuando toca intervenir.',
      'Registrá cada intervención para que el contador vuelva a cero con respaldo.',
    ],
    destino: { label: 'Mantenimiento', href: '/admin/mantenimiento' },
    capacidades: ['registrar_mantenimiento'],
  },
  {
    id: 'maestros',
    titulo: 'Operarios, sectores y flujos',
    descripcion:
      'Los maestros que ordenan la planta: personal activo y el orden de etapas de cada línea.',
    puntos: [
      'Un operario inactivo no puede fichar etapas en la terminal.',
      'En Sectores se define el orden del flujo por línea; la terminal lo valida al iniciar.',
      'Cambiar el orden del flujo afecta las etapas nuevas, no las ya fichadas.',
    ],
    destino: { label: 'Sectores y flujos', href: '/admin/sectores' },
    capacidades: ['gestionar_maestros'],
  },
  {
    id: 'terminal',
    titulo: 'Terminal de planta',
    descripcion:
      'La pantalla táctil del piso. Es el único lugar donde se ficha el tiempo real de cada etapa.',
    puntos: [
      'Se abre desde la barra lateral o desde el QR de la hoja de ruta.',
      'El operario inicia, pausa con motivo, reanuda y finaliza su etapa.',
      'Todo lo que se ficha acá alimenta el Dashboard, el seguimiento y el TPM.',
    ],
    destino: { label: 'Abrir terminal', href: '/terminal' },
  },
  {
    id: 'cierre',
    titulo: 'Listo: ya conocés el recorrido',
    descripcion:
      'Podés reabrir esta guía cuando quieras con el botón Guía, abajo a la derecha, o reiniciarla desde la tarjeta.',
    puntos: [
      'Si algo no coincide con lo que ves, avisá antes de improvisar un dato.',
      'Cada pantalla respeta el rol: si falta un botón, es permiso, no un error.',
      'El botón Guía reinicia el tutorial y vuelve al paso 1 cuando lo necesites.',
    ],
  },
];

/** Recorrido de la terminal táctil, pensado para el operario de planta. */
export const PASOS_TERMINAL: readonly PasoTutorial[] = [
  {
    id: 'terminal-bienvenida',
    titulo: 'Bienvenido a la terminal de planta',
    descripcion:
      'Esta pantalla táctil ficha el tiempo real de cada etapa. Acá no se cargan datos de la OT: sólo se ejecuta.',
    puntos: [
      'Arriba ves el reloj de planta y el botón para cambiar de turno.',
      'La terminal recuerda tu último nombre de operario en este dispositivo.',
      'La guía se cierra con Esc o con el botón Guía, y retoma donde la dejaste.',
    ],
  },
  {
    id: 'terminal-seleccion',
    titulo: 'Elegir OT, sector y operario',
    descripcion:
      'El formulario de inicio pide tres datos: la orden activa, el sector donde vas a trabajar y tu nombre.',
    puntos: [
      'Si escaneaste el QR de la hoja de ruta, la OT llega ya seleccionada.',
      'Sólo aparecen OTs activas y sectores habilitados para esa línea.',
      'Elegí tu nombre del maestro de operarios; si no está, pedí que lo carguen.',
    ],
  },
  {
    id: 'terminal-iniciar',
    titulo: 'Iniciar la etapa',
    descripcion:
      'Con los tres datos completos, "Iniciar etapa" abre el registro y arranca el reloj de esa pieza.',
    puntos: [
      'El API valida reglas del flujo: OT no finalizada, sector activo y línea correcta.',
      'Si el orden de etapas no corresponde, devuelve un conflicto con la acción sugerida.',
      'Leé el mensaje antes de reintentar: casi siempre indica qué etapa falta.',
    ],
  },
  {
    id: 'terminal-pausar',
    titulo: 'Pausar con motivo',
    descripcion:
      'Si el trabajo se detiene, pausá la etapa. El motivo es obligatorio y el tiempo pausado no se descuenta del neto.',
    puntos: [
      'Motivos: falta de herrajes, error de plano, ajuste de herramienta, rotura de placa u otro.',
      'Podés sumar una observación corta para el encargado.',
      'La etapa queda marcada como Pausado y sigue visible en la lista.',
    ],
  },
  {
    id: 'terminal-reanudar',
    titulo: 'Reanudar la etapa',
    descripcion:
      'Cuando se resuelve el problema, "Reanudar" cierra el evento de pausa y vuelve a correr el reloj.',
    puntos: [
      'El sistema guarda cada pausa con su duración exacta.',
      'Los minutos pausados quedan fuera del tiempo neto de la etapa.',
      'El encargado ve esas pausas en el Centro de Encargados y en el TPM.',
    ],
  },
  {
    id: 'terminal-finalizar',
    titulo: 'Finalizar la etapa',
    descripcion:
      '"Finalizar etapa" cierra el registro y suma el tiempo neto al avance de la OT. No se puede deshacer.',
    puntos: [
      'La confirmación muestra la OT y el sector antes de cerrar.',
      'Si la etapa estaba pausada, el cierre también descuenta ese tiempo.',
      'Al finalizar, la pieza avanza en Seguimiento de Piezas.',
    ],
  },
  {
    id: 'terminal-etapas',
    titulo: 'Etapas abiertas',
    descripcion:
      'La lista inferior muestra todo lo que está fichado ahora: OT, sector, operario, minutos y estado.',
    puntos: [
      'Usá Actualizar si trabajás en otra pestaña o volvés de una pausa larga.',
      'Sólo podés operar etapas propias; las de otro operario se rechazan con 403.',
      'Cerrá sesión al terminar el turno en un dispositivo compartido.',
    ],
  },
];

export function pasosParaRol(rol: RolUsuario, variante: VarianteTutorial): readonly PasoTutorial[] {
  if (variante === 'terminal') return PASOS_TERMINAL;

  return PASOS_OFICINA.filter((paso) => {
    if (paso.roles && !paso.roles.includes(rol)) return false;
    if (paso.capacidades && !paso.capacidades.every((capacidad) => tieneCapacidad(rol, capacidad))) {
      return false;
    }
    return true;
  });
}
