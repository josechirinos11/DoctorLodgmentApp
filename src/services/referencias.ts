import type { NuevaReferencia, Referencia, ReferenciasRecibidas } from '../types';
import { pedir } from './peticion';
import { api } from './sesion';

// Referencias (/references).

export const referenciasService = {
  // Solo de estancias aceptadas y terminadas, una por persona y estancia (si no, 409).
  crear: (datos: NuevaReferencia) => pedir(api.post<Referencia>('/references', datos)),

  // Las 100 más recientes y el resumen por experiencia.
  recibidas: (userId: string, signal?: AbortSignal) =>
    pedir(api.get<ReferenciasRecibidas>(`/references/user/${userId}`, { signal })),
};
