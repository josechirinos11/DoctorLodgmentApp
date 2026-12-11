import type {
  NuevaReferencia, Referencia, ReferenciaConAutor, ReferenciasRecibidas, ValoracionesAlojamiento,
} from '../types';
import { pedir } from './peticion';
import { api } from './sesion';

// Referencias / valoraciones (/references, F3.04).

export const referenciasService = {
  // Solo de estancias finalizadas y dentro del plazo, una por persona y estancia (si no, 409).
  crear: (datos: NuevaReferencia) => pedir(api.post<Referencia>('/references', datos)),

  // Respuesta pública del valorado: una vez y con la valoración ya publicada.
  responder: (id: string, text: string) => pedir(api.post<ReferenciaConAutor>(`/references/${id}/reply`, { text })),

  // Las 100 visibles más recientes y el resumen (recuentos y medias).
  recibidas: (userId: string, signal?: AbortSignal) =>
    pedir(api.get<ReferenciasRecibidas>(`/references/user/${userId}`, { signal })),

  // Las que dejaron los huéspedes de un alojamiento y sus medias (Listing.rating).
  deAlojamiento: (listingId: string, signal?: AbortSignal) =>
    pedir(api.get<ValoracionesAlojamiento>(`/references/listing/${listingId}`, { signal })),
};
