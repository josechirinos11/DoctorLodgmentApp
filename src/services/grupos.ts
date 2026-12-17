import type { PaginaGrupos } from '../types';
import { pedir } from './peticion';
import { api } from './sesion';

// Grupos por especialidad (F5.04; ROUTES_DESCRIPTION.txt sección 31). De momento solo lo que usa
// el formulario de publicar (F5.10); la pestaña de grupos (F5.13) añadirá el resto.

export const gruposService = {
  // Grupos de los que soy miembro (activos, en el orden del catálogo), 20 por página.
  mios: (page = 1, signal?: AbortSignal) =>
    pedir(api.get<PaginaGrupos>('/groups', { params: page > 1 ? { mine: true, page } : { mine: true }, signal })),
};
