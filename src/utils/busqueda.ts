import { diasSemanaCortos, mesCorto, mesesLargos, numeroDecimal, porIdioma, t, tn } from '../i18n';
import type { FiltrosBusqueda, Servicio, TipoAlojamiento } from '../types';

// Búsqueda de alojamientos de la app (F2.09) sobre GET /listings (F2.01, F2.05): estado de la
// búsqueda, paso a parámetros de la API, validación y textos. Lógica pura con los mismos
// criterios que la web (src/logica/busqueda.js): nunca se envían vacíos, las listas van como
// "a,b" y la zona del mapa (bbox), la ciudad y «cerca de mí» no se mezclan.
// Se prueba con `npm test`. Aquí no se importan valores de otros utils (solo tipos y los idiomas).
// Textos en el idioma activo (F9.11).

// Dónde se busca: en todas partes, en una ciudad escrita a mano (sin buscador de lugares), en un
// rectángulo (un lugar elegido en el buscador o la zona visible del mapa) o cerca de un punto.
export type Donde =
  | { modo: 'todas' }
  | { modo: 'ciudad'; city: string }
  | { modo: 'zona'; bbox: string; etiqueta: string }
  | { modo: 'cerca'; lat: number; lng: number };

export type Orden = 'distancia' | 'recientes';

export type Busqueda = {
  donde: Donde;
  from: string; // 'AAAA-MM-DD' o ''
  to: string;
  guests: number; // 0 = sin indicar
  tipos: TipoAlojamiento[];
  servicios: Servicio[];
  valoracion: number; // valoración media mínima (minRating 1-5), 0 = cualquiera
  radio: number; // km, solo con «cerca de mí»
  orden: Orden; // solo con «cerca de mí»
};

export const MAX_HUESPEDES = 10; // como maxGuests de la API
export const MAX_NOCHES = 30; // como MAX_NOCHES de la API
export const RADIOS_KM = [5, 10, 25, 50] as const;
export const RADIO_POR_DEFECTO = 10;

export const BUSQUEDA_INICIAL: Busqueda = {
  donde: { modo: 'todas' },
  from: '',
  to: '',
  guests: 0,
  tipos: [],
  servicios: [],
  valoracion: 0,
  radio: RADIO_POR_DEFECTO,
  orden: 'distancia',
};

export const TEXTO_SERVICIO: Record<Servicio, string> = porIdioma(() => ({
  wifi: t('Wifi'),
  escritorio: t('Escritorio'),
  cocina: t('Cocina'),
  lavadora: t('Lavadora'),
  aparcamiento: t('Aparcamiento'),
  aire_acondicionado: t('Aire acondicionado'),
  calefaccion: t('Calefacción'),
  bano_privado: t('Baño privado'),
  transporte_cercano: t('Transporte cercano'),
  admite_mascotas: t('Admite mascotas'),
}));

const ES_DIA = /^\d{4}-\d{2}-\d{2}$/;
const msDia = (dia: string) => Date.UTC(Number(dia.slice(0, 4)), Number(dia.slice(5, 7)) - 1, Number(dia.slice(8, 10)));
const dosCifras = (n: number) => String(n).padStart(2, '0');
const diaDeUtc = (ms: number) => {
  const f = new Date(ms);
  return `${f.getUTCFullYear()}-${dosCifras(f.getUTCMonth() + 1)}-${dosCifras(f.getUTCDate())}`;
};

// ¿Es un día real 'AAAA-MM-DD'? (rechaza 2026-02-30).
export const esDia = (dia: unknown): dia is string => typeof dia === 'string' && ES_DIA.test(dia) && diaDeUtc(msDia(dia)) === dia;

// Hoy en el calendario del usuario (hora local), como 'AAAA-MM-DD'.
export const hoyLocal = (ahora: Date = new Date()): string =>
  `${ahora.getFullYear()}-${dosCifras(ahora.getMonth() + 1)}-${dosCifras(ahora.getDate())}`;

export const sumarDias = (dia: string, n: number): string => diaDeUtc(msDia(dia) + n * 86400000);

export const noches = (from: string, to: string): number => Math.round((msDia(to) - msDia(from)) / 86400000);

// Validación antes de buscar; devuelve el texto del problema o null.
export function validarBusqueda(b: Pick<Busqueda, 'from' | 'to' | 'guests'>, hoy: string): string | null {
  if (Boolean(b.from) !== Boolean(b.to)) return t('Elige la llegada y la salida, o quita las fechas.');
  if (b.from && b.to) {
    if (!esDia(b.from) || !esDia(b.to)) return t('Las fechas no son válidas.');
    if (b.from < hoy) return t('La llegada no puede ser un día pasado.');
    if (b.to <= b.from) return t('La salida debe ser posterior a la llegada.');
    if (noches(b.from, b.to) > MAX_NOCHES) return t('Una estancia puede durar como mucho {n} noches.', { n: MAX_NOCHES });
  }
  if (b.guests && (!Number.isInteger(b.guests) || b.guests < 1 || b.guests > MAX_HUESPEDES)) {
    return t('Los huéspedes deben ser entre 1 y {max}.', { max: MAX_HUESPEDES });
  }
  return null;
}

// Estado de la búsqueda → parámetros de GET /listings (sin vacíos).
export function consulta(b: Busqueda, pagina = 1): FiltrosBusqueda {
  const f: FiltrosBusqueda = {};
  const { donde } = b;
  if (donde.modo === 'ciudad' && donde.city.trim()) f.city = donde.city.trim();
  if (donde.modo === 'zona' && donde.bbox) f.bbox = donde.bbox;
  if (donde.modo === 'cerca') {
    f.lat = Number(donde.lat.toFixed(5));
    f.lng = Number(donde.lng.toFixed(5));
    f.radius = b.radio > 0 ? b.radio : RADIO_POR_DEFECTO;
    f.sort = b.orden === 'recientes' ? 'recientes' : 'distancia';
  }
  if (b.from && b.to) {
    f.from = b.from;
    f.to = b.to;
  }
  if (b.guests > 0) f.guests = b.guests;
  if (b.tipos.length) f.type = b.tipos.join(',');
  if (b.servicios.length) f.amenities = b.servicios.join(',');
  if (Number.isInteger(b.valoracion) && b.valoracion >= 1 && b.valoracion <= 5) f.minRating = b.valoracion;
  if (pagina > 1) f.page = pagina;
  return f;
}

export const alternar = <T>(lista: readonly T[], valor: T): T[] =>
  lista.includes(valor) ? lista.filter((v) => v !== valor) : [...lista, valor];

// Número de filtros extra marcados (tipos, servicios y valoración mínima), para el contador del botón «Filtros».
export const cuantosFiltros = (b: Pick<Busqueda, 'tipos' | 'servicios'> & { valoracion?: number }): number =>
  b.tipos.length + b.servicios.length + (b.valoracion ? 1 : 0);

export const textoTotal = (total: number): string => tn(total, '1 alojamiento', '{n} alojamientos');

// Distancia a la zona aproximada (no a la casa): «a unos 2,4 km».
export function textoDistancia(km: number | undefined | null): string {
  if (typeof km !== 'number' || !Number.isFinite(km) || km < 0) return '';
  if (km < 1) return t('a menos de 1 km');
  const redondeado = Math.round(km * 10) / 10;
  return t('a unos {km} km', { km: Number.isInteger(redondeado) ? String(redondeado) : numeroDecimal(redondeado, 1) });
}

export function textoDonde(donde: Donde, radio: number): string {
  switch (donde.modo) {
    case 'ciudad':
      return donde.city.trim();
    case 'zona':
      return donde.etiqueta || t('Zona del mapa');
    case 'cerca':
      return t('Cerca de ti · {radio} km', { radio });
    default:
      return '';
  }
}

// Hermes no tiene Intl completo: nombres fijos del idioma activo (src/i18n). En inglés las iniciales
// de los días se repiten (T, S): usar el índice como key.
export const MESES: string[] = porIdioma(() => mesesLargos());
export const DIAS_SEMANA: string[] = porIdioma(() => diasSemanaCortos());

// '2026-12-05' → «5 dic» (en inglés «5 Dec»).
export const diaCorto = (dia: string): string => (esDia(dia) ? `${Number(dia.slice(8, 10))} ${mesCorto(Number(dia.slice(5, 7)) - 1)}` : '');

// «5 dic – 8 dic · 3 noches»; solo la llegada: «Desde el 5 dic»; nada: ''.
export function textoFechas(from: string, to: string): string {
  if (esDia(from) && esDia(to) && to > from) {
    const n = noches(from, to);
    return `${diaCorto(from)} – ${diaCorto(to)} · ${tn(n, '1 noche', '{n} noches')}`;
  }
  if (esDia(from)) return t('Desde el {dia}', { dia: diaCorto(from) });
  return '';
}

export const textoHuespedesBusqueda = (n: number): string => (n > 0 ? tn(n, '1 huésped', '{n} huéspedes') : t('Huéspedes'));

// Semanas (de lunes a domingo) de un mes para el calendario: días 'AAAA-MM-DD' o null de relleno.
export function semanasDelMes(anio: number, mes0: number): (string | null)[][] {
  const primero = new Date(Date.UTC(anio, mes0, 1));
  const diasMes = new Date(Date.UTC(anio, mes0 + 1, 0)).getUTCDate();
  const hueco = (primero.getUTCDay() + 6) % 7; // lunes = 0
  const celdas: (string | null)[] = Array.from({ length: hueco }, () => null);
  for (let d = 1; d <= diasMes; d += 1) celdas.push(`${anio}-${dosCifras(mes0 + 1)}-${dosCifras(d)}`);
  while (celdas.length % 7) celdas.push(null);
  const semanas: (string | null)[][] = [];
  for (let i = 0; i < celdas.length; i += 7) semanas.push(celdas.slice(i, i + 7));
  return semanas;
}

// Toque en un día del calendario de llegada y salida: el primero es la llegada; el segundo, si
// es posterior, la salida; si no, pasa a ser la nueva llegada. Con las dos ya elegidas, empieza
// otra vez.
export function elegirDia(actual: { from: string; to: string }, dia: string): { from: string; to: string } {
  if (!actual.from || actual.to || dia <= actual.from) return { from: dia, to: '' };
  return { from: actual.from, to: dia };
}

// Une la página nueva a lo ya cargado sin repetir (si se publica algo mientras se pagina, un
// alojamiento puede bajar de página y venir dos veces).
export function unirPaginas<T extends { _id: string }>(antes: T[], nuevos: T[]): T[] {
  const vistos = new Set(antes.map((a) => a._id));
  return [...antes, ...nuevos.filter((a) => !vistos.has(a._id))];
}

// Mensajes de la búsqueda sin resultados.
export function textoVacio(b: Busqueda): string {
  if (b.donde.modo === 'zona') return t('Prueba a alejar o mover el mapa, o cambia los filtros.');
  if (b.donde.modo === 'cerca') return t('Prueba con un radio mayor o cambia los filtros.');
  if (b.donde.modo === 'ciudad' || b.from || b.guests || cuantosFiltros(b)) return t('Prueba con otras fechas, otro lugar o menos filtros.');
  return t('Todavía no hay alojamientos publicados.');
}
