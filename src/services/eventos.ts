import type {
  AlojamientosEvento, DatosEvento, EstadoPropuesta, Evento, FiltrosAlojamientosEvento, FiltrosEventos, PaginaAsistentes, PaginaEventos,
  PaginaPropuestas, PeriodoAsistencia, RespuestaAsistencia,
} from '../types';
import { type ArchivoLocal, configSubida, formularioConArchivo, type OpcionesSubida, pedir, sinVacios } from './peticion';
import { api } from './sesion';

// Congresos y eventos (/events, F4.01, F4.03 y F4.04).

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

  // Detalle (F4.10), con attendeesCount y attending. 404 si no existe o no lo puede ver; 400 id mal escrito.
  detalle: (id: string, signal?: AbortSignal) => pedir(api.get<Evento>(`/events/${encodeURIComponent(id)}`, { signal })),

  // «Voy a asistir»: email y título verificados (403 EMAIL_NO_VERIFICADO / NO_VERIFICADO) y evento
  // publicado sin terminar (409 EVENTO_NO_PUBLICADO / EVENTO_TERMINADO). Quitarla, siempre.
  asistir: (id: string) => pedir(api.post<RespuestaAsistencia>(`/events/${encodeURIComponent(id)}/attendance`)),
  dejarDeAsistir: (id: string) => pedir(api.delete<RespuestaAsistencia>(`/events/${encodeURIComponent(id)}/attendance`)),

  // Quién va: solo médicos verificados y administradores (403 NO_VERIFICADO), 20 por página.
  asistentes: (id: string, page = 1, signal?: AbortSignal) =>
    pedir(api.get<PaginaAsistentes>(`/events/${encodeURIComponent(id)}/attendees`, { params: page > 1 ? { page } : {}, signal })),

  // Alojamientos cerca de la sede y libres en las fechas del evento (F4.04). 409 EVENTO_NO_PUBLICADO,
  // EVENTO_TERMINADO o EVENTO_SIN_UBICACION.
  alojamientos: (id: string, filtros: FiltrosAlojamientosEvento = {}, signal?: AbortSignal) =>
    pedir(api.get<AlojamientosEvento>(`/events/${encodeURIComponent(id)}/listings`, { params: sinVacios(filtros), signal })),

  // ── Proponer (F4.11 sobre F4.02) ──
  // Un médico necesita email y título verificados (403 EMAIL_NO_VERIFICADO / NO_VERIFICADO) y como
  // mucho N propuestas en 24 h (429 DEMASIADAS_PROPUESTAS): queda «pendiente». Un administrador lo
  // crea ya publicado. 400 EVENTO_INVALIDO / FECHAS_INVALIDAS con el campo en el mensaje.
  proponer: (datos: DatosEvento) => pedir(api.post<Evento>('/events', datos)),

  // Parcial. El autor, solo mientras está pendiente (409 EVENTO_NO_EDITABLE / EVENTO_CAMBIADO).
  editar: (id: string, datos: Partial<DatosEvento>) => pedir(api.put<Evento>(`/events/${encodeURIComponent(id)}`, datos)),

  // Retirar la propuesta (pendiente o rechazada): pasa a «retirado» y deja de verse. 204.
  retirar: (id: string) => pedir(api.delete<void>(`/events/${encodeURIComponent(id)}`)),

  // Portada (perfil de imagen «evento»): mismos permisos que editar. Devuelven el evento.
  subirPortada: (id: string, archivo: ArchivoLocal, opciones?: OpcionesSubida) =>
    pedir(api.post<Evento>(`/events/${encodeURIComponent(id)}/cover`, formularioConArchivo(archivo), configSubida(opciones))),
  quitarPortada: (id: string) => pedir(api.delete<Evento>(`/events/${encodeURIComponent(id)}/cover`)),

  // «Mis propuestas»: lo que dio de alta el usuario (sin los retirados), 20 por página.
  mias: (status: EstadoPropuesta | '' = '', page = 1, signal?: AbortSignal) =>
    pedir(api.get<PaginaPropuestas>('/events/mine', { params: sinVacios({ status, page: page > 1 ? page : undefined }), signal })),
};
