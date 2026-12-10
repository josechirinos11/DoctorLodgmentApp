import type { DatosPerfil, TipoImagenUsuario, Usuario } from '../types';
import { type ArchivoLocal, type OpcionesSubida, configSubida, formularioConArchivo, pedir } from './peticion';
import { api } from './sesion';

// Datos e imágenes del propio usuario (/users/:id; solo el propio usuario o un admin).
// Las imágenes van en multipart, campo `file` (JPEG, PNG, WebP o HEIC, 10 MB como máximo);
// `opciones` da progreso y cancelación (ver hooks/useSubidaImagen.ts).

export const usuariosService = {
  // Devuelve el usuario actualizado.
  editarPerfil: (id: string, datos: DatosPerfil) => pedir(api.put<Usuario>(`/users/${id}`, datos)),

  subirFotoPerfil: (id: string, archivo: ArchivoLocal, opciones?: OpcionesSubida) =>
    pedir(api.post<{ profileImage: string }>(`/users/${id}/profile-image`, formularioConArchivo(archivo), configSubida(opciones))),

  // Un título nuevo deja la cuenta pendiente de verificar por un administrador.
  subirTitulo: (id: string, archivo: ArchivoLocal, opciones?: OpcionesSubida) =>
    pedir(api.post<{ titleMedicineImage: string }>(`/users/${id}/title-medicine-image`, formularioConArchivo(archivo), configSubida(opciones))),

  // Máximo 10 imágenes; devuelve la galería completa.
  anadirAGaleria: (id: string, archivo: ArchivoLocal, opciones?: OpcionesSubida) =>
    pedir(api.post<{ gallery: string[] }>(`/users/${id}/gallery`, formularioConArchivo(archivo), configSubida(opciones))),

  // Solo la URL que el usuario tiene guardada (si no, 404). Quitar el título quita la verificación.
  quitarImagen: (id: string, url: string, type: TipoImagenUsuario) =>
    pedir(api.delete<{ message: string; user: Usuario }>(`/users/${id}/image`, { data: { url, type } })),
};
