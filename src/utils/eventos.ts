import type { Evento, FiltrosEventos, ModalidadEvento, PeriodoAsistencia, TipoEvento } from '../types';

// Congresos y eventos de la app (F4.09) sobre GET /events (F4.01) y GET /events/attending
// (F4.03): estado de la búsqueda, paso a parámetros de la API, validación y textos. Lógica pura
// con los mismos criterios y textos que la web (DoctorLodgmentFrontend, src/logica/eventos.js y
// TarjetaEvento.jsx): nunca se envían vacíos, las listas van como "a,b" y la zona del mapa
// (bbox) no se mezcla con ciudad ni país.
// Fechas: startDate/endDate son DÍAS a medianoche UTC y endDate es el último día INCLUIDO: se
// leen y muestran en UTC (sin Intl: Hermes no lo tiene completo).
// Posición: la de la SEDE, real y pública: en el mapa van puntos exactos, no zonas aproximadas.
// Se prueba con `npm test`. Aquí no se importan valores de otros utils (solo tipos).

export const TEXTO_TIPO_EVENTO: Record<TipoEvento, string> = {
  congreso: 'Congreso',
  jornada: 'Jornada',
  curso: 'Curso',
  taller: 'Taller',
  simposio: 'Simposio',
  webinar: 'Webinar',
  otro: 'Otro',
};

export const TEXTO_MODALIDAD: Record<ModalidadEvento, string> = { presencial: 'Presencial', online: 'Online', hibrida: 'Híbrido' };

export const TEXTO_PERIODO: Record<PeriodoAsistencia, string> = { proximos: 'Próximos', pasados: 'Pasados' };

// Límites de GET /events (busquedaEventos.js de la API).
export const MIN_TEXTO = 2;
export const MAX_TEXTO = 100;
export const MAX_ESPECIALIDADES_FILTRO = 10;
export const MAX_IDIOMAS_FILTRO = 10;

// Dónde: en todas partes, en una ciudad escrita a mano (sin buscador de lugares) o en un
// rectángulo (un lugar elegido en el buscador o la zona visible del mapa).
export type DondeEvento =
  | { modo: 'todas' }
  | { modo: 'ciudad'; city: string }
  | { modo: 'zona'; bbox: string; etiqueta: string };

export type BusquedaEventos = {
  q: string; // texto ya confirmado (título, organizador, sede…)
  donde: DondeEvento;
  country: string;
  from: string; // 'AAAA-MM-DD' o ''
  to: string;
  specialty: string[]; // códigos del catálogo
  languages: string[];
  type: TipoEvento[];
  modality: ModalidadEvento[];
};

export const BUSQUEDA_EVENTOS_INICIAL: BusquedaEventos = {
  q: '',
  donde: { modo: 'todas' },
  country: '',
  from: '',
  to: '',
  specialty: [],
  languages: [],
  type: [],
  modality: [],
};

const ES_DIA = /^\d{4}-\d{2}-\d{2}$/;
const dosCifras = (n: number) => String(n).padStart(2, '0');
const msDia = (dia: string) => Date.UTC(Number(dia.slice(0, 4)), Number(dia.slice(5, 7)) - 1, Number(dia.slice(8, 10)));
const diaDeUtc = (ms: number) => {
  const f = new Date(ms);
  return `${f.getUTCFullYear()}-${dosCifras(f.getUTCMonth() + 1)}-${dosCifras(f.getUTCDate())}`;
};
const esDia = (dia: unknown): dia is string => typeof dia === 'string' && ES_DIA.test(dia) && diaDeUtc(msDia(dia)) === dia;
const limpio = (t: unknown) => (typeof t === 'string' ? t.trim().replace(/\s+/g, ' ') : '');

// Hoy en UTC ('AAAA-MM-DD'): los días de los eventos se comparan en UTC, como en la API.
export const hoyUTC = (ahora: Date = new Date()): string => diaDeUtc(ahora.getTime());

// "AAAA-MM-DD" de una fecha de la API (día a medianoche UTC).
export const diaDe = (iso: unknown): string => (typeof iso === 'string' && esDia(iso.slice(0, 10)) ? iso.slice(0, 10) : '');

// ¿Se puede buscar ya este texto? Vacío o de MIN_TEXTO caracteres en adelante.
export const textoBuscable = (texto: string): boolean => {
  const t = limpio(texto);
  return t.length === 0 || (t.length >= MIN_TEXTO && t.length <= MAX_TEXTO);
};

// Antes de buscar: lo que la API rechazaría con un 400. Devuelve el texto del problema o null.
export function validarBusquedaEventos(b: Pick<BusquedaEventos, 'q' | 'from' | 'to'>): string | null {
  const q = limpio(b.q);
  if (q && q.length < MIN_TEXTO) return `Escribe al menos ${MIN_TEXTO} letras para buscar por texto.`;
  if (q.length > MAX_TEXTO) return `El texto de búsqueda puede tener como mucho ${MAX_TEXTO} caracteres.`;
  if (b.from && !esDia(b.from)) return 'La fecha «desde» no es válida.';
  if (b.to && !esDia(b.to)) return 'La fecha «hasta» no es válida.';
  if (b.from && b.to && b.to < b.from) return 'La fecha «hasta» no puede ser anterior a «desde».';
  return null;
}

// Estado de la búsqueda → parámetros de GET /events (sin vacíos). Con ciudad o país, la búsqueda
// deja de limitarse a la zona del mapa (como la web).
export function consultaEventos(b: BusquedaEventos, pagina = 1): FiltrosEventos {
  const f: FiltrosEventos = {};
  const q = limpio(b.q);
  if (q) f.q = q;
  if (b.donde.modo === 'ciudad' && limpio(b.donde.city)) f.city = limpio(b.donde.city);
  const country = limpio(b.country);
  if (country) f.country = country;
  if (b.donde.modo === 'zona' && b.donde.bbox && !f.city && !f.country) f.bbox = b.donde.bbox;
  if (esDia(b.from)) f.from = b.from;
  if (esDia(b.to)) f.to = b.to;
  if (b.specialty.length) f.specialty = b.specialty.slice(0, MAX_ESPECIALIDADES_FILTRO).join(',');
  if (b.languages.length) f.languages = b.languages.slice(0, MAX_IDIOMAS_FILTRO).join(',');
  if (b.type.length) f.type = b.type.join(',');
  if (b.modality.length) f.modality = b.modality.join(',');
  if (pagina > 1) f.page = pagina;
  return f;
}

// Filtros del panel «Filtros» que hay puestos (país, especialidad, idioma, tipo y modalidad).
export const cuantosFiltrosEventos = (b: Pick<BusquedaEventos, 'country' | 'specialty' | 'languages' | 'type' | 'modality'>): number =>
  (limpio(b.country) ? 1 : 0) + b.specialty.length + b.languages.length + b.type.length + b.modality.length;

// ¿Hay algún filtro puesto (texto, lugar, fechas o panel)?
export const hayFiltrosEventos = (b: BusquedaEventos): boolean => Object.keys(consultaEventos(b)).length > 0;

// ── Textos ────────────────────────────────────────────────────────────────────────────────────

const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];
const partes = (dia: string) => ({ d: Number(dia.slice(8, 10)), m: MESES_CORTOS[Number(dia.slice(5, 7)) - 1], a: dia.slice(0, 4) });

// «18 dic 2026» (día UTC de la API).
export function fechaEvento(iso: unknown): string {
  const dia = diaDe(iso);
  if (!dia) return '';
  const { d, m, a } = partes(dia);
  return `${d} ${m} ${a}`;
}

// «18 dic 2026» si dura un día; «25–27 ene 2027» en el mismo mes; «30 ene – 2 feb 2027» en el
// mismo año; si no, «28 dic 2026 – 2 ene 2027».
export function textoFechasEvento(evento: Pick<Evento, 'startDate' | 'endDate'> | null | undefined): string {
  const inicio = diaDe(evento?.startDate);
  const fin = diaDe(evento?.endDate);
  if (!inicio) return '';
  if (!fin || fin <= inicio) return fechaEvento(inicio);
  const a = partes(inicio);
  const b = partes(fin);
  if (a.a !== b.a) return `${fechaEvento(inicio)} – ${fechaEvento(fin)}`;
  if (a.m !== b.m) return `${a.d} ${a.m} – ${b.d} ${b.m} ${b.a}`;
  return `${a.d}–${b.d} ${b.m} ${b.a}`;
}

export type MomentoEvento = 'proximo' | 'en_curso' | 'terminado';

// ¿Cuándo es respecto a hoy ('AAAA-MM-DD' en UTC)?
export function momentoEvento(evento: Pick<Evento, 'startDate' | 'endDate'> | null | undefined, hoy: string = hoyUTC()): MomentoEvento {
  const inicio = diaDe(evento?.startDate);
  const fin = diaDe(evento?.endDate) || inicio;
  if (fin && fin < hoy) return 'terminado';
  if (inicio && inicio <= hoy) return 'en_curso';
  return 'proximo';
}

// «Madrid, España», «Online» o «Madrid, España · también online».
export function lugarEvento(evento: Pick<Evento, 'city' | 'country' | 'modality'> | null | undefined): string {
  const sitio = [limpio(evento?.city), limpio(evento?.country)].filter(Boolean).join(', ');
  if (evento?.modality === 'online') return 'Online';
  if (evento?.modality === 'hibrida') return sitio ? `${sitio} · también online` : 'Híbrido';
  return sitio;
}

export function textoAsistentes(n: unknown): string {
  if (typeof n !== 'number' || !Number.isInteger(n) || n <= 0) return 'Nadie apuntado todavía';
  return n === 1 ? '1 asistente' : `${n} asistentes`;
}

// Nombres de las especialidades del evento con el catálogo de GET /specialties (el código si no
// está o aún no ha cargado).
export function especialidadesEvento(
  evento: Pick<Evento, 'specialties'> | null | undefined,
  catalogo: { code: string; name?: { es?: string; en?: string } }[] | null | undefined,
): string[] {
  const codigos = Array.isArray(evento?.specialties) ? evento.specialties : [];
  return codigos.map((c) => {
    const s = (catalogo ?? []).find((e) => e.code === c);
    return s?.name?.es || s?.name?.en || c;
  });
}

// ── Mapa ──────────────────────────────────────────────────────────────────────────────────────

const enRango = (n: unknown, max: number): n is number => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= max;

// Posición de la sede { lat, lng } (location.coordinates = [lng, lat]) o null (online o sin sede).
export function puntoSede(evento: Pick<Evento, 'modality' | 'location'> | null | undefined): { lat: number; lng: number } | null {
  const c = evento?.location?.coordinates;
  if (evento?.modality === 'online' || !Array.isArray(c) || c.length !== 2) return null;
  const [lng, lat] = c;
  return enRango(lat, 90) && enRango(lng, 180) ? { lat, lng } : null;
}

// Puntos para el mapa: la sede de cada evento con posición (los online no tienen).
export function puntosEventos(eventos: Pick<Evento, '_id' | 'title' | 'modality' | 'location'>[] | null | undefined) {
  return (eventos ?? []).flatMap((e) => {
    const p = puntoSede(e);
    return p ? [{ id: e._id, titulo: e.title || 'Evento', ...p }] : [];
  });
}

export function textoSinUbicacionEventos(n: number): string {
  if (!n) return '';
  return n === 1
    ? '1 evento de la lista no tiene sede en el mapa (online o sin ubicación) y solo aparece en la lista.'
    : `${n} eventos de la lista no tienen sede en el mapa (online o sin ubicación) y solo aparecen en la lista.`;
}

// ── Lista ─────────────────────────────────────────────────────────────────────────────────────

export const textoTotalEventos = (total: number): string => (total === 1 ? '1 evento' : `${total} eventos`);

// Total de la búsqueda; sin fechas la API solo da los que no han terminado: «3 eventos próximos o en curso».
export function textoTotalBusqueda(total: number, sinFechas: boolean): string {
  if (!sinFechas) return textoTotalEventos(total);
  return total === 1 ? '1 evento próximo o en curso' : `${total} eventos próximos o en curso`;
}

// Encabezado de la búsqueda sin resultados.
export function textoVacioEventos(b: BusquedaEventos): { titulo: string; texto: string } {
  if (!hayFiltrosEventos(b)) {
    return { titulo: 'No hay eventos próximos', texto: 'Todavía no hay congresos ni eventos publicados. Vuelve pronto.' };
  }
  return {
    titulo: 'No hay eventos con esos filtros',
    texto: b.donde.modo === 'zona'
      ? 'Prueba a alejar o mover el mapa, o cambia los filtros.'
      : 'Prueba con otras fechas, otra ciudad u otra especialidad.',
  };
}

// Mensaje para un error de GET /events o /events/attending (por code; si no, el de la API).
const TEXTOS_ERROR: Record<string, string> = {
  FILTRO_INVALIDO: 'Algún filtro no es válido (especialidad, idioma o texto). Revísalos e inténtalo de nuevo.',
  FECHAS_INVALIDAS: 'Las fechas no son válidas: revisa «desde» y «hasta».',
  UBICACION_INVALIDA: 'La zona del mapa no es válida: mueve el mapa y vuelve a buscar.',
  PAGINA_INVALIDA: 'Esa página no existe.',
};

export function mensajeErrorEventos(error: unknown, porDefecto = 'No se pudieron cargar los eventos.'): string {
  if (!error) return '';
  const e = error as { code?: unknown; message?: unknown };
  if (typeof e.code === 'string' && TEXTOS_ERROR[e.code]) return TEXTOS_ERROR[e.code];
  return typeof e.message === 'string' && e.message ? e.message : porDefecto;
}

// ── Fechas del filtro ─────────────────────────────────────────────────────────────────────────
// A diferencia de una estancia, el rango de eventos incluye los dos días y se puede indicar solo
// el primero («desde»): un evento entra si tiene algún día dentro.

const diaCorto = (dia: string) => {
  const { d, m } = partes(dia);
  return `${d} ${m}`;
};

// '' | «Desde el 5 dic» | «5 dic» | «5 dic – 8 dic».
export function textoRangoEventos(from: string, to: string): string {
  if (esDia(from) && esDia(to)) return from === to ? diaCorto(from) : `${diaCorto(from)} – ${diaCorto(to)}`;
  if (esDia(from)) return `Desde el ${diaCorto(from)}`;
  if (esDia(to)) return `Hasta el ${diaCorto(to)}`;
  return '';
}

// Toque en un día del calendario: el primero es «desde»; el siguiente, si no es anterior, es
// «hasta» (el mismo día vale: eventos de ese día); si es anterior, pasa a ser el nuevo «desde».
// Con los dos ya elegidos, empieza otra vez.
export function elegirDiaEventos(actual: { from: string; to: string }, dia: string): { from: string; to: string } {
  if (!actual.from || actual.to || dia < actual.from) return { from: dia, to: '' };
  return { from: actual.from, to: dia };
}
