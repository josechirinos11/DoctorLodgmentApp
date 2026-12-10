import type { Especialidad } from '../types';
import { pedir } from './peticion';
import { api } from './sesion';

// Catálogo de especialidades (GET /specialties, F1.01). Público y casi fijo: se pide una vez
// por arranque de la app y se reutiliza (registro, perfil y, más adelante, filtros de búsqueda y
// eventos). Si falla, se vuelve a pedir la próxima vez.

let catalogo: Promise<Especialidad[]> | null = null;

export const especialidadesService = {
  listar: (): Promise<Especialidad[]> => {
    catalogo ??= pedir(api.get<Especialidad[]>('/specialties'))
      .then((lista) => (Array.isArray(lista) ? lista : []))
      .catch((error) => {
        catalogo = null;
        throw error;
      });
    return catalogo;
  },
};
