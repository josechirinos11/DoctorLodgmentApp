import type { AlojamientoConAnfitrion, Norma } from '../types';

// Detalle de un alojamiento (F2.10): textos y comprobaciones sin dependencias de React Native, con
// los mismos criterios que la web (DoctorLodgmentFrontend: Alojamiento.jsx y logica/alojamiento.js
// tras F2.08). Se prueba con `npm test`. Aquí no se importan valores de otros utils (solo tipos).

// Como MAX_NOCHES de la API (listing.model.js) y de utils/busqueda.ts.
const MAX_NOCHES = 30;
// Días que se piden al calendario (F2.04: máx. 366), lo que cabe en los meses que se pueden ver.
export const DIAS_CALENDARIO = 366;
export const MESES_DISPONIBILIDAD = 12;

export const ALOJAMIENTO_NO_DISPONIBLE = 'Alojamiento no disponible';
export const TEXTO_ALOJAMIENTO_NO_DISPONIBLE = 'Este alojamiento no existe o no está disponible para ti.';

// 404 (no existe, o su anfitrión está fuera del ámbito demo del visor) o 400 (id inválido).
export function esAlojamientoNoDisponible(error: unknown): boolean {
  const status = (error as { status?: number } | null)?.status;
  return status === 404 || status === 400;
}

// Normas rápidas (lista cerrada NORMAS de la API) con su texto, como la web.
export const TEXTO_NORMA: Record<Norma, string> = {
  no_fumar: 'No fumar',
  no_mascotas: 'Sin mascotas',
  no_fiestas: 'Sin fiestas',
  no_visitas: 'Sin visitas',
  silencio_nocturno: 'Silencio por la noche',
};

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const lista = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const texto = (v: unknown): string => (typeof v === 'string' ? v : '');

export type NormasAnuncio = {
  normas: Norma[];
  reglas: string;
  llegada: string;
  salida: string;
  idiomas: string[];
  minNights: number;
  maxNights: number;
};

type ConNormas = Partial<Pick<AlojamientoConAnfitrion,
  'quickRules' | 'houseRules' | 'checkInTime' | 'checkOutTime' | 'languages' | 'minNights' | 'maxNights'>>;

// Normas, horarios, idiomas y noches del anuncio (F2.03): solo lo que el anfitrión ha rellenado.
// Los anuncios antiguos no traen noches: 1 y 30 (como la API).
export function normasDelAnuncio(a: ConNormas | null | undefined): NormasAnuncio {
  const min = Number.isInteger(a?.minNights) ? (a?.minNights as number) : 1;
  const max = Number.isInteger(a?.maxNights) ? (a?.maxNights as number) : MAX_NOCHES;
  return {
    normas: lista(a?.quickRules).filter((n): n is Norma => typeof n === 'string' && n in TEXTO_NORMA),
    reglas: texto(a?.houseRules).trim(),
    llegada: HORA.test(texto(a?.checkInTime)) ? texto(a?.checkInTime) : '',
    salida: HORA.test(texto(a?.checkOutTime)) ? texto(a?.checkOutTime) : '',
    idiomas: lista(a?.languages).filter((c): c is string => typeof c === 'string' && c.length > 0),
    minNights: min,
    maxNights: max,
  };
}

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

// «Hasta 30 noches por estancia», «De 2 a 7 noches por estancia», «Estancias de 3 noches».
export function textoNoches({ minNights, maxNights }: Pick<NormasAnuncio, 'minNights' | 'maxNights'>): string {
  if (minNights === maxNights) return `Estancias de ${plural(minNights, 'noche', 'noches')}`;
  if (minNights <= 1) return `Hasta ${plural(maxNights, 'noche', 'noches')} por estancia`;
  return `De ${minNights} a ${maxNights} noches por estancia`;
}

// Fotos que se pueden mostrar (solo URLs http(s), sin repetir); la primera es la portada.
export const fotosDe = (a: { photos?: unknown } | null | undefined): string[] =>
  [...new Set(lista(a?.photos).filter((u): u is string => typeof u === 'string' && /^https?:\/\//.test(u)))];

// Hermes no tiene Intl completo: meses fijos. Fechas de la API en UTC (como la web).
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];
const fecha = (iso?: string | null): string => {
  if (!iso) return '';
  const f = new Date(iso);
  return Number.isNaN(f.getTime()) ? '' : `${f.getUTCDate()} ${MESES[f.getUTCMonth()]} ${f.getUTCFullYear()}`;
};

// Fechas en las que el anfitrión ofrece el alojamiento: «Desde el 1 ene 2027 hasta el 30 jun 2027»,
// «Hasta el …», o '' si no las limita.
export function textoFechasOfrecidas(a: { availableFrom?: string | null; availableTo?: string | null } | null | undefined): string {
  const desde = fecha(a?.availableFrom);
  const hasta = fecha(a?.availableTo);
  if (desde && hasta) return `Desde el ${desde} hasta el ${hasta}`;
  if (desde) return `Desde el ${desde}`;
  if (hasta) return `Hasta el ${hasta}`;
  return '';
}

const msDia = (dia: string) => Date.UTC(Number(dia.slice(0, 4)), Number(dia.slice(5, 7)) - 1, Number(dia.slice(8, 10)));
const diaDeUtc = (ms: number) => new Date(ms).toISOString().slice(0, 10);

// Rango que se pide a GET /listings/:id/calendar: desde hoy, DIAS_CALENDARIO días.
export const rangoCalendario = (hoy: string): { from: string; to: string } =>
  ({ from: hoy, to: diaDeUtc(msDia(hoy) + DIAS_CALENDARIO * 86400000) });

// Estado de un día en el calendario del huésped (solo lectura): pasado, ocupado o libre. «Ocupado»
// = no se puede llegar ese día (lo marca la API: estancias, bloqueos o fuera de fechas).
export type EstadoDia = 'pasado' | 'no_disponible' | 'libre';
export function estadoDia(dia: string, hoy: string, noDisponibles: ReadonlySet<string>): EstadoDia {
  if (dia < hoy) return 'pasado';
  return noDisponibles.has(dia) ? 'no_disponible' : 'libre';
}

export const TEXTO_ESTADO_DIA: Record<EstadoDia, string> = { pasado: 'pasado', no_disponible: 'ocupado', libre: 'libre' };

// Año y mes (0-11) que se ven en el calendario, `desplazamiento` meses después del de hoy.
export function mesVisible(hoy: string, desplazamiento: number): { anio: number; mes: number } {
  const total = Number(hoy.slice(0, 4)) * 12 + Number(hoy.slice(5, 7)) - 1 + desplazamiento;
  return { anio: Math.floor(total / 12), mes: ((total % 12) + 12) % 12 };
}
