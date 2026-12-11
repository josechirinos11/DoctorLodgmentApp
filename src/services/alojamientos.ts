import type {
  AlojamientoPropio, CalendarioAlojamiento, DatosAlojamiento, DetalleAlojamiento, FiltrosBusqueda, PaginaAlojamientos,
} from '../types';
import { type ArchivoLocal, type OpcionesSubida, configSubida, formularioConArchivo, pedir, sinVacios } from './peticion';
import { api } from './sesion';

// Alojamientos (/listings).

export const alojamientosService = {
  // Activos, 12 por página, sin distinguir mayúsculas ni tildes en ciudad y país.
  buscar: (filtros: FiltrosBusqueda = {}, signal?: AbortSignal) =>
    pedir(api.get<PaginaAlojamientos>('/listings', { params: sinVacios(filtros), signal })),

  detalle: (id: string, signal?: AbortSignal) => pedir(api.get<DetalleAlojamiento>(`/listings/${id}`, { signal })),

  // Días no disponibles entre `from` y `to` ('AAAA-MM-DD', máx. 366 días; F2.04).
  calendario: (id: string, from: string, to: string, signal?: AbortSignal) =>
    pedir(api.get<CalendarioAlojamiento>(`/listings/${id}/calendar`, { params: { from, to }, signal })),

  // Los del usuario (activos e inactivos), con su posición real y sus bloqueos.
  mios: (signal?: AbortSignal) => pedir(api.get<AlojamientoPropio[]>('/listings/mine', { signal })),

  // 403 NO_VERIFICADO si el usuario no tiene el título verificado.
  crear: (datos: DatosAlojamiento) => pedir(api.post<AlojamientoPropio>('/listings', datos)),

  editar: (id: string, datos: Partial<DatosAlojamiento>) => pedir(api.put<AlojamientoPropio>(`/listings/${id}`, datos)),

  // 409 ALOJAMIENTO_CON_ESTANCIAS si tiene estancias aceptadas pendientes: entonces se desactiva con isActive: false.
  borrar: async (id: string): Promise<void> => {
    await pedir(api.delete(`/listings/${id}`));
  },

  // Máximo 10 fotos (409 FOTOS_LLENAS); devuelve el alojamiento actualizado.
  subirFoto: (id: string, archivo: ArchivoLocal, opciones?: OpcionesSubida) =>
    pedir(api.post<AlojamientoPropio>(`/listings/${id}/photos`, formularioConArchivo(archivo), configSubida(opciones))),

  // Nuevo orden (F2.03): TODAS las URLs actuales, cada una una vez; la primera es la portada.
  // 400 ORDEN_INVALIDO si no cuadran (p. ej. se cambiaron desde la web).
  ordenarFotos: (id: string, photos: string[]) =>
    pedir(api.put<AlojamientoPropio>(`/listings/${id}/photos/order`, { photos })),

  // Bloqueo de fechas (F2.04): [start, end), end = primer día libre. Devuelve el alojamiento con
  // sus bloqueos. 409 BLOQUEO_SOLAPADO, FECHAS_OCUPADAS, DEMASIADOS_BLOQUEOS o CALENDARIO_OCUPADO.
  bloquear: (id: string, bloqueo: { start: string; end: string; note?: string }) =>
    pedir(api.post<AlojamientoPropio>(`/listings/${id}/blocks`, bloqueo)),

  desbloquear: (id: string, blockId: string) =>
    pedir(api.delete<AlojamientoPropio>(`/listings/${id}/blocks/${blockId}`)),

  // 404 si la foto ya no es del alojamiento.
  quitarFoto: (id: string, url: string) =>
    pedir(api.delete<AlojamientoPropio>(`/listings/${id}/photos`, { data: { url } })),
};
