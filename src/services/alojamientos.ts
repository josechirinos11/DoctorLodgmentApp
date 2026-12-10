import type {
  Alojamiento, DatosAlojamiento, DetalleAlojamiento, FiltrosBusqueda, PaginaAlojamientos,
} from '../types';
import { type ArchivoLocal, type OpcionesSubida, configSubida, formularioConArchivo, pedir, sinVacios } from './peticion';
import { api } from './sesion';

// Alojamientos (/listings).

export const alojamientosService = {
  // Activos, 12 por página, sin distinguir mayúsculas ni tildes en ciudad y país.
  buscar: (filtros: FiltrosBusqueda = {}, signal?: AbortSignal) =>
    pedir(api.get<PaginaAlojamientos>('/listings', { params: sinVacios(filtros), signal })),

  detalle: (id: string, signal?: AbortSignal) => pedir(api.get<DetalleAlojamiento>(`/listings/${id}`, { signal })),

  mios: (signal?: AbortSignal) => pedir(api.get<Alojamiento[]>('/listings/mine', { signal })),

  // 403 NO_VERIFICADO si el usuario no tiene el título verificado.
  crear: (datos: DatosAlojamiento) => pedir(api.post<Alojamiento>('/listings', datos)),

  editar: (id: string, datos: Partial<DatosAlojamiento>) => pedir(api.put<Alojamiento>(`/listings/${id}`, datos)),

  // 409 si tiene estancias aceptadas pendientes (entonces se desactiva con isActive: false).
  borrar: async (id: string): Promise<void> => {
    await pedir(api.delete(`/listings/${id}`));
  },

  // Máximo 10 fotos; devuelve el alojamiento actualizado.
  subirFoto: (id: string, archivo: ArchivoLocal, opciones?: OpcionesSubida) =>
    pedir(api.post<Alojamiento>(`/listings/${id}/photos`, formularioConArchivo(archivo), configSubida(opciones))),

  quitarFoto: (id: string, url: string) =>
    pedir(api.delete<Alojamiento>(`/listings/${id}/photos`, { data: { url } })),
};
