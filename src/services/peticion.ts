import type { AxiosRequestConfig, AxiosResponse } from 'axios';

import { aErrorApi } from './errores';

// Utilidades comunes de los servicios por dominio (auth, usuarios, alojamientos...).
// Todos usan el cliente `api` de `sesion.ts` (token y cierre de sesión con 401).

// Espera la respuesta y devuelve solo sus datos; cualquier error sale como ErrorApi.
export async function pedir<T>(peticion: Promise<AxiosResponse<T>>): Promise<T> {
  try {
    const { data } = await peticion;
    return data;
  } catch (error) {
    throw aErrorApi(error);
  }
}

// Parámetros de consulta sin los vacíos (undefined, null o '').
export function sinVacios<T extends object>(params: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ''),
  ) as Partial<T>;
}

// Imagen local (de la galería o la cámara) para subir.
export type ArchivoLocal = {
  uri: string;
  // Por defecto, el nombre del final de la URI.
  name?: string;
  // Tipo MIME; por defecto, según la extensión (la API admite JPEG, PNG, WebP y HEIC/HEIF, 10 MB).
  type?: string;
};

const TIPOS_POR_EXTENSION: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  heic: 'image/heic',
  heif: 'image/heif',
};

export function tipoImagen(uri: string): string {
  const extension = uri.split(/[?#]/)[0].split('.').pop()?.toLowerCase() ?? '';
  return TIPOS_POR_EXTENSION[extension] ?? 'image/jpeg';
}

// Formulario multipart con la imagen en el campo `file` (el único que acepta la API) y
// los campos de texto que se añadan.
export function formularioConArchivo(archivo: ArchivoLocal, campos: Record<string, string> = {}): FormData {
  const datos = new FormData();
  const nombre = archivo.name || archivo.uri.split(/[?#]/)[0].split('/').pop() || 'imagen.jpg';
  // React Native envía así un fichero local: { uri, name, type } en lugar de un Blob.
  datos.append('file', { uri: archivo.uri, name: nombre, type: archivo.type || tipoImagen(nombre) } as unknown as Blob);
  for (const [clave, valor] of Object.entries(campos)) datos.append(clave, valor);
  return datos;
}

// Varias imágenes en el mismo campo (p. ej. `images` de POST /posts, F5.10) y campos de texto.
export function formularioConArchivos(campo: string, archivos: readonly ArchivoLocal[], campos: Record<string, string> = {}): FormData {
  const datos = new FormData();
  for (const [clave, valor] of Object.entries(campos)) datos.append(clave, valor);
  archivos.forEach((archivo, i) => {
    const nombre = archivo.name || archivo.uri.split(/[?#]/)[0].split('/').pop() || `imagen-${i + 1}.jpg`;
    datos.append(campo, { uri: archivo.uri, name: nombre, type: archivo.type || tipoImagen(nombre) } as unknown as Blob);
  });
  return datos;
}

export const MULTIPART = { headers: { 'Content-Type': 'multipart/form-data' } };

// Opciones de una subida (F0.13): progreso y cancelación. Las usa el hook useSubidaImagen.
export type OpcionesSubida = {
  // Fracción enviada (0-1), si el sistema la conoce.
  alProgreso?: (fraccion: number) => void;
  // Al abortarlo, la subida termina con un ErrorApi `cancelada`.
  signal?: AbortSignal;
};

// Una foto con datos móviles tarda más que una petición normal (15 s en `api`).
export const TIEMPO_SUBIDA = 120000;

// Configuración de axios para una subida multipart con progreso y cancelación.
export function configSubida({ alProgreso, signal }: OpcionesSubida = {}): AxiosRequestConfig {
  return {
    ...MULTIPART,
    timeout: TIEMPO_SUBIDA,
    signal,
    onUploadProgress: alProgreso
      ? (evento) => {
          if (evento.total) alProgreso(Math.min(1, evento.loaded / evento.total));
        }
      : undefined,
  };
}
