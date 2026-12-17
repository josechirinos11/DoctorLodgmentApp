import type {
  Comentario, DatosPublicacion, PaginaComentarios, PaginaFeed, PaginaPublicaciones, Publicacion, RespuestaMeGusta,
} from '../types';
import { type ArchivoLocal, configSubida, formularioConArchivos, type OpcionesSubida, pedir } from './peticion';
import { api } from './sesion';

// Publicaciones y feed (F5.10 sobre F5.02 y F5.05) y «me gusta»/comentarios (F5.11 sobre F5.03);
// ROUTES_DESCRIPTION.txt secciones 29, 30 y 32.

export const publicacionesService = {
  // Feed por cursor: sin cursor, la primera página (también para «tirar para refrescar»). La
  // siguiente, con `nextCursor` tal cual (null = no hay más). 400 CURSOR_INVALIDO / LIMITE_INVALIDO.
  feed: (cursor: string | null = null, signal?: AbortSignal) =>
    pedir(api.get<PaginaFeed>('/feed', { params: cursor ? { cursor } : {}, signal })),

  // Publicar: email y título verificados (403 EMAIL_NO_VERIFICADO / NO_VERIFICADO). Texto (≤3000) o
  // al menos una foto, hasta 4 fotos YA reducidas en UNA petición (nginx: 10 MB en total, 413 sin
  // JSON); sin fotos, JSON. Errores 400 PUBLICACION_INVALIDA, DEMASIADAS_IMAGENES,
  // EVENTO_NO_DISPONIBLE, GRUPO_NO_DISPONIBLE; 403 NO_ERES_MIEMBRO; 429 DEMASIADAS_PUBLICACIONES.
  publicar: (datos: DatosPublicacion, fotos: readonly ArchivoLocal[] = [], opciones?: OpcionesSubida) => {
    if (fotos.length === 0) return pedir(api.post<Publicacion>('/posts', datos, { signal: opciones?.signal }));
    const campos = Object.fromEntries(Object.entries(datos).filter(([, v]) => typeof v === 'string' && v)) as Record<string, string>;
    return pedir(api.post<Publicacion>('/posts', formularioConArchivos('images', fotos, campos), configSubida(opciones)));
  },

  // Solo el autor y solo el texto (403 NO_ES_TU_PUBLICACION; 400 PUBLICACION_INVALIDA). Pone editedAt.
  editar: (id: string, text: string) => pedir(api.put<Publicacion>(`/posts/${encodeURIComponent(id)}`, { text })),

  // El autor o un administrador (403 NO_ES_TU_PUBLICACION). 204; 404 si ya no existe.
  borrar: (id: string) => pedir(api.delete<void>(`/posts/${encodeURIComponent(id)}`)),

  detalle: (id: string, signal?: AbortSignal) => pedir(api.get<Publicacion>(`/posts/${encodeURIComponent(id)}`, { signal })),

  // Las de un médico (perfil público), 20 por página, las últimas primero.
  deMedico: (userId: string, page = 1, signal?: AbortSignal) =>
    pedir(api.get<PaginaPublicaciones>(`/profiles/${encodeURIComponent(userId)}/posts`, { params: page > 1 ? { page } : {}, signal })),

  // «Me gusta» (F5.03). Dar: email y título verificados (403 EMAIL_NO_VERIFICADO / NO_VERIFICADO);
  // quitar: solo sesión. Ambos idempotentes; 404 si la publicación ya no está.
  darMeGusta: (id: string) => pedir(api.post<RespuestaMeGusta>(`/posts/${encodeURIComponent(id)}/like`)),
  quitarMeGusta: (id: string) => pedir(api.delete<RespuestaMeGusta>(`/posts/${encodeURIComponent(id)}/like`)),

  // Comentarios: 20 por página, los últimos primero (400 PAGINA_INVALIDA).
  comentarios: (id: string, page = 1, signal?: AbortSignal) =>
    pedir(api.get<PaginaComentarios>(`/posts/${encodeURIComponent(id)}/comments`, { params: page > 1 ? { page } : {}, signal })),

  // Email y título verificados; texto 1-1000 (400 COMENTARIO_INVALIDO); 429 DEMASIADOS_COMENTARIOS.
  comentar: (id: string, text: string) =>
    pedir(api.post<Comentario>(`/posts/${encodeURIComponent(id)}/comments`, { text })),

  // Autor del comentario, de la publicación o administrador (403 NO_ES_TU_COMENTARIO). 204; 404 si ya no está.
  borrarComentario: (id: string, comentarioId: string) =>
    pedir(api.delete<void>(`/posts/${encodeURIComponent(id)}/comments/${encodeURIComponent(comentarioId)}`)),
};
