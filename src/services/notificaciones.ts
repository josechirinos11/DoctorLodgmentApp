import { pedir } from './peticion';
import { api } from './sesion';

// Notificaciones (/notifications; ROUTES_DESCRIPTION secciones 34 y 35 de la API, F6.04/F6.05).
// De momento solo lo que necesita el push (F6.10); el centro de notificaciones es F6.11.

export type PlataformaPush = 'ios' | 'android';

export const notificacionesService = {
  // Registra (o renueva) este dispositivo para recibir push: 200 { dispositivo }.
  // 400 TOKEN_PUSH_INVALIDO / PLATAFORMA_INVALIDA.
  registrarDispositivo: (token: string, platform: PlataformaPush) =>
    pedir(api.post<{ dispositivo: unknown }>('/notifications/devices', { token, platform })),

  // Da de baja el token (204). El logout ya borra el de la sesión (ver sesion.anularEnServidor).
  borrarDispositivo: (token: string) =>
    pedir(api.delete<void>('/notifications/devices', { data: { token } })),

  // Marca una notificación como leída (al tocar su push).
  marcarLeida: (id: string) => pedir(api.post<unknown>(`/notifications/${encodeURIComponent(id)}/read`)),
};
