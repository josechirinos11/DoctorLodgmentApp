import type { FiltrosMedicos, PaginaMedicos, PaginaSeguimiento, PerfilPublico, Seguimiento } from '../types';
import { pedir } from './peticion';
import { api } from './sesion';

// Perfiles públicos de otros usuarios (/profiles), directorio de médicos (F1.02) y seguir (F5.01;
// ROUTES_DESCRIPTION.txt secciones 12, 13 y 28).

const ruta = (id: string) => `/profiles/${encodeURIComponent(id)}`;
const conPagina = (page: number) => (page > 1 ? { page } : {});

export const perfilesService = {
  // Datos públicos, resumen de referencias, hasta 20 alojamientos activos y `seguimiento`.
  ver: (id: string, signal?: AbortSignal) => pedir(api.get<PerfilPublico>(ruta(id), { signal })),

  // Médicos verificados por nombre (q), especialidad (código) y país; 20 por página.
  buscar: (filtros: FiltrosMedicos, signal?: AbortSignal) =>
    pedir(api.get<PaginaMedicos>('/profiles', { params: filtros, signal })),

  // Seguir: email y título verificados (403 EMAIL_NO_VERIFICADO / NO_VERIFICADO), solo a verificados
  // (409 PERFIL_NO_VERIFICADO), 400 NO_PUEDES_SEGUIRTE, 429 DEMASIADOS_SEGUIMIENTOS. Idempotente.
  seguir: (id: string) => pedir(api.post<Seguimiento>(`${ruta(id)}/follow`)),
  // Dejar de seguir: siempre se puede. Idempotente.
  dejarDeSeguir: (id: string) => pedir(api.delete<Seguimiento>(`${ruta(id)}/follow`)),

  // Listas de un médico, 20 por página, los últimos primero. 400 PAGINA_INVALIDA; 404 si no se puede ver.
  seguidores: (id: string, page = 1, signal?: AbortSignal) =>
    pedir(api.get<PaginaSeguimiento>(`${ruta(id)}/followers`, { params: conPagina(page), signal })),
  seguidos: (id: string, page = 1, signal?: AbortSignal) =>
    pedir(api.get<PaginaSeguimiento>(`${ruta(id)}/following`, { params: conPagina(page), signal })),
};
