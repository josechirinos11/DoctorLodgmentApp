import type { CambioPreferencias, Notificacion, PaginaNotificaciones, RespuestaPreferencias } from '../types';
import { pedir } from './peticion';
import { api } from './sesion';

// Notificaciones (/notifications; ROUTES_DESCRIPTION secciones 34, 35 y 36 de la API, F6.04-F6.06):
// dispositivos para el push (F6.10) y centro de notificaciones y preferencias (F6.11).

export type PlataformaPush = 'ios' | 'android';

export const notificacionesService = {
  // Registra (o renueva) este dispositivo para recibir push: 200 { dispositivo }.
  // 400 TOKEN_PUSH_INVALIDO / PLATAFORMA_INVALIDA.
  registrarDispositivo: (token: string, platform: PlataformaPush) =>
    pedir(api.post<{ dispositivo: unknown }>('/notifications/devices', { token, platform })),

  // Da de baja el token (204). El logout ya borra el de la sesión (ver sesion.anularEnServidor).
  borrarDispositivo: (token: string) =>
    pedir(api.delete<void>('/notifications/devices', { data: { token } })),

  // 20 por página, las últimas primero; `soloNoLeidas` = unread=1.
  listar: (pagina = 1, { soloNoLeidas = false }: { soloNoLeidas?: boolean } = {}, signal?: AbortSignal) =>
    pedir(api.get<PaginaNotificaciones>('/notifications', {
      params: { page: pagina, ...(soloNoLeidas ? { unread: 1 } : {}) },
      signal,
    })),

  // Total sin leer (globo de la campana).
  noLeidas: (signal?: AbortSignal) => pedir(api.get<{ total: number }>('/notifications/unread', { signal })),

  // Marca una notificación como leída (al tocarla o al tocar su push). 404 NOTIFICACION_NO_ENCONTRADA.
  marcarLeida: (id: string) =>
    pedir(api.post<{ notificacion: Notificacion; noLeidas: number }>(`/notifications/${encodeURIComponent(id)}/read`)),

  marcarTodas: () => pedir(api.post<{ leidas: number; readAt: string; noLeidas: number }>('/notifications/read-all')),

  // Preferencias por tipo y canal (push/correo) con el catálogo de avisos.
  preferencias: (signal?: AbortSignal) => pedir(api.get<RespuestaPreferencias>('/notifications/preferences', { signal })),

  // Cambio parcial: { push: { me_gusta: false } }. Responde como GET. 400 PREFERENCIAS_INVALIDAS.
  cambiarPreferencias: (cambio: CambioPreferencias) =>
    pedir(api.patch<RespuestaPreferencias>('/notifications/preferences', cambio)),
};
