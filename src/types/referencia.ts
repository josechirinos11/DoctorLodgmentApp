import type { UsuarioPublico } from './usuario';

// Referencias (valoraciones) tras una estancia (models/reference.model.js): una por persona y
// estancia. F3.04: puntuación 1-5, subpuntuaciones del alojamiento (solo cuando valora el
// huésped), doble ciego (`deadline`/`publishedAt`) y una respuesta del valorado. Las anteriores a
// F3.04 no tienen `rating` ni `deadline` (se muestran solo con su experiencia).

export const EXPERIENCIAS = ['positiva', 'neutral', 'negativa'] as const;
export type Experiencia = (typeof EXPERIENCIAS)[number];

export const SUBPUNTUACIONES_REFERENCIA = ['cleanliness', 'communication', 'accuracy'] as const;
export type Subpuntuacion = (typeof SUBPUNTUACIONES_REFERENCIA)[number];
export type Subpuntuaciones = Partial<Record<Subpuntuacion, number>>;

// Respuesta pública del valorado (una sola vez).
export type RespuestaReferencia = { text: string; createdAt: string };

// `U` es el autor y `L` el alojamiento: sus ids, o sus datos cuando la API los rellena.
export type ReferenciaDe<U, L = string> = {
  _id: string;
  stay: string;
  listing?: L | null;
  author: U;
  recipient: string;
  // Papel del autor en la estancia.
  authorRole: 'huesped' | 'anfitrion';
  experience: Experiencia;
  text: string;
  rating?: number;
  subratings?: Subpuntuaciones;
  // Fin del plazo para valorar: desde ahí es visible aunque el otro no haya escrito.
  deadline?: string;
  // Cuándo se hizo visible (al valorar los dos o al vencer el plazo).
  publishedAt?: string | null;
  reply?: RespuestaReferencia;
  createdAt: string;
  updatedAt: string;
};

// POST /references y `review.mine`/`review.other` de /stays.
export type Referencia = ReferenciaDe<string>;
// Alojamiento valorado (GET /references/user/:id; solo en las que escribió un huésped).
export type AlojamientoValorado = { _id: string; title: string; city?: string; country?: string };
// GET /references/user/:id y /references/listing/:id (con los datos públicos del autor).
export type ReferenciaConAutor = ReferenciaDe<UsuarioPublico, AlojamientoValorado | string>;

// Media y número de valoraciones con puntuación (media null = ninguna).
export type MediaPuntuaciones = { media: number | null; puntuadas: number };

// Resumen de las visibles recibidas por un usuario (por experiencia y medias).
export type ResumenReferencias = {
  total: number;
  positiva: number;
  neutral: number;
  negativa: number;
  // F3.04 (las respuestas anteriores no los traen).
  media?: number | null;
  puntuadas?: number;
  comoAnfitrion?: MediaPuntuaciones;
  comoHuesped?: MediaPuntuaciones;
};

// GET /references/user/:id: las 100 más recientes y el resumen.
export type ReferenciasRecibidas = {
  resumen: ResumenReferencias;
  referencias: ReferenciaConAutor[];
};

// Listing.rating (1 decimal; null sin valoraciones): solo las de huéspedes con puntuación.
export type ValoracionAlojamiento = {
  average: number | null;
  count: number;
  cleanliness?: number | null;
  communication?: number | null;
  accuracy?: number | null;
};

// GET /references/listing/:id: valoraciones visibles que dejaron los huéspedes de ese alojamiento.
export type ValoracionesAlojamiento = {
  resumen: ValoracionAlojamiento | null;
  referencias: ReferenciaConAutor[];
};

// POST /references: solo de estancias finalizadas, dentro del plazo. `rating` 1-5 obligatorio;
// `subratings` solo si valora el huésped; texto de 10 a 1000 caracteres. La experiencia la deduce
// la API de la puntuación.
export type NuevaReferencia = {
  stay: string;
  rating: number;
  subratings?: Subpuntuaciones;
  text: string;
};
