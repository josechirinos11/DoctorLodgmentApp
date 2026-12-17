import type { Evento } from './evento';
import type { GrupoResumen } from './grupo';
import type { UsuarioPublico } from './usuario';

// Publicaciones (F5.02-F5.05, models/post.model.js; ROUTES_DESCRIPTION.txt secciones 29, 30 y 32).

// Datos públicos del autor (nunca email ni teléfono).
export type AutorPublicacion = Pick<
  UsuarioPublico,
  '_id' | 'name' | 'lastName' | 'profileImage' | 'specialties' | 'city' | 'country' | 'workplace' | 'isActive'
>;

// La API procesa cada foto a 1600 px como mucho; nunca envía el publicId.
export type ImagenPublicacion = { url: string; width?: number; height?: number };

// Evento asociado: null si no tiene o si el que mira ya no lo puede ver.
export type EventoPublicacion = Pick<
  Evento,
  '_id' | 'title' | 'type' | 'modality' | 'startDate' | 'endDate' | 'city' | 'country' | 'status' | 'coverImage'
>;

export type Publicacion = {
  _id: string;
  author: AutorPublicacion;
  text: string; // hasta 3000 caracteres ('' si solo lleva fotos)
  images: ImagenPublicacion[]; // hasta 4
  event: EventoPublicacion | null;
  // Grupo en el que se publicó (F5.04); null si no va a un grupo o el grupo ya no está activo.
  group: GrupoResumen | null;
  // Fecha de la última edición del texto (null si no se ha editado).
  editedAt: string | null;
  createdAt: string;
  updatedAt: string;
  // F5.03: calculados para el que mira.
  likesCount: number;
  likedByMe: boolean;
  commentsCount: number;
};

// Cuerpo de POST /posts (sin vacíos); las fotos van aparte en el campo `images`.
export type DatosPublicacion = { text?: string; event?: string; group?: string };

// GET /feed?cursor=&limit= (F5.05): sin total; `nextCursor` null en la última página.
// `descubrimiento`: no sigue a nadie y se le añaden colegas de sus especialidades.
export type PaginaFeed = { resultados: Publicacion[]; nextCursor: string | null; descubrimiento: boolean };

// GET /profiles/:id/posts y GET /groups/:id/posts.
export type PaginaPublicaciones = { resultados: Publicacion[]; total: number; pagina: number; paginas: number };
