import type { Conversacion, MarcaLeida, Mensaje, NoLeidosChat } from '../types';
import { type ArchivoLocal, type OpcionesSubida, configSubida, formularioConArchivo, pedir } from './peticion';
import { api } from './sesion';

// Mensajes (/chat; ROUTES_DESCRIPTION secciones 8 y 9). El tiempo real (Socket.IO, F6.02) va
// aparte, en services/tiempoReal.ts: enviar y marcar como leído siempre van por REST.

const ruta = (userId: string) => `/chat/${encodeURIComponent(userId)}`;

export const chatService = {
  // Último mensaje con cada usuario (y sus no leídos), la conversación más reciente primero.
  conversaciones: (signal?: AbortSignal) => pedir(api.get<Conversacion[]>('/chat', { signal })),

  // Total sin leer (globo de la pestaña).
  noLeidos: (signal?: AbortSignal) => pedir(api.get<NoLeidosChat>('/chat/unread', { signal })),

  // Los `limit` (30 por defecto) más recientes anteriores a `before` (_id del primero que ya se
  // tiene), del más antiguo al más reciente. Si llegan menos de `limit`, no hay más. Leer NO marca.
  mensajes: (userId: string, { before, limit }: { before?: string; limit?: number } = {}, signal?: AbortSignal) =>
    pedir(api.get<Mensaje[]>(ruta(userId), {
      params: { ...(before ? { before } : {}), ...(limit ? { limit } : {}) },
      signal,
    })),

  // Marca como leídos los mensajes que me ha enviado `userId` (repetible: la segunda vez, 0).
  marcarLeida: (userId: string) => pedir(api.post<MarcaLeida>(`${ruta(userId)}/read`)),

  // Necesita texto o imagen (máx. 2000 caracteres). Con imagen va en multipart (campo `file`, perfil «chat»).
  enviar: (receiver: string, content: string, archivo?: ArchivoLocal | null, opciones?: OpcionesSubida) =>
    pedir(archivo
      ? api.post<Mensaje>('/chat/send', formularioConArchivo(archivo, { receiver, content }), configSubida(opciones))
      : api.post<Mensaje>('/chat/send', { receiver, content })),
};
