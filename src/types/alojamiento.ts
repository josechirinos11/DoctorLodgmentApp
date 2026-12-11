import type { ResumenReferencias, ValoracionAlojamiento } from './referencia';
import type { UsuarioPublico } from './usuario';

// Alojamientos tal como los devuelve la API (models/listing.model.js). Sin dirección exacta
// ni precio: la dirección se comparte por chat al aceptar la estancia.

export const TIPOS_ALOJAMIENTO = ['habitacion_privada', 'habitacion_compartida', 'sofa', 'alojamiento_entero'] as const;
export type TipoAlojamiento = (typeof TIPOS_ALOJAMIENTO)[number];

export const SERVICIOS = [
  'wifi', 'escritorio', 'cocina', 'lavadora', 'aparcamiento', 'aire_acondicionado',
  'calefaccion', 'bano_privado', 'transporte_cercano', 'admite_mascotas',
] as const;
export type Servicio = (typeof SERVICIOS)[number];

export const MAX_FOTOS_ALOJAMIENTO = 10;

// Normas rápidas del anuncio (F2.03, lista cerrada NORMAS de la API).
export const NORMAS = ['no_fumar', 'no_mascotas', 'no_fiestas', 'no_visitas', 'silencio_nocturno'] as const;
export type Norma = (typeof NORMAS)[number];

// Posición PÚBLICA y aproximada (F2.01, a menos de ~600 m de la casa): GeoJSON [lng, lat]. La
// exacta (`exactLocation`) solo la recibe el anfitrión.
export type PuntoGeo = { type: 'Point'; coordinates: [number, number] };

// Día de calendario 'AAAA-MM-DD' (así se envían las fechas de alojamientos y estancias).
export type FechaDia = string;

// `H` es el anfitrión: su id, o sus datos públicos cuando la API lo rellena (populate).
export type AlojamientoDe<H> = {
  _id: string;
  host: H;
  title: string;
  description: string;
  type: TipoAlojamiento;
  city: string;
  country: string;
  zone: string;
  nearby: string;
  maxGuests: number;
  amenities: Servicio[];
  photos: string[];
  // Sin posición no sale en el mapa (solo en la lista).
  location?: PuntoGeo | null;
  // Solo en la búsqueda por punto (lat/lng): distancia en km, con un decimal.
  distanceKm?: number;
  // F2.03 (los anuncios anteriores pueden no traerlos).
  houseRules?: string;
  quickRules?: Norma[];
  checkInTime?: string;
  checkOutTime?: string;
  languages?: string[];
  minNights?: number;
  maxNights?: number;
  // ISO a medianoche UTC; no están si el alojamiento no limita fechas.
  availableFrom?: string;
  availableTo?: string;
  isActive: boolean;
  // Medias de las valoraciones visibles de los huéspedes (F3.04; los anteriores pueden no traerla).
  rating?: ValoracionAlojamiento | null;
  createdAt: string;
  updatedAt: string;
};

// GET /listings/mine, POST/PUT /listings, fotos.
export type Alojamiento = AlojamientoDe<string>;

// Bloqueo del calendario del anfitrión (F2.04): [start, end), end = primer día libre.
export type BloqueoCalendario = { _id: string; start: FechaDia; end: FechaDia; note: string };

// Lo que recibe el anfitrión de SUS alojamientos (paraDueno de la API: GET /listings/mine,
// POST/PUT /listings y fotos): además, su posición real (null si no la ha marcado) y sus bloqueos.
// Y los datos de llegada (F3.03), que solo ve el huésped con la estancia confirmada.
export type AlojamientoPropio = Alojamiento & {
  exactLocation: { lat: number; lng: number } | null;
  blockedPeriods: BloqueoCalendario[];
  address?: string;
  arrivalInstructions?: string;
};
// GET /listings (búsqueda) y GET /listings/:id.
export type AlojamientoConAnfitrion = AlojamientoDe<UsuarioPublico>;

// Versión corta en el perfil público (GET /profiles/:id).
export type AlojamientoPerfil = Pick<Alojamiento, '_id' | 'title' | 'city' | 'country' | 'zone' | 'photos' | 'type' | 'maxGuests' | 'rating'>;
// Versión corta dentro de una estancia (GET /stays).
export type AlojamientoResumen = Pick<Alojamiento, '_id' | 'title' | 'city' | 'country' | 'zone' | 'photos' | 'type'>;

// GET /listings: 12 por página (F2.01 y F2.05). Las listas van como "a,b". No se pueden mezclar
// la búsqueda por punto (lat/lng/radius) y la del rectángulo del mapa (bbox).
export type FiltrosBusqueda = {
  city?: string;
  country?: string;
  // Las dos o ninguna; excluye los alojamientos ya ocupados en esas fechas (máx. 30 noches).
  from?: FechaDia;
  to?: FechaDia;
  guests?: number;
  // «Cerca de»: punto y radio en km (10 por defecto, máx. 300); con él sale `distanceKm`.
  lat?: number;
  lng?: number;
  radius?: number;
  // Zona del mapa: 'oeste,sur,este,norte'.
  bbox?: string;
  type?: string; // alguno de TIPOS_ALOJAMIENTO
  amenities?: string; // todos los SERVICIOS indicados
  quickRules?: string;
  languages?: string;
  // 'distancia' solo con lat/lng (y es lo que se usa por defecto con ellos).
  sort?: 'distancia' | 'recientes';
  // Valoración media mínima (1-5, F3.04): los que no tienen valoraciones no salen.
  minRating?: number;
  page?: number;
};

export type PaginaAlojamientos = {
  resultados: AlojamientoConAnfitrion[];
  total: number;
  pagina: number;
  paginas: number;
};

// GET /listings/:id. Si el que mira es el anfitrión, `listing` trae además `exactLocation` (su
// posición privada) y `blockedPeriods`; a los demás nunca les llegan.
export type DetalleAlojamiento = {
  listing: AlojamientoConAnfitrion & { exactLocation?: { lat: number; lng: number } | null };
  referenciasAnfitrion: ResumenReferencias;
};

// GET /listings/:id/calendar?from=&to= (F2.04; máx. 366 días). `unavailableDays`: días a los que
// no se puede llegar (ocupados, bloqueados o fuera de fechas), 'AAAA-MM-DD'. Los pasados no vienen.
export type CalendarioAlojamiento = {
  from: FechaDia;
  to: FechaDia;
  unavailable: { start: FechaDia; end: FechaDia }[];
  unavailableDays: FechaDia[];
};

// POST /listings (exige título verificado) y PUT /listings/:id. Las fechas se quitan con null o ''.
export type DatosAlojamiento = {
  title: string;
  description?: string;
  type: TipoAlojamiento;
  city: string;
  country: string;
  zone?: string;
  nearby?: string;
  maxGuests?: number;
  amenities?: Servicio[];
  isActive?: boolean;
  availableFrom?: FechaDia | null | '';
  availableTo?: FechaDia | null | '';
  // F2.03: null o '' vuelven al valor por defecto ('' o 1/30 noches).
  houseRules?: string | null;
  quickRules?: Norma[];
  checkInTime?: string | null; // 'HH:MM' o ''
  checkOutTime?: string | null;
  languages?: string[]; // ISO 639-1, máx. 10
  minNights?: number | null; // 1..30
  maxNights?: number | null;
  // F2.01 (F2.12): posición real; null la quita. Si no se envía, no cambia.
  exactLocation?: { lat: number; lng: number } | null;
  // F3.03: dirección (300) e instrucciones de llegada (2000), privadas; null o '' las vacían.
  address?: string | null;
  arrivalInstructions?: string | null;
};
