import type { UsuarioPublico } from './usuario';

// Mensajes (models/message.model.js) y conversaciones (GET /chat).

export type Mensaje = {
  _id: string;
  sender: string;
  receiver: string;
  // '' si el mensaje es solo una imagen.
  content: string;
  // URL de la imagen; null (o ausente en mensajes antiguos) si no lleva.
  image?: string | null;
  createdAt: string;
};

// Una por interlocutor, con su último mensaje; la más reciente primero.
export type Conversacion = {
  usuario: UsuarioPublico;
  ultimoMensaje: {
    content: string;
    // Si el último mensaje llevaba imagen (no su URL).
    image: boolean;
    createdAt: string;
    // Lo envió el usuario con sesión.
    mio: boolean;
  };
};
