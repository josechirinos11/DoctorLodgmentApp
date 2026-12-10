import type { PerfilPublico } from '../types';
import { pedir } from './peticion';
import { api } from './sesion';

// Perfiles públicos de otros usuarios (/profiles).

export const perfilesService = {
  // Datos públicos, resumen de referencias y hasta 20 alojamientos activos.
  ver: (id: string, signal?: AbortSignal) => pedir(api.get<PerfilPublico>(`/profiles/${id}`, { signal })),
};
