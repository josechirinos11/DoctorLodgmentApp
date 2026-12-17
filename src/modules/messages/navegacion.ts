import { router } from 'expo-router';
import type { UsuarioPublico } from '../../types';
import { rutaConversacion } from '../../utils/chat';

// Chat (F6.09): lista en la pestaña Mensajes (`/messages`) y el hilo con un usuario en
// `/mensajes/<id>` (app/mensajes/[id].tsx → screens/ConversationScreen.tsx; deep link
// doctorlodgment://mensajes/<id>). Desde el perfil público, el alojamiento o la estancia:
// `abrirConversacion(id, usuario)`; con `usuario` la cabecera se pinta al momento (si no, se pide
// GET /profiles/:id). F6.10 (push de chat): `rutaPushChat(data)` de utils/chat.ts da la ruta.

export { rutaConversacion };

// Datos ya vistos del interlocutor, para no esperar al perfil al abrir el hilo.
const vistos = new Map<string, UsuarioPublico>();

export const tomarUsuarioVisto = (id: string): UsuarioPublico | null => vistos.get(id) ?? null;

// `usuario` puede venir con solo parte de los datos públicos (p. ej. el anfitrión de una estancia):
// la cabecera usa nombre, apellidos y foto, y se completa con GET /profiles/:id.
export function abrirConversacion(id: string, usuario?: (Partial<UsuarioPublico> & { _id: string }) | null) {
  if (usuario && usuario._id === id) vistos.set(id, usuario as UsuarioPublico);
  router.push({ pathname: '/mensajes/[id]', params: { id } });
}

export const abrirMensajes = () => router.navigate('/messages');
