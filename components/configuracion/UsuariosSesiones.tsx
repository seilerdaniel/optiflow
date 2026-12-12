'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';

import { Badge, type BadgeTone } from '@/components/Badge';
import { AlertIcon, CheckIcon, ClockIcon } from '@/components/icons';
import { browserApi, isApiError } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import type {
  RolUsuario,
  SesionesAdminResponse,
  UsuarioAdmin,
  UsuariosAdminResponse,
} from '@/types/optiflow';

interface UsuariosSesionesProps {
  usuarioActualId: number;
}

type Feedback = { tone: 'success' | 'error' | 'warning'; texto: string } | null;

type Confirmacion =
  | { tipo: 'cerrar_sesion'; sesionId: number; etiqueta: string }
  | {
      tipo: 'limpiar';
      accion: 'cerrar_expiradas' | 'eliminar_cerradas';
      etiqueta: string;
    }
  | null;

const ROLES: { valor: RolUsuario; etiqueta: string }[] = [
  { valor: 'admin', etiqueta: 'Administrador' },
  { valor: 'oficina_tecnica', etiqueta: 'Oficina Técnica' },
  { valor: 'encargado', etiqueta: 'Encargado' },
  { valor: 'calidad', etiqueta: 'Calidad' },
  { valor: 'operario', etiqueta: 'Operario' },
];

const ROL_TONE: Record<RolUsuario, BadgeTone> = {
  admin: 'danger',
  oficina_tecnica: 'info',
  encargado: 'warning',
  calidad: 'cian',
  operario: 'neutral',
};

const NUEVO_INICIAL = {
  usuario: '',
  nombre: '',
  rol: 'operario' as RolUsuario,
  password: '',
  telefono_whatsapp: '',
  email: '',
};

interface EdicionUsuario {
  nombre: string;
  rol: RolUsuario;
  activo: boolean;
  telefono_whatsapp: string;
  email: string;
  password: string;
}

function etiquetaRol(rol: RolUsuario): string {
  return ROLES.find((r) => r.valor === rol)?.etiqueta ?? rol;
}

export function UsuariosSesiones({ usuarioActualId }: UsuariosSesionesProps) {
  const [usuarios, setUsuarios] = useState<UsuarioAdmin[]>([]);
  const [sesiones, setSesiones] = useState<SesionesAdminResponse | null>(null);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback>(null);

  const [nuevo, setNuevo] = useState(NUEVO_INICIAL);
  const [creando, setCreando] = useState(false);

  const [editandoId, setEditandoId] = useState<number | null>(null);
  const [edicion, setEdicion] = useState<EdicionUsuario | null>(null);
  const [guardandoId, setGuardandoId] = useState<number | null>(null);

  const [sesionCerrando, setSesionCerrando] = useState<number | null>(null);
  const [limpiando, setLimpiando] = useState<string | null>(null);
  const [confirmacion, setConfirmacion] = useState<Confirmacion>(null);

  const cargar = useCallback(async (silencioso = false) => {
    if (!silencioso) setCargando(true);
    setErrorCarga(null);

    const [usuariosResult, sesionesResult] = await Promise.allSettled([
      browserApi<UsuariosAdminResponse>('/api/usuarios'),
      browserApi<SesionesAdminResponse>('/api/sesiones'),
    ]);

    if (usuariosResult.status === 'fulfilled') {
      setUsuarios(usuariosResult.value.usuarios);
    } else {
      setErrorCarga(
        isApiError(usuariosResult.reason)
          ? usuariosResult.reason.message
          : 'No se pudo leer el listado de usuarios.',
      );
    }

    if (sesionesResult.status === 'fulfilled') {
      setSesiones(sesionesResult.value);
    } else {
      setSesiones(null);
      setErrorCarga((actual) =>
        actual ??
        (isApiError(sesionesResult.reason)
          ? sesionesResult.reason.message
          : 'No se pudieron leer las sesiones.'),
      );
    }

    if (!silencioso) setCargando(false);
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  useEffect(() => {
    if (!confirmacion) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setConfirmacion(null);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmacion]);

  async function crearUsuario(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (creando) return;
    setCreando(true);
    setFeedback(null);

    try {
      await browserApi<{ usuario: UsuarioAdmin }>('/api/usuarios', {
        method: 'POST',
        body: JSON.stringify({
          usuario: nuevo.usuario,
          nombre: nuevo.nombre,
          rol: nuevo.rol,
          password: nuevo.password,
          telefono_whatsapp: nuevo.telefono_whatsapp.trim() || null,
          email: nuevo.email.trim() || null,
        }),
      });
      setNuevo(NUEVO_INICIAL);
      setFeedback({ tone: 'success', texto: 'Usuario creado. Ya puede iniciar sesión.' });
      await cargar(true);
    } catch (error) {
      setFeedback({
        tone: 'error',
        texto: isApiError(error) ? error.message : 'No se pudo crear el usuario.',
      });
    } finally {
      setCreando(false);
    }
  }

  function comenzarEdicion(usuario: UsuarioAdmin) {
    setEditandoId(usuario.id);
    setEdicion({
      nombre: usuario.nombre,
      rol: usuario.rol,
      activo: usuario.activo,
      telefono_whatsapp: usuario.telefono_whatsapp ?? '',
      email: usuario.email ?? '',
      password: '',
    });
    setFeedback(null);
  }

  async function guardarEdicion(event: FormEvent<HTMLFormElement>, usuario: UsuarioAdmin) {
    event.preventDefault();
    if (!edicion || guardandoId !== null) return;
    setGuardandoId(usuario.id);
    setFeedback(null);

    const payload: Record<string, unknown> = {
      nombre: edicion.nombre,
      rol: edicion.rol,
      activo: edicion.activo,
      telefono_whatsapp: edicion.telefono_whatsapp.trim() || null,
      email: edicion.email.trim() || null,
    };
    if (edicion.password.trim()) payload.password = edicion.password;

    try {
      await browserApi<{ usuario: UsuarioAdmin }>(`/api/usuarios/${usuario.id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setEditandoId(null);
      setEdicion(null);
      setFeedback({
        tone: 'success',
        texto: edicion.password.trim()
          ? 'Usuario actualizado y contraseña restablecida.'
          : 'Usuario actualizado.',
      });
      await cargar(true);
    } catch (error) {
      setFeedback({
        tone: 'error',
        texto: isApiError(error) ? error.message : 'No se pudo actualizar el usuario.',
      });
    } finally {
      setGuardandoId(null);
    }
  }

  async function ejecutarConfirmacion() {
    const pendiente = confirmacion;
    setConfirmacion(null);
    if (!pendiente) return;
    setFeedback(null);

    if (pendiente.tipo === 'cerrar_sesion') {
      setSesionCerrando(pendiente.sesionId);
      try {
        await browserApi<{ ok: boolean }>(`/api/sesiones/${pendiente.sesionId}`, {
          method: 'DELETE',
        });
        setFeedback({ tone: 'success', texto: 'Sesión cerrada. El usuario deberá volver a entrar.' });
        await cargar(true);
      } catch (error) {
        setFeedback({
          tone: 'error',
          texto: isApiError(error) ? error.message : 'No se pudo cerrar la sesión.',
        });
      } finally {
        setSesionCerrando(null);
      }
      return;
    }

    setLimpiando(pendiente.accion);
    try {
      const data = await browserApi<{ ok: boolean; cantidad: number }>('/api/sesiones/limpiar', {
        method: 'POST',
        body: JSON.stringify({ accion: pendiente.accion }),
      });
      setFeedback({
        tone: 'success',
        texto:
          pendiente.accion === 'cerrar_expiradas'
            ? `${data.cantidad} sesión(es) expirada(s) marcadas como cerradas.`
            : `${data.cantidad} sesión(es) cerrada(s) eliminadas del historial.`,
      });
      await cargar(true);
    } catch (error) {
      setFeedback({
        tone: 'error',
        texto: isApiError(error) ? error.message : 'No se pudieron limpiar las sesiones.',
      });
    } finally {
      setLimpiando(null);
    }
  }

  const resumenSesiones = sesiones?.resumen ?? { activas: 0, expiradas: 0, cerradas: 0 };

  return (
    <div className="space-y-4">
      {feedback ? (
        <p
          role="status"
          className={`flex items-start gap-2 rounded-xl border px-4 py-3 text-sm ${
            feedback.tone === 'success'
              ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200'
              : feedback.tone === 'warning'
                ? 'border-amber-400/30 bg-amber-400/10 text-amber-200'
                : 'border-cocinas/40 bg-cocinas/15 text-red-200'
          }`}
        >
          {feedback.tone === 'success' ? (
            <CheckIcon className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <AlertIcon className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          {feedback.texto}
        </p>
      ) : null}

      {errorCarga ? (
        <p role="alert" className="rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm text-amber-200">
          {errorCarga}
        </p>
      ) : null}

      <section className="panel">
        <div className="panel-header">
          <div>
            <h2 className="text-sm font-semibold text-white">Alta de usuario</h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Creá accesos con rol, contraseña inicial y WhatsApp para avisos operativos.
            </p>
          </div>
          <Badge tone="cian">Solo administrador</Badge>
        </div>

        <form onSubmit={crearUsuario} className="panel-body grid gap-4 lg:grid-cols-2">
          <label className="block">
            <span className="label">Usuario de acceso</span>
            <input
              type="text"
              value={nuevo.usuario}
              onChange={(event) => setNuevo((prev) => ({ ...prev, usuario: event.target.value }))}
              required
              minLength={3}
              maxLength={60}
              pattern="[a-z0-9._-]+"
              autoComplete="off"
              className="input mt-1.5 font-mono"
              placeholder="ej.: jperez"
            />
            <span className="mt-1.5 block text-xs text-slate-500">
              Minúsculas, números, punto, guion o guion bajo.
            </span>
          </label>

          <label className="block">
            <span className="label">Nombre y apellido</span>
            <input
              type="text"
              value={nuevo.nombre}
              onChange={(event) => setNuevo((prev) => ({ ...prev, nombre: event.target.value }))}
              required
              maxLength={120}
              className="input mt-1.5"
            />
          </label>

          <label className="block">
            <span className="label">Rol</span>
            <select
              value={nuevo.rol}
              onChange={(event) =>
                setNuevo((prev) => ({ ...prev, rol: event.target.value as RolUsuario }))
              }
              className="select mt-1.5"
            >
              {ROLES.map((rol) => (
                <option key={rol.valor} value={rol.valor}>
                  {rol.etiqueta}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="label">Contraseña inicial</span>
            <input
              type="password"
              value={nuevo.password}
              onChange={(event) => setNuevo((prev) => ({ ...prev, password: event.target.value }))}
              required
              minLength={8}
              maxLength={200}
              autoComplete="new-password"
              className="input mt-1.5"
              placeholder="Mínimo 8 caracteres"
            />
          </label>

          <label className="block">
            <span className="label">WhatsApp</span>
            <input
              type="tel"
              value={nuevo.telefono_whatsapp}
              onChange={(event) =>
                setNuevo((prev) => ({ ...prev, telefono_whatsapp: event.target.value }))
              }
              maxLength={30}
              className="input mt-1.5"
              placeholder="+54 9 11 5555-5555"
            />
          </label>

          <label className="block">
            <span className="label">Email (opcional)</span>
            <input
              type="email"
              value={nuevo.email}
              onChange={(event) => setNuevo((prev) => ({ ...prev, email: event.target.value }))}
              maxLength={160}
              className="input mt-1.5"
            />
          </label>

          <div className="flex items-end lg:col-span-2">
            <button type="submit" disabled={creando} className="btn btn-primary">
              {creando ? 'Creando…' : 'Crear usuario'}
            </button>
          </div>
        </form>
      </section>

      <section className="panel">
        <div className="panel-header">
          <div>
            <h2 className="text-sm font-semibold text-white">Usuarios</h2>
            <p className="mt-0.5 text-xs text-slate-400">
              {cargando ? 'Cargando…' : `${usuarios.length} usuario(s) registrados`}
            </p>
          </div>
        </div>

        <div className="panel-body">
          {usuarios.length === 0 && !cargando ? (
            <p className="text-sm text-slate-500">Todavía no hay usuarios para mostrar.</p>
          ) : (
            <div className="grid gap-3 xl:grid-cols-2">
              {usuarios.map((usuario) => {
                const esPropio = usuario.id === usuarioActualId;
                const editando = editandoId === usuario.id && edicion !== null;
                const bloqueado =
                  usuario.bloqueado_hasta !== null &&
                  new Date(usuario.bloqueado_hasta).getTime() > Date.now();

                return (
                  <article
                    key={usuario.id}
                    className="rounded-xl border border-white/10 bg-white/[0.02] p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-white">{usuario.nombre}</p>
                        <p className="mt-0.5 font-mono text-xs text-slate-400">
                          @{usuario.usuario}
                          {esPropio ? ' · vos' : ''}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone={ROL_TONE[usuario.rol]}>{etiquetaRol(usuario.rol)}</Badge>
                        <Badge tone={usuario.activo ? 'success' : 'muted'} dot>
                          {usuario.activo ? 'Activo' : 'Inactivo'}
                        </Badge>
                        {bloqueado ? <Badge tone="warning">Bloqueado</Badge> : null}
                      </div>
                    </div>

                    {!editando ? (
                      <>
                        <dl className="mt-3 grid gap-1.5 text-xs text-slate-400 sm:grid-cols-2">
                          <div>
                            <dt className="text-slate-500">WhatsApp</dt>
                            <dd className="text-slate-300">{usuario.telefono_whatsapp || '—'}</dd>
                          </div>
                          <div>
                            <dt className="text-slate-500">Último acceso</dt>
                            <dd className="text-slate-300">{formatDateTime(usuario.ultimo_acceso)}</dd>
                          </div>
                        </dl>
                        <div className="mt-3 flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => comenzarEdicion(usuario)}
                            className="btn btn-ghost min-h-9 px-3 text-xs"
                          >
                            Editar / resetear clave
                          </button>
                        </div>
                      </>
                    ) : (
                      <form
                        onSubmit={(event) => guardarEdicion(event, usuario)}
                        className="mt-3 space-y-3 border-t border-white/10 pt-3"
                      >
                        <div className="grid gap-3 sm:grid-cols-2">
                          <label className="block sm:col-span-2">
                            <span className="label">Nombre y apellido</span>
                            <input
                              type="text"
                              value={edicion.nombre}
                              onChange={(event) =>
                                setEdicion({ ...edicion, nombre: event.target.value })
                              }
                              required
                              maxLength={120}
                              className="input mt-1.5"
                            />
                          </label>
                          <label className="block">
                            <span className="label">Rol</span>
                            <select
                              value={edicion.rol}
                              onChange={(event) =>
                                setEdicion({ ...edicion, rol: event.target.value as RolUsuario })
                              }
                              disabled={esPropio}
                              className="select mt-1.5"
                            >
                              {ROLES.map((rol) => (
                                <option key={rol.valor} value={rol.valor}>
                                  {rol.etiqueta}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="flex items-center gap-2 pt-6 text-sm text-slate-300">
                            <input
                              type="checkbox"
                              checked={edicion.activo}
                              onChange={(event) =>
                                setEdicion({ ...edicion, activo: event.target.checked })
                              }
                              disabled={esPropio}
                              className="focus-ring h-5 w-5 rounded border-white/20 bg-antracita accent-cian"
                            />
                            Usuario activo
                          </label>
                          <label className="block">
                            <span className="label">WhatsApp</span>
                            <input
                              type="tel"
                              value={edicion.telefono_whatsapp}
                              onChange={(event) =>
                                setEdicion({ ...edicion, telefono_whatsapp: event.target.value })
                              }
                              maxLength={30}
                              className="input mt-1.5"
                            />
                          </label>
                          <label className="block">
                            <span className="label">Email</span>
                            <input
                              type="email"
                              value={edicion.email}
                              onChange={(event) =>
                                setEdicion({ ...edicion, email: event.target.value })
                              }
                              maxLength={160}
                              className="input mt-1.5"
                            />
                          </label>
                          <label className="block sm:col-span-2">
                            <span className="label">Nueva contraseña (opcional)</span>
                            <input
                              type="password"
                              value={edicion.password}
                              onChange={(event) =>
                                setEdicion({ ...edicion, password: event.target.value })
                              }
                              minLength={8}
                              maxLength={200}
                              autoComplete="new-password"
                              className="input mt-1.5"
                              placeholder="Dejar vacío para conservar la actual"
                            />
                          </label>
                        </div>

                        {esPropio ? (
                          <p className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-xs text-slate-400">
                            No podés desactivar tu propio usuario ni quitarte el rol de administrador.
                          </p>
                        ) : null}

                        <div className="flex flex-wrap gap-2">
                          <button
                            type="submit"
                            disabled={guardandoId === usuario.id}
                            className="btn btn-primary min-h-9 px-3 text-xs"
                          >
                            {guardandoId === usuario.id ? 'Guardando…' : 'Guardar cambios'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditandoId(null);
                              setEdicion(null);
                            }}
                            className="btn btn-ghost min-h-9 px-3 text-xs"
                          >
                            Cancelar
                          </button>
                        </div>
                      </form>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>

      <section className="panel">
        <div className="panel-header">
          <div>
            <h2 className="text-sm font-semibold text-white">Sesiones</h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Cerrá sesiones remotas o limpiá el historial para destrabar accesos.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Badge tone="success">{resumenSesiones.activas} activas</Badge>
            <Badge tone="warning">{resumenSesiones.expiradas} expiradas</Badge>
            <Badge tone="muted">{resumenSesiones.cerradas} cerradas</Badge>
          </div>
        </div>

        <div className="panel-body space-y-3">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={limpiando !== null}
              onClick={() =>
                setConfirmacion({
                  tipo: 'limpiar',
                  accion: 'cerrar_expiradas',
                  etiqueta: 'Marcar todas las sesiones expiradas como cerradas',
                })
              }
              className="btn btn-ghost min-h-9 px-3 text-xs"
            >
              {limpiando === 'cerrar_expiradas' ? 'Limpiando…' : 'Cerrar expiradas'}
            </button>
            <button
              type="button"
              disabled={limpiando !== null}
              onClick={() =>
                setConfirmacion({
                  tipo: 'limpiar',
                  accion: 'eliminar_cerradas',
                  etiqueta: 'Eliminar del historial todas las sesiones cerradas',
                })
              }
              className="btn btn-danger min-h-9 px-3 text-xs"
            >
              {limpiando === 'eliminar_cerradas' ? 'Eliminando…' : 'Eliminar cerradas'}
            </button>
            <button
              type="button"
              onClick={() => void cargar()}
              className="btn btn-ghost min-h-9 px-3 text-xs"
            >
              Actualizar listado
            </button>
          </div>

          {!sesiones ? (
            <p className="text-sm text-slate-500">Sin datos de sesiones disponibles.</p>
          ) : sesiones.sesiones.length === 0 ? (
            <p className="text-sm text-slate-500">No hay sesiones registradas.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-left text-sm">
                <thead className="text-[11px] uppercase tracking-[0.12em] text-slate-500">
                  <tr className="border-b border-white/10">
                    <th className="py-2 pr-3 font-medium">Usuario</th>
                    <th className="py-2 pr-3 font-medium">Rol</th>
                    <th className="py-2 pr-3 font-medium">Inicio</th>
                    <th className="py-2 pr-3 font-medium">Expira</th>
                    <th className="py-2 pr-3 font-medium">IP</th>
                    <th className="py-2 pr-3 font-medium">Estado</th>
                    <th className="py-2 font-medium">Acción</th>
                  </tr>
                </thead>
                <tbody>
                  {sesiones.sesiones.map((sesion) => (
                    <tr key={sesion.id} className="border-b border-white/5 last:border-0">
                      <td className="py-2.5 pr-3">
                        <span className="block text-slate-200">{sesion.nombre}</span>
                        <span className="font-mono text-xs text-slate-500">@{sesion.usuario}</span>
                      </td>
                      <td className="py-2.5 pr-3">
                        <Badge tone={ROL_TONE[sesion.rol]}>{etiquetaRol(sesion.rol)}</Badge>
                      </td>
                      <td className="py-2.5 pr-3 text-xs text-slate-400">
                        {formatDateTime(sesion.creada_en)}
                      </td>
                      <td className="py-2.5 pr-3 text-xs text-slate-400">
                        {formatDateTime(sesion.expira_en)}
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-xs text-slate-400">
                        {sesion.ip || '—'}
                      </td>
                      <td className="py-2.5 pr-3">
                        <Badge tone={sesion.vigente ? 'success' : sesion.cerrada_en ? 'muted' : 'warning'} dot>
                          {sesion.vigente ? 'Activa' : sesion.cerrada_en ? 'Cerrada' : 'Expirada'}
                        </Badge>
                      </td>
                      <td className="py-2.5">
                        {sesion.vigente ? (
                          <button
                            type="button"
                            disabled={sesionCerrando === sesion.id}
                            onClick={() =>
                              setConfirmacion({
                                tipo: 'cerrar_sesion',
                                sesionId: sesion.id,
                                etiqueta: `Cerrar la sesión de ${sesion.nombre} (@${sesion.usuario})`,
                              })
                            }
                            className="btn btn-danger min-h-8 px-2.5 text-[11px]"
                          >
                            {sesionCerrando === sesion.id ? 'Cerrando…' : 'Cerrar'}
                          </button>
                        ) : (
                          <span className="text-xs text-slate-600">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <p className="flex items-start gap-2 text-xs leading-5 text-slate-500">
            <ClockIcon className="mt-0.5 h-4 w-4 shrink-0" />
            Las sesiones duran 14 horas. Cerrar una sesión remota obliga al usuario a volver a
            iniciar sesión y libera el bloqueo de &quot;sesión ya abierta&quot;.
          </p>
        </div>
      </section>

      {confirmacion ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-confirmar-sesion"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-950 p-6 text-slate-100 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
              <div>
                <h2 id="modal-confirmar-sesion" className="text-base font-semibold text-white">
                  Confirmar acción
                </h2>
                <p className="mt-1 text-sm text-slate-300">{confirmacion.etiqueta}</p>
              </div>
              <button
                type="button"
                onClick={() => setConfirmacion(null)}
                className="btn btn-ghost px-2.5 py-1 text-xs"
              >
                Cerrar
              </button>
            </div>
            <div className="mt-4 flex justify-end gap-2 border-t border-slate-800 pt-4">
              <button type="button" onClick={() => setConfirmacion(null)} className="btn btn-ghost">
                Cancelar
              </button>
              <button type="button" onClick={() => void ejecutarConfirmacion()} className="btn btn-danger">
                Confirmar
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
