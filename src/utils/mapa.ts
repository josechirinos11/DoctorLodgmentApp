import { t, tn } from '../i18n';
import type { AlojamientoConAnfitrion, Lugar } from '../types';

// Mapa de alojamientos de la app (F2.09): lógica pura, sin React Native ni Leaflet, con los
// mismos criterios que la web (DoctorLodgmentFrontend, src/logica/mapa.js). Se prueba con
// `npm test`. Aquí no se importan valores de otros utils (solo tipos y los idiomas, F9.11).
//
// La API solo publica una posición APROXIMADA de cada alojamiento (F2.01: `location` GeoJSON
// [lng, lat], a menos de ~600 m de la casa). Por eso el mapa pinta zonas (círculos), nunca una
// chincheta que parezca la dirección: la dirección exacta se comparte al confirmar la estancia.

// Radio del círculo de zona en metros (como la web: celda de ~556 m con desplazamiento de hasta
// un 30 %, la casa puede estar a unos 630 m del centro publicado).
export const RADIO_ZONA_M = 650;
// Por debajo de este zoom un círculo de 650 m mide pocos píxeles: se pinta un punto fijo.
export const ZOOM_ZONAS = 13;
// Vista inicial sin resultados con ubicación (península ibérica).
export const VISTA_INICIAL = { centro: [40.2, -3.7] as [number, number], zoom: 5 };
// Zoom al que se acerca el mapa del anfitrión al poner la chincheta (F2.12): se ve la calle.
export const ZOOM_CHINCHETA = 16;

// Teselas: OpenStreetMap por defecto (sin clave). Su política de uso pide atribución visible,
// identificar la app y no hacer un uso intensivo: si el tráfico crece se cambia de proveedor con
// EXPO_PUBLIC_MAPA_TESELAS (plantilla https con {z}/{x}/{y}; si el proveedor pide clave, va en la
// URL y queda dentro de la app, así que debe ser una clave pública restringida a la app) y
// EXPO_PUBLIC_MAPA_ATRIBUCION (HTML del aviso de copyright).
export const TESELAS_OSM = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const ATRIBUCION_OSM = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

export type ConfigTeselas = { url: string; atribucion: string; maxZoom: number };

export function configTeselas(env: { teselas?: string; atribucion?: string } = {}): ConfigTeselas {
  const propia = typeof env.teselas === 'string' ? env.teselas.trim() : '';
  const url = /^https:\/\/.+\{z\}.+\{x\}.+\{y\}/.test(propia) ? propia : TESELAS_OSM;
  const atribucion = typeof env.atribucion === 'string' && env.atribucion.trim() ? env.atribucion.trim() : ATRIBUCION_OSM;
  return { url, atribucion, maxZoom: 19 };
}

export type Punto = { lat: number; lng: number };
export type PuntoMapa = Punto & { id: string; titulo: string };

const enRango = (n: unknown, max: number): n is number => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= max;

// Posición pública del alojamiento, o null si no tiene (entonces solo sale en la lista).
export function posicion(alojamiento: Pick<AlojamientoConAnfitrion, 'location'> | null | undefined): Punto | null {
  const c = alojamiento?.location?.coordinates;
  if (!Array.isArray(c) || c.length !== 2) return null;
  const [lng, lat] = c;
  return enRango(lat, 90) && enRango(lng, 180) ? { lat, lng } : null;
}

// Encuadre del mapa de una sola zona (detalle del alojamiento, F2.10): el rectángulo
// 'oeste,sur,este,norte' que contiene el círculo de `radioM` metros con un margen alrededor.
export function bboxDeZona(p: Punto, radioM: number, margen = 1.6): string {
  const dLat = (radioM * margen) / 111320;
  const coseno = Math.max(Math.cos((p.lat * Math.PI) / 180), 0.01);
  const dLng = Math.min(dLat / coseno, 179);
  return bboxDeLimites({ oeste: p.lng - dLng, sur: p.lat - dLat, este: p.lng + dLng, norte: p.lat + dLat }) ?? '';
}

// Puntos para el mapa (los alojamientos sin ubicación siguen solo en la lista).
export function puntosDe(alojamientos: Pick<AlojamientoConAnfitrion, '_id' | 'title' | 'location'>[] | null | undefined): PuntoMapa[] {
  return (alojamientos ?? []).flatMap((a) => {
    const p = posicion(a);
    return p ? [{ id: a._id, titulo: a.title || t('Alojamiento'), ...p }] : [];
  });
}

export function textoSinUbicacion(n: number): string {
  if (!n) return '';
  return tn(n, '1 alojamiento de la lista no tiene ubicación y no sale en el mapa.', '{n} alojamientos de la lista no tienen ubicación y no salen en el mapa.');
}

const redondear = (n: number) => Number(n.toFixed(5));
const normalizarLng = (lng: number) => ((((lng + 180) % 360) + 360) % 360) - 180;

// Texto `oeste,sur,este,norte` para `GET /listings?bbox=` a partir de los bordes visibles del
// mapa. Leaflet puede dar longitudes fuera de ±180 si se ha dado la vuelta al mundo: se
// normalizan (si oeste > este, el rectángulo cruza el antimeridiano y la API lo entiende).
export function bboxDeLimites({ oeste, sur, este, norte }: { oeste: number; sur: number; este: number; norte: number }): string | null {
  if (![oeste, sur, este, norte].every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
  const s = Math.max(-90, Math.min(90, sur));
  const n = Math.max(-90, Math.min(90, norte));
  if (n <= s) return null;
  let o = -180;
  let e = 180;
  if (este - oeste < 360) {
    o = normalizarLng(oeste);
    e = normalizarLng(este);
    if (e === -180 && este > oeste) e = 180;
    if (o === e) return null;
  }
  return [o, s, e, n].map(redondear).join(',');
}

// `oeste,sur,este,norte` → [oeste, sur, este, norte], o null si está mal.
export function leerBbox(texto: unknown): [number, number, number, number] | null {
  if (typeof texto !== 'string' || !texto.trim()) return null;
  const partes = texto.split(',').map((p) => (p.trim() === '' ? Number.NaN : Number(p)));
  if (partes.length !== 4 || partes.some((n) => !Number.isFinite(n))) return null;
  const [o, s, e, n] = partes;
  if (!enRango(o, 180) || !enRango(e, 180) || !enRango(s, 90) || !enRango(n, 90) || s >= n || o === e) return null;
  return [o, s, e, n];
}

// bbox de un resultado de `GET /geo/search` (F2.02): el suyo si lo trae; si no, unos 5 km
// alrededor del punto.
export function bboxDeLugar(lugar: Pick<Lugar, 'lat' | 'lng' | 'bbox'> | null | undefined): string | null {
  if (Array.isArray(lugar?.bbox) && lugar.bbox.length === 4) {
    const [o, s, e, n] = lugar.bbox;
    const texto = bboxDeLimites({ oeste: o, sur: s, este: e < o ? e + 360 : e, norte: n });
    if (texto) return texto;
  }
  if (!enRango(lugar?.lat, 90) || !enRango(lugar?.lng, 180)) return null;
  const dLat = 0.045;
  const dLng = dLat / Math.max(Math.cos((lugar.lat * Math.PI) / 180), 0.05);
  return bboxDeLimites({ oeste: lugar.lng - dLng, sur: lugar.lat - dLat, este: lugar.lng + dLng, norte: lugar.lat + dLat });
}

// ¿El buscador de lugares no está configurado en la API? (503 GEOCODIFICACION_NO_CONFIGURADA):
// entonces se oculta y se busca por ciudad o moviendo el mapa a mano.
export const geocodificacionNoDisponible = (error: unknown): boolean =>
  (error as { code?: string } | null)?.code === 'GEOCODIFICACION_NO_CONFIGURADA';

// Búsqueda de lugares: nunca tecla a tecla (política de Nominatim, F2.02): mínimo 3 caracteres y
// una pausa de al menos 500 ms al escribir.
export const MIN_CARACTERES_LUGAR = 3;
export const PAUSA_LUGAR_MS = 700;
export function consultaLugar(texto: unknown): string {
  const q = typeof texto === 'string' ? texto.trim().replace(/\s+/g, ' ') : '';
  return q.length >= MIN_CARACTERES_LUGAR && q.length <= 200 ? q : '';
}

export function mensajeErrorLugar(error: unknown, porDefecto?: string): string {
  const e = error as { code?: string; status?: number; message?: string } | null;
  if (e?.code === 'GEOCODIFICACION_OCUPADA' || e?.status === 429) return t('Hay muchas búsquedas ahora mismo. Inténtalo en unos segundos.');
  return e?.message || porDefecto || t('No se pudo buscar el lugar.');
}

// Mensajes entre la app y la página del mapa (WebView). La página solo recibe datos, nunca HTML.
export type MensajeAlMapa =
  | { tipo: 'zonas'; puntos: PuntoMapa[]; encuadre: string | null; cerca: Punto | null; encuadrar: boolean; sede?: Punto | null }
  | { tipo: 'seleccion'; id: string | null }
  // Mapa del anfitrión (F2.12): su posición exacta (chincheta) y la zona pública guardada.
  | { tipo: 'ubicacion'; punto: Punto | null; zona: Punto | null };

export type MensajeDelMapa =
  | { tipo: 'listo' }
  | { tipo: 'movido'; bbox: string }
  | { tipo: 'seleccion'; id: string | null }
  | { tipo: 'enlace'; url: string }
  // El anfitrión ha soltado la chincheta o ha tocado el mapa (F2.12).
  | { tipo: 'punto'; lat: number; lng: number }
  | { tipo: 'error'; mensaje: string };

// Lee un mensaje de la página del mapa; descarta lo que no tenga la forma esperada.
export function leerMensajeMapa(datos: unknown): MensajeDelMapa | null {
  let m: unknown;
  try {
    m = typeof datos === 'string' ? JSON.parse(datos) : null;
  } catch {
    return null;
  }
  const o = m as Record<string, unknown> | null;
  switch (o?.tipo) {
    case 'listo':
      return { tipo: 'listo' };
    case 'movido':
      return typeof o.bbox === 'string' && leerBbox(o.bbox) ? { tipo: 'movido', bbox: o.bbox } : null;
    case 'seleccion':
      return o.id === null || typeof o.id === 'string' ? { tipo: 'seleccion', id: o.id } : null;
    case 'punto':
      return enRango(o.lat, 90) && enRango(o.lng, 180) ? { tipo: 'punto', lat: o.lat, lng: o.lng } : null;
    case 'enlace':
      return typeof o.url === 'string' && /^https:\/\//.test(o.url) ? { tipo: 'enlace', url: o.url } : null;
    case 'error':
      return { tipo: 'error', mensaje: typeof o.mensaje === 'string' ? o.mensaje.slice(0, 300) : '' };
    default:
      return null;
  }
}
