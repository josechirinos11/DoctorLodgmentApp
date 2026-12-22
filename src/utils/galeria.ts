// Galería personal del médico («Mis fotos», F1.16): lógica pura, probada con `npm test` en Node.
// Mismos criterios que la web (DoctorLodgmentFrontend, src/logica/galeria.js, F1.11) y el
// mismo límite que la API (POST /users/:id/gallery: 409 GALERIA_LLENA a partir de 10).
// Sin dependencias de React Native; textos con t() (F9.11).
import { t, tn } from '../i18n';

export const MAX_GALERIA = 10;

const URL = /^https?:\/\//;

// Solo cuentan las URLs (las cuentas antiguas pueden tener relleno sin limpiar).
export const fotosGaleria = (usuario: { gallery?: unknown } | null | undefined): string[] =>
  (Array.isArray(usuario?.gallery) ? usuario.gallery : []).filter((u): u is string => typeof u === 'string' && URL.test(u));

export const huecosGaleria = (usuario: { gallery?: unknown } | null | undefined): number =>
  Math.max(0, MAX_GALERIA - fotosGaleria(usuario).length);

// De las fotos elegidas se suben como mucho las que caben; el resto se avisa.
export function repartirSubida<T>(elegidas: readonly T[] | null | undefined, huecos: number): { aSubir: T[]; sobran: number } {
  const lista = Array.from(elegidas ?? []);
  const caben = Math.max(0, huecos);
  return { aSubir: lista.slice(0, caben), sobran: Math.max(0, lista.length - caben) };
}

export function avisoSobran(sobran: number): string {
  if (!sobran) return '';
  return tn(sobran, 'Una foto no se ha añadido: la galería admite {max} como máximo.', '{n} fotos no se han añadido: la galería admite {max} como máximo.', { max: MAX_GALERIA });
}

// Con la galería llena (p. ej. se llenó desde la web) la API responde 409 con code
// GALERIA_LLENA: la pantalla recarga entonces el perfil para mostrar las fotos reales.
// Respaldo: un 409 sin código o el texto de la API antigua (400 sin código).
export const GALERIA_LLENA = 'GALERIA_LLENA';
export const GALERIA_LLENA_API = 'Máximo 10 imágenes en galería'; // i18n-ignorar (texto de la API)

type ErrorConEstado = { status?: number; code?: string; message?: string; textoApi?: string };

export function esGaleriaLlena(error: unknown): boolean {
  const e = (error ?? {}) as ErrorConEstado;
  if (e.code) return e.code === GALERIA_LLENA;
  return e.status === 409 || (e.status === 400 && (e.textoApi ?? e.message) === GALERIA_LLENA_API);
}

// Texto en español (clave, para las pruebas); en pantalla sale traducido.
export const MENSAJE_GALERIA_LLENA = `Tu galería ya tiene ${MAX_GALERIA} fotos: borra alguna para añadir otras.`; // i18n-ignorar

// Texto del error de una subida a la galería: el de la galería llena o, si no, `motivo` (el de
// `mensajeSubida` de utils/imagenes.ts: formato, tamaño, sin conexión...).
export const mensajeErrorGaleria = (error: unknown, motivo: string): string =>
  (esGaleriaLlena(error)
    ? t('Tu galería ya tiene {n} fotos: borra alguna para añadir otras.', { n: MAX_GALERIA })
    : motivo || t('No se pudo añadir la foto.'));

// Aviso al terminar un lote: cuántas se subieron si no fueron todas (fallo o cancelación) y
// cuántas sobraban por el máximo. '' si no hay nada que avisar.
export function avisoLote(subidas: number, total: number, sobran: number): string {
  const partes: string[] = [];
  if (total > 1 && subidas < total) partes.push(t('Se han añadido {subidas} de {total} fotos.', { subidas, total }));
  if (sobran) partes.push(avisoSobran(sobran));
  return partes.join(' ');
}

// Texto del progreso de un lote: «Subiendo foto 2 de 3…» (o «foto» si es una sola).
export const textoLote = (hecho: number, total: number): string => (total > 1 ? t('foto {hecho} de {total}', { hecho, total }) : t('foto'));

// ── Miniaturas de Cloudinary (como `miniatura` de la web, src/logica/imagenes.js) ──────────────
// Se piden cambiando la URL: recorte al tamaño, formato y calidad automáticos. Las URLs que no
// son de Cloudinary (p. ej. las de ejemplo) no se tocan.
const CLOUDINARY = /^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(.+)$/;

export function miniatura(url: string, ancho: number, alto?: number): string {
  const partes = typeof url === 'string' ? CLOUDINARY.exec(url) : null;
  if (!partes || !(ancho > 0)) return url;
  const w = Math.round(ancho);
  const transformacion = alto && alto > 0 ? `c_fill,g_auto,w_${w},h_${Math.round(alto)}` : `c_limit,w_${w}`;
  return `${partes[1]}${transformacion},f_auto,q_auto/${partes[2]}`;
}
