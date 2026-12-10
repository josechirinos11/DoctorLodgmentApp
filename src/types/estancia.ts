import type { AlojamientoResumen, FechaDia } from './alojamiento';
import type { UsuarioPublico } from './usuario';

// Estancias (models/stay.model.js): solicitud de un médico (huésped) en el alojamiento de
// otro (anfitrión).

export const MOTIVOS_ESTANCIA = ['congreso', 'rotacion', 'guardia', 'curso', 'otro'] as const;
export type MotivoEstancia = (typeof MOTIVOS_ESTANCIA)[number];

export const ESTADOS_ESTANCIA = ['pendiente', 'aceptada', 'rechazada', 'cancelada'] as const;
export type EstadoEstancia = (typeof ESTADOS_ESTANCIA)[number];

export const MAX_NOCHES_ESTANCIA = 30;

// aceptar/rechazar: el anfitrión, si está pendiente. cancelar: el huésped (pendiente o
// aceptada) o el anfitrión (aceptada), antes de la llegada.
export type AccionEstancia = 'aceptar' | 'rechazar' | 'cancelar';

// GET /stays?role=guest (mis viajes, por defecto) o role=host (las que recibo).
export type RolEstancia = 'guest' | 'host';

// `L` es el alojamiento y `U` cada usuario: sus ids, o sus datos cuando la API los rellena.
export type EstanciaDe<L, U> = {
  _id: string;
  listing: L;
  host: U;
  guest: U;
  // ISO a medianoche UTC (el día es `checkIn.slice(0, 10)`).
  checkIn: string;
  checkOut: string;
  guests: number;
  reason: MotivoEstancia;
  message: string;
  status: EstadoEstancia;
  respondedAt?: string;
  cancelledBy?: string;
  createdAt: string;
  updatedAt: string;
};

// POST /stays.
export type Estancia = EstanciaDe<string, string>;
// GET /stays y PATCH /stays/:id. El alojamiento es null si el anfitrión lo borró después.
export type EstanciaConDatos = EstanciaDe<AlojamientoResumen | null, UsuarioPublico>;

// POST /stays (exige título verificado). Como mucho MAX_NOCHES_ESTANCIA noches.
export type SolicitudEstancia = {
  listing: string;
  checkIn: FechaDia;
  checkOut: FechaDia;
  guests?: number;
  reason?: MotivoEstancia;
  message?: string;
};
