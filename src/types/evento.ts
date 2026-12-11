import type { FechaDia, PuntoGeo } from './alojamiento';

// Congresos y eventos médicos tal como los devuelve la API (F4.01, models/event.model.js;
// ROUTES_DESCRIPTION.txt secciones 23 y 25).
//
// Fechas: `startDate` y `endDate` son DÍAS a medianoche UTC (ISO) y `endDate` es el ÚLTIMO día
// incluido (no como el checkOut de una estancia): se muestran siempre en UTC.
// Posición: `location` es la de la SEDE, real y pública (no es la casa de nadie). Los eventos
// online no tienen.

export const TIPOS_EVENTO = ['congreso', 'jornada', 'curso', 'taller', 'simposio', 'webinar', 'otro'] as const;
export type TipoEvento = (typeof TIPOS_EVENTO)[number];

export const MODALIDADES_EVENTO = ['presencial', 'online', 'hibrida'] as const;
export type ModalidadEvento = (typeof MODALIDADES_EVENTO)[number];

// GET /events solo devuelve publicados; «A los que voy» también los cancelados.
export type EstadoEvento = 'pendiente' | 'publicado' | 'rechazado' | 'cancelado' | 'retirado';
export type OrigenEvento = 'manual' | 'admin' | 'importado';

export type Evento = {
  _id: string;
  title: string;
  description: string;
  type: TipoEvento;
  // CÓDIGOS del catálogo de GET /specialties (vacío = evento general).
  specialties: string[];
  languages: string[]; // ISO 639-1
  startDate: string;
  endDate: string;
  modality: ModalidadEvento;
  venue: string;
  address: string;
  city: string;
  country: string;
  location?: PuntoGeo | null;
  website: string; // '' o https
  organizer: string;
  coverImage: string; // '' = sin portada
  source: OrigenEvento;
  status: EstadoEvento;
  cancellationReason?: string;
  createdAt?: string;
  updatedAt?: string;
  // F4.03: asistentes que el usuario puede ver y si él va.
  attendeesCount?: number;
  attending?: boolean;
  // Solo en la búsqueda por punto (lat/lng): distancia a la sede en km.
  distanceKm?: number;
};

// Parámetros de GET /events (sin vacíos; listas como "a,b").
export type FiltrosEventos = {
  q?: string; // 2-100 caracteres
  specialty?: string; // códigos, hasta 10
  country?: string;
  city?: string;
  type?: string;
  modality?: string;
  languages?: string;
  // Eventos con algún día entre from y to (ambos incluidos); se puede indicar solo uno.
  from?: FechaDia;
  to?: FechaDia;
  // Zona del mapa 'oeste,sur,este,norte' (no se mezcla con ciudad ni país).
  bbox?: string;
  lat?: number;
  lng?: number;
  radius?: number;
  sort?: 'fecha' | 'distancia';
  page?: number;
};

export type PaginaEventos = {
  resultados: Evento[];
  total: number;
  pagina: number;
  paginas: number;
};

// GET /events/attending?period=: próximos (en curso incluidos) o pasados.
export type PeriodoAsistencia = 'proximos' | 'pasados';
