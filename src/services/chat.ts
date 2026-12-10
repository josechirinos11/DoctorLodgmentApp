import type { Conversacion, Mensaje } from '../types';
import { type ArchivoLocal, type OpcionesSubida, configSubida, formularioConArchivo, pedir } from './peticion';
import { api } from './sesion';

// Mensajes (/chat).

export const chatService = {
  // Último mensaje con cada usuario, la conversación más reciente primero.
  conversaciones: (signal?: AbortSignal) => pedir(api.get<Conversacion[]>('/chat', { signal })),

  // Mensajes con un usuario, del más antiguo al más reciente.
  mensajes: (userId: string, signal?: AbortSignal) => pedir(api.get<Mensaje[]>(`/chat/${userId}`, { signal })),

  // Necesita texto o imagen. Con imagen va en multipart (campo `file`).
  enviar: (receiver: string, content: string, archivo?: ArchivoLocal, opciones?: OpcionesSubida) =>
    pedir(archivo
      ? api.post<Mensaje>('/chat/send', formularioConArchivo(archivo, { receiver, content }), configSubida(opciones))
      : api.post<Mensaje>('/chat/send', { receiver, content })),
};
