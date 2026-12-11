import type { AlojamientoResumen, FechaDia } from './alojamiento';
import type { EventoDeEstancia } from './evento';
import type { Referencia } from './referencia';
import type { UsuarioPublico } from './usuario';

// Estancias (models/stay.model.js): solicitud de un médico (huésped) en el alojamiento de
// otro (anfitrión).

export const MOTIVOS_ESTANCIA = ['congreso', 'rotacion', 'guardia', 'curso', 'otro'] as const;
export type MotivoEstancia = (typeof MOTIVOS_ESTANCIA)[number];

// Ciclo de vida (F3.01/F3.02, stay.model.js de la API):
//   pendiente → aceptada | rechazada | cancelada | caducada (sin respuesta)
//   aceptada → confirmada | en_curso | no_presentado | cancelada | finalizada (sola)
//   confirmada → en_curso | no_presentado | cancelada | finalizada (sola)
//   en_curso → finalizada
export const ESTADOS_ESTANCIA = [
  'pendiente', 'aceptada', 'confirmada', 'en_curso', 'finalizada', 'no_presentado', 'rechazada', 'cancelada', 'caducada',
] as const;
export type EstadoEstancia = (typeof ESTADOS_ESTANCIA)[number];
// Los que ocupan las fechas del alojamiento (ESTADOS_OCUPAN) y los que ya no cambian.
export const ESTADOS_OCUPAN: readonly EstadoEstancia[] = ['aceptada', 'confirmada', 'en_curso'];
export const ESTADOS_FINALES: readonly EstadoEstancia[] = ['finalizada', 'no_presentado', 'rechazada', 'cancelada', 'caducada'];

export const MAX_NOCHES_ESTANCIA = 30;

// Acciones de PATCH /stays/:id { action }. Quién puede cada una y cuándo lo decide la API: cada
// estancia trae en `acciones` las que este usuario puede hacer hoy (no se copia la tabla).
export const ACCIONES_ESTANCIA_API = [
  'aceptar', 'rechazar', 'confirmar', 'registrar_llegada', 'registrar_salida', 'marcar_no_presentado', 'cancelar',
] as const;
export type AccionEstancia = (typeof ACCIONES_ESTANCIA_API)[number];

// GET /stays?role=guest (mis viajes, por defecto) o role=host (las que recibo).
export type RolEstancia = 'guest' | 'host';

// Datos privados de llegada (F3.03): el anfitrión siempre; el huésped solo con la estancia
// confirmada o en curso. null si no se pueden ver.
export type LlegadaEstancia = {
  address: string;
  arrivalInstructions: string;
  exactLocation: { lat: number; lng: number } | null;
};

// Valoraciones de una estancia finalizada (F3.04; null si no lo está), F3.10. `deadline` = primer
// instante fuera de plazo; `mine` = la mía (aunque siga a ciegas para el otro); `other` = la del
// otro solo cuando ya es visible; `otherSubmitted` = el otro ya ha valorado (sin contenido).
export type ValoracionDeEstancia = {
  deadline: string;
  canReview: boolean;
  mine: Referencia | null;
  otherSubmitted: boolean;
  other: Referencia | null;
};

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
  // Momento de cada paso (ISO). respondedAt = aceptada o rechazada.
  respondedAt?: string;
  confirmedAt?: string;
  checkedInAt?: string;
  checkedOutAt?: string;
  noShowAt?: string;
  cancelledAt?: string;
  cancelledBy?: string;
  expiredAt?: string; // caducada (tarea automática)
  autoFinishedAt?: string; // finalizada sola, sin salida registrada
  createdAt: string;
  updatedAt: string;
  // Lo que este usuario puede hacer hoy (F3.01), datos de llegada (F3.03) y valoraciones (F3.04).
  acciones: AccionEstancia[];
  arrival: LlegadaEstancia | null;
  review: ValoracionDeEstancia | null;
  // Evento al que va el huésped (F4.04), o null. Si después se cancela, sigue aquí (status cancelado).
  event?: EventoDeEstancia | null;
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
  // Id del evento al que va (F4.04/F4.10): debe estar publicado, no ser solo online y tener algún
  // día en común con la estancia.
  event?: string;
};
