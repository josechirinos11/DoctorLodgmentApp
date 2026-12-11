import type { FiltrosEventos, PaginaEventos, PeriodoAsistencia } from '../types';
import { pedir, sinVacios } from './peticion';
import { api } from './sesion';

// Congresos y eventos (/events, F4.01 y F4.03).

export const eventosService = {
  // Solo publicados, 20 por página, por fecha de inicio. Sin from ni to, los que no han
  // terminado (en curso incluidos). Errores 400 con code: FILTRO_INVALIDO, FECHAS_INVALIDAS,
  // UBICACION_INVALIDA, ORDEN_BUSQUEDA_INVALIDO, PAGINA_INVALIDA.
  buscar: (filtros: FiltrosEventos = {}, signal?: AbortSignal) =>
    pedir(api.get<PaginaEventos>('/events', { params: sinVacios(filtros), signal })),

  // Eventos a los que va el usuario (publicados y cancelados), 20 por página: próximos (el más
  // cercano primero) o pasados (el más reciente primero). OJO: /events/mine son sus propuestas.
  aLosQueVoy: (period: PeriodoAsistencia = 'proximos', page = 1, signal?: AbortSignal) =>
    pedir(api.get<PaginaEventos>('/events/attending', { params: page > 1 ? { period, page } : { period }, signal })),
};
