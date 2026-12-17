import type { UsuarioPublico } from './usuario';

// Mensajes (models/message.model.js) y conversaciones (GET /chat). ROUTES_DESCRIPTION secciones 8,
// 9 (F6.01) y 33 (tiempo real, F6.02).

export type Mensaje = {
  _id: string;
  sender: string;
  receiver: string;
  // '' si el mensaje es solo una imagen.
  content: string;
  // URL de la imagen; null (o ausente en mensajes antiguos) si no lleva.
  image?: string | null;
  // null = el receptor aún no lo ha leído; fecha = cuándo lo leyó (los antiguos traen createdAt).
  readAt?: string | null;
  createdAt: string;
};

// Resumen del último mensaje de una conversación.
export type UltimoMensaje = {
  _id?: string;
  content: string;
  // Si el último mensaje llevaba imagen (no su URL).
  image: boolean;
  createdAt: string;
  // Lo envió el usuario con sesión.
  mio: boolean;
  // El receptor ya lo leyó (para pintar «leído» en los míos).
  leido?: boolean;
};

// Una por interlocutor, con su último mensaje; la más reciente primero.
export type Conversacion = {
  usuario: UsuarioPublico;
  ultimoMensaje: UltimoMensaje;
  // Mensajes suyos que aún no he leído.
  noLeidos?: number;
};

// GET /chat/unread: mensajes sin leer y en cuántas conversaciones.
export type NoLeidosChat = { total: number; conversaciones: number };

// POST /chat/:userId/read.
export type MarcaLeida = { leidos: number; readAt: string | null };

// Evento chat:leido del socket: `lector` leyó lo que le envió `otro` hasta `readAt`.
export type EventoLeido = { lector: string; otro: string; readAt?: string | null; leidos?: number };
