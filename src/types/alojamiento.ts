import type { ResumenReferencias } from './referencia';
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
  // ISO a medianoche UTC; no están si el alojamiento no limita fechas.
  availableFrom?: string;
  availableTo?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

// GET /listings/mine, POST/PUT /listings, fotos.
export type Alojamiento = AlojamientoDe<string>;
// GET /listings (búsqueda) y GET /listings/:id.
export type AlojamientoConAnfitrion = AlojamientoDe<UsuarioPublico>;

// Versión corta en el perfil público (GET /profiles/:id).
export type AlojamientoPerfil = Pick<Alojamiento, '_id' | 'title' | 'city' | 'country' | 'zone' | 'photos' | 'type' | 'maxGuests'>;
// Versión corta dentro de una estancia (GET /stays).
export type AlojamientoResumen = Pick<Alojamiento, '_id' | 'title' | 'city' | 'country' | 'zone' | 'photos' | 'type'>;

// GET /listings: 12 por página.
export type FiltrosBusqueda = {
  city?: string;
  country?: string;
  // Las dos o ninguna; excluye los alojamientos ya ocupados en esas fechas.
  from?: FechaDia;
  to?: FechaDia;
  guests?: number;
  page?: number;
};

export type PaginaAlojamientos = {
  resultados: AlojamientoConAnfitrion[];
  total: number;
  pagina: number;
  paginas: number;
};

export type DetalleAlojamiento = {
  listing: AlojamientoConAnfitrion;
  referenciasAnfitrion: ResumenReferencias;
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
};
