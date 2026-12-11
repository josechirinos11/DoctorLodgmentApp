import type { ResultadoLugares } from '../types';
import { pedir } from './peticion';
import { api } from './sesion';

// Buscador de lugares (GET /geo/search, F2.02). Nunca tecla a tecla (política de Nominatim):
// al pulsar «Buscar» o tras una pausa de al menos 500 ms, con 3 caracteres como mínimo.
// Errores con `code`: 400 CONSULTA_INVALIDA, 503 GEOCODIFICACION_NO_CONFIGURADA (ocultar el
// buscador), 503 GEOCODIFICACION_OCUPADA (reintentar), 502 GEOCODIFICACION_FALLIDA.

let disponible: Promise<boolean> | null = null;

export const geoService = {
  buscar: (q: string, signal?: AbortSignal) =>
    pedir(api.get<ResultadoLugares>('/geo/search', { params: { q, lang: 'es' }, signal })),

  // ¿Lo tiene configurado la API? Se pregunta una vez por arranque y sin `q` (no gasta cuota del
  // proveedor: con él configurado responde 400 CONSULTA_INVALIDA). Si no se puede saber (sin
  // conexión), se vuelve a preguntar la próxima vez.
  disponible: (): Promise<boolean> => {
    disponible ??= pedir(api.get('/geo/search'))
      .then(() => true)
      .catch((error) => {
        if (error?.code === 'GEOCODIFICACION_NO_CONFIGURADA') return false;
        if (error?.status === 400) return true;
        disponible = null;
        return true;
      });
    return disponible;
  },

  // Tras un 503 GEOCODIFICACION_NO_CONFIGURADA en una búsqueda.
  marcarNoDisponible: () => {
    disponible = Promise.resolve(false);
  },
};
