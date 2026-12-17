import type { FiltrosGrupos, Grupo, PaginaGrupos, PaginaMiembrosGrupo, PaginaPublicaciones, RespuestaMembresia } from '../types';
import { pedir } from './peticion';
import { api } from './sesion';

// Grupos por especialidad (F5.04; ROUTES_DESCRIPTION.txt sección 31): el formulario de publicar
// (F5.10) y la sección de grupos (F5.13).

const ruta = (id: string, resto = '') => `/groups/${encodeURIComponent(id)}${resto}`;
const conPagina = (page: number) => (page > 1 ? { page } : {});

export const gruposService = {
  // Grupos de los que soy miembro (activos, en el orden del catálogo), 20 por página.
  mios: (page = 1, signal?: AbortSignal) =>
    pedir(api.get<PaginaGrupos>('/groups', { params: page > 1 ? { mine: true, page } : { mine: true }, signal })),

  // Listado con filtros (q, specialty, mine=true), 20 por página. 400 FILTRO_INVALIDO / PAGINA_INVALIDA.
  buscar: (filtros: FiltrosGrupos = {}, signal?: AbortSignal) => pedir(api.get<PaginaGrupos>('/groups', { params: filtros, signal })),

  // 404 si no existe o está desactivado (salvo para el administrador).
  detalle: (id: string, signal?: AbortSignal) => pedir(api.get<Grupo>(ruta(id), { signal })),

  // Unirse: email y título verificados (403 EMAIL_NO_VERIFICADO / NO_VERIFICADO); 409 GRUPO_INACTIVO.
  // Salir: solo sesión. Ambos idempotentes → { member, membersCount }.
  unirse: (id: string) => pedir(api.post<RespuestaMembresia>(ruta(id, '/membership'))),
  salir: (id: string) => pedir(api.delete<RespuestaMembresia>(ruta(id, '/membership'))),

  // Miembros (los últimos en unirse primero) y publicaciones (las últimas primero), 20 por página.
  miembros: (id: string, page = 1, signal?: AbortSignal) =>
    pedir(api.get<PaginaMiembrosGrupo>(ruta(id, '/members'), { params: conPagina(page), signal })),
  publicaciones: (id: string, page = 1, signal?: AbortSignal) =>
    pedir(api.get<PaginaPublicaciones>(ruta(id, '/posts'), { params: conPagina(page), signal })),
};
