import type { AlojamientoConAnfitrion, FechaDia, PuntoGeo } from './alojamiento';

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
  // F4.02: quién lo dio de alta (id; los importados no tienen) y motivo si se rechazó la propuesta.
  createdBy?: string | null;
  rejectionReason?: string;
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

// ── Detalle del evento (F4.10) ────────────────────────────────────────────────────────────────

// POST|DELETE /events/:id/attendance.
export type RespuestaAsistencia = { attending: boolean; attendeesCount: number };

// GET /events/:id/attendees (solo médicos verificados y administradores): nunca email ni teléfono.
export type Asistente = {
  _id: string;
  name?: string;
  lastName?: string;
  profileImage?: string;
  specialties?: string[];
  city?: string;
  country?: string;
  workplace?: string;
  languages?: string[];
  attendingSince?: string;
};

export type PaginaAsistentes = { resultados: Asistente[]; total: number; pagina: number; paginas: number };

// GET /events/:id/listings (F4.04): alojamientos cerca de la sede y libres en las fechas del
// evento. from/to ('AAAA-MM-DD') son null si el evento dura más de 30 noches (no se filtra por fechas).
export type FiltrosAlojamientosEvento = {
  radius?: string;
  guests?: string;
  sort?: 'recientes';
  page?: string;
};

export type AlojamientosEvento = {
  event: Evento;
  from: string | null;
  to: string | null;
  radiusKm: number;
  resultados: AlojamientoConAnfitrion[];
  total: number;
  pagina: number;
  paginas: number;
};

// Evento de una estancia (POST/GET/PATCH /stays, F4.04): resumen o null.
export type EventoDeEstancia = Pick<
  Evento,
  '_id' | 'title' | 'type' | 'modality' | 'status' | 'startDate' | 'endDate' | 'venue' | 'city' | 'country' | 'location' | 'coverImage'
> & { attendeesCount?: number; attending?: boolean };

// ── Proponer eventos (F4.11 sobre F4.02, ROUTES_DESCRIPTION.txt sección 24) ──────────────────

// Cuerpo de POST /events y PUT /events/:id. Fechas 'AAAA-MM-DD' (endDate = último día incluido).
// location: punto de la sede (manda sobre la geocodificación de la API); null la quita; sin él,
// la API la busca con sede, ciudad y país.
export type DatosEvento = {
  title: string;
  description: string;
  type: TipoEvento;
  modality: ModalidadEvento;
  startDate: string;
  endDate: string;
  website: string;
  organizer: string;
  specialties: string[];
  languages: string[];
  venue: string;
  address: string;
  city: string;
  country: string;
  location?: { lat: number; lng: number } | null;
};

// Filtro de «Mis propuestas» (GET /events/mine?status=; los retirados no salen).
export type EstadoPropuesta = Exclude<EstadoEvento, 'retirado'>;

// GET /events/mine: 20 por página, las más recientes primero, y el máximo de propuestas en 24 h.
export type PaginaPropuestas = PaginaEventos & { maxPropuestasDia?: number };
