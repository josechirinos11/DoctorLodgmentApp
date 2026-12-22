// Imágenes (F0.13): criterio para reducir las fotos antes de subirlas y mensajes de error.
// Lógica pura, sin React Native: se prueba con `npm test` en Node. Lo que toca el
// dispositivo (galería, cámara, redimensionar) está en `src/hooks/useSubidaImagen.ts`.
//
// Mismos valores que la web (DoctorLodgmentFrontend, src/logica/imagenes.js) y la API
// (DoctorLodgmentNODEjs, subidaImagen.middleware.js). Si la API cambia tipos o tamaño
// máximo, actualizar aquí y en la web.
import { t } from '../i18n';

export const TIPOS_IMAGEN = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
export const MAX_BYTES_IMAGEN = 10 * 1024 * 1024;

// Lado mayor (px) al que se reduce cada uso. Coincide con los perfiles de la API salvo el
// avatar: la API lo recorta a un cuadrado de 512, así que se deja margen para el recorte.
// `documento` (verificación, F1.14): más grande para que se lea la letra pequeña (perfil
// «documento» de la API, 2600 px, como la web). `evento`: portada de un evento (F4.11, perfil
// «evento» de la API, 1600 px, como la web). `publicacion`: fotos de una publicación (F5.10, perfil
// «publicacion» de la API, 1600 px, como la web F5.06).
export const LADOS = { avatar: 1024, documento: 2600, alojamiento: 1920, galeria: 1600, chat: 1280, evento: 1600, publicacion: 1600 } as const;
export type UsoImagen = keyof typeof LADOS;

// Calidad JPEG (0-1) con la que se recomprime. Los documentos, algo más alta para que se lean.
export const CALIDAD = 0.85;
export const CALIDAD_DOCUMENTO = 0.92;
export const calidadDe = (uso: UsoImagen): number => (uso === 'documento' ? CALIDAD_DOCUMENTO : CALIDAD);

// Textos en español (claves del diccionario, para las pruebas); `mensajeSubida` y
// `textoIlegible()` los dan traducidos (F9.11).
export const MENSAJE_FORMATO = 'Formato de imagen no admitido: usa JPEG, PNG, WebP o HEIC.'; // i18n-ignorar
export const MENSAJE_TAMANO = 'La imagen supera 10 MB: elige una más pequeña.'; // i18n-ignorar
export const MENSAJE_ILEGIBLE = 'No se pudo leer la imagen. Prueba con otra foto (JPEG o PNG).'; // i18n-ignorar
export const MENSAJE_SUBIDA = 'No se pudo subir la imagen. Inténtalo de nuevo.'; // i18n-ignorar
export const textoIlegible = (): string => t('No se pudo leer la imagen. Prueba con otra foto (JPEG o PNG).');
const textoFormato = () => t('Formato de imagen no admitido: usa JPEG, PNG, WebP o HEIC.');
const textoTamano = () => t('La imagen supera 10 MB: elige una más pequeña.');
const textoSubida = () => t('No se pudo subir la imagen. Inténtalo de nuevo.');

const TIPOS_POR_EXTENSION: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  heic: 'image/heic',
  heif: 'image/heif',
};

// Tipo MIME de la foto elegida: el que da el sistema o, si no lo da, el de la extensión.
export function tipoDeFoto(foto: { mimeType?: string | null; fileName?: string | null; uri: string }): string {
  const tipo = String(foto.mimeType ?? '').toLowerCase();
  if (tipo) return tipo;
  const nombre = (foto.fileName || foto.uri).split(/[?#]/)[0];
  const extension = /\.([a-z0-9]+)$/i.exec(nombre)?.[1]?.toLowerCase() ?? '';
  return TIPOS_POR_EXTENSION[extension] ?? '';
}

// Medidas para que el lado mayor no pase de `lado`, sin ampliar y manteniendo la proporción.
export function medidasReducidas(ancho: number, alto: number, lado: number): { ancho: number; alto: number } {
  const escala = Math.min(1, lado / Math.max(ancho, alto, 1));
  return { ancho: Math.max(1, Math.round(ancho * escala)), alto: Math.max(1, Math.round(alto * escala)) };
}

// Redimensionado para el manipulador de Expo: se fija solo el lado mayor (el otro sale de la
// proporción). `null` si la imagen ya cabe y no hay que reducirla.
export function redimensionado(ancho: number, alto: number, uso: UsoImagen): { width: number } | { height: number } | null {
  const lado = LADOS[uso] ?? LADOS.galeria;
  if (Math.max(ancho, alto) <= lado) return null;
  return ancho >= alto ? { width: lado } : { height: lado };
}

// Nombre del fichero JPEG que se sube (sin rutas ni extensión original).
export function nombreJpg(nombre?: string | null): string {
  const base = String(nombre || '').split(/[/\\]/).pop()?.replace(/\.[^.]+$/, '') || 'imagen';
  return `${base}.jpg`;
}

// Copia de ERROR_GENERICO de services/errores.ts (el test comprueba que coincidan): es el texto de
// ErrorApi cuando la API no envió mensaje (en pantalla, traducido).
export const SIN_MENSAJE_API = 'No se pudo completar la acción.'; // i18n-ignorar

type ErrorConEstado = { name?: string; message?: string; status?: number; code?: string };

// Texto para el usuario cuando falla una subida. Acepta el ErrorApi de los servicios (se
// comprueba por forma para no importar nada) o cualquier otro error (p. ej. del manipulador).
export function mensajeSubida(error: unknown): string {
  const e = (error ?? {}) as ErrorConEstado;
  if (e.name !== 'ErrorApi') return textoSubida();
  // 413: el límite de la API o del proxy (que no siempre manda un mensaje).
  if (e.status === 413) return textoTamano();
  // 400: formato no admitido u otra validación de la API (p. ej. galería llena): su mensaje.
  if (e.status === 400) return e.message && e.message !== t('No se pudo completar la acción.') ? e.message : textoFormato();
  return e.message || textoSubida();
}
