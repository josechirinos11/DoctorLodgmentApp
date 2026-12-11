import type { AlojamientoConAnfitrion, MotivoEstancia, Norma, SolicitudEstancia } from '../types';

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

// ---- Solicitar una estancia (F3.08) ----
// Mismos criterios que la web (logica/alojamiento.js y validacion.js tras F2.08): ocupan las
// NOCHES [llegada, salida), así que la salida puede ser un día no disponible si la noche anterior
// está libre. Días 'AAAA-MM-DD'.

export type FechasEstancia = { checkIn: string; checkOut: string };
export const SIN_FECHAS: FechasEstancia = { checkIn: '', checkOut: '' };

const sumarDia = (dia: string, n: number) => diaDeUtc(msDia(dia) + n * 86400000);
export const nochesEntre = (checkIn: string, checkOut: string): number => Math.round((msDia(checkOut) - msDia(checkIn)) / 86400000);

// Noches de [llegada, salida) que caen en días no disponibles.
export function nochesOcupadas(checkIn: string, checkOut: string, noDisponibles: ReadonlySet<string> = new Set()): string[] {
  const ocupadas: string[] = [];
  if (!checkIn || !checkOut || checkOut <= checkIn) return ocupadas;
  for (let d = checkIn; d < checkOut; d = sumarDia(d, 1)) if (noDisponibles.has(d)) ocupadas.push(d);
  return ocupadas;
}

// ¿Se puede tocar este día? Libre: siempre (llegada o salida). No disponible: solo como salida,
// con la llegada ya elegida y todas las noches de en medio libres. Los pasados, nunca.
export function diaElegible(dia: string, { hoy, checkIn, checkOut, noDisponibles }: {
  hoy: string;
  checkIn: string;
  checkOut: string;
  noDisponibles: ReadonlySet<string>;
}): boolean {
  if (dia < hoy) return false;
  if (!noDisponibles.has(dia)) return true;
  return Boolean(checkIn) && !checkOut && dia > checkIn && nochesOcupadas(checkIn, dia, noDisponibles).length === 0;
}

// Toque en el calendario: el primero fija la llegada y el segundo la salida (si es el mismo día o
// anterior, la llegada vuelve a empezar desde ahí; con las dos elegidas, empieza de nuevo).
export function elegirEstancia({ checkIn, checkOut }: FechasEstancia, dia: string): FechasEstancia {
  if (!checkIn || checkOut || dia <= checkIn) return { checkIn: dia, checkOut: '' };
  return { checkIn, checkOut: dia };
}

export const textoNumNoches = (n: number): string => (n === 1 ? '1 noche' : `${n} noches`);

// Texto de ayuda bajo el calendario (como la web).
export function ayudaCalendario({ checkIn, checkOut }: FechasEstancia, seleccionable: boolean): string {
  if (!seleccionable) return 'Los días marcados como ocupados no se pueden reservar como día de llegada.';
  if (!checkIn) return 'Toca el día de llegada y después el de salida.';
  if (!checkOut) return `Llegada el ${fecha(checkIn)}. Ahora toca el día de salida (puede ser un día ocupado si la noche anterior está libre).`;
  return `Llegada el ${fecha(checkIn)} y salida el ${fecha(checkOut)}: ${textoNumNoches(nochesEntre(checkIn, checkOut))}.`;
}

// «12 dic 2026 → 15 dic 2026 · 3 noches» (pie del detalle y formulario); '' sin fechas completas.
export function resumenFechas({ checkIn, checkOut }: FechasEstancia): string {
  if (!checkIn || !checkOut || checkOut <= checkIn) return '';
  return `${fecha(checkIn)} → ${fecha(checkOut)} · ${textoNumNoches(nochesEntre(checkIn, checkOut))}`;
}

export type ContextoFechas = {
  hoy: string;
  availableFrom?: string | null;
  availableTo?: string | null;
  minNights?: number;
  maxNights?: number;
  noDisponibles?: ReadonlySet<string> | null;
};

// Fechas de la solicitud: pasado, orden, máximo de la API (30), noches del anuncio (minNights/
// maxNights; la API daría ESTANCIA_CORTA/ESTANCIA_LARGA), fechas ofrecidas y noches ocupadas del
// calendario. Devuelve el texto del problema o null. Sirve también para avisar mientras se eligen.
export function validarFechas({ checkIn, checkOut }: FechasEstancia, contexto: ContextoFechas): string | null {
  const { hoy, availableFrom, availableTo, minNights = 1, maxNights = MAX_NOCHES, noDisponibles } = contexto;
  if (!checkIn || !checkOut) return 'Elige las fechas de llegada y salida.';
  if (checkIn < hoy) return 'La llegada no puede ser en el pasado.';
  if (checkOut <= checkIn) return 'La salida debe ser posterior a la llegada.';
  const n = nochesEntre(checkIn, checkOut);
  if (n > MAX_NOCHES) return `Como máximo ${MAX_NOCHES} noches por estancia.`;
  if (n < minNights) return `Este alojamiento pide como mínimo ${minNights} noches.`;
  if (n > maxNights) return `Este alojamiento admite como máximo ${textoNumNoches(maxNights)}.`;
  if (availableFrom && checkIn < availableFrom.slice(0, 10)) return 'Fuera de las fechas disponibles.';
  if (availableTo && checkOut > availableTo.slice(0, 10)) return 'Fuera de las fechas disponibles.';
  const ocupadas = nochesOcupadas(checkIn, checkOut, noDisponibles ?? new Set());
  if (ocupadas.length) {
    const cuales = ocupadas.length === 1 ? `la noche del ${fecha(ocupadas[0])}` : `${ocupadas.length} noches (desde el ${fecha(ocupadas[0])})`;
    return `Las fechas incluyen días ocupados: ${cuales}. Elige otras.`;
  }
  return null;
}

// Motivos de POST /stays (MOTIVOS de stay.model.js), en el orden del selector.
export const MOTIVOS: MotivoEstancia[] = ['congreso', 'rotacion', 'guardia', 'curso', 'otro'];
export const TEXTO_MOTIVO: Record<MotivoEstancia, string> = {
  congreso: 'Congreso',
  rotacion: 'Rotación',
  guardia: 'Guardia',
  curso: 'Curso',
  otro: 'Otro',
};
// Como maxlength de `message` en stay.model.js.
export const MAX_MENSAJE_SOLICITUD = 1000;

export type FormSolicitud = { guests: number; reason: MotivoEstancia; message: string };
export const FORM_SOLICITUD_INICIAL: FormSolicitud = { guests: 1, reason: 'congreso', message: '' };

// Toda la solicitud antes de enviarla (como validarSolicitud de la web).
export function validarSolicitud(
  fechas: FechasEstancia,
  form: Pick<FormSolicitud, 'guests' | 'message'>,
  contexto: ContextoFechas & { maxGuests?: number },
): string | null {
  const fallo = validarFechas(fechas, contexto);
  if (fallo) return fallo;
  const maxGuests = contexto.maxGuests ?? 10;
  if (!Number.isInteger(form.guests) || form.guests < 1) return 'Indica cuántos huéspedes sois.';
  if (form.guests > maxGuests) return `Este alojamiento admite hasta ${maxGuests} huéspedes.`;
  if (form.message.trim().length > MAX_MENSAJE_SOLICITUD) return `El mensaje admite como máximo ${MAX_MENSAJE_SOLICITUD} caracteres.`;
  return null;
}

// Cuerpo de POST /stays (el mensaje recortado; vacío no se envía).
// `event` (F4.10): id del evento al que va, si la solicitud se hace desde él.
export function datosSolicitud(listing: string, { checkIn, checkOut }: FechasEstancia, form: FormSolicitud, event?: string | null): SolicitudEstancia {
  const message = form.message.trim();
  return { listing, checkIn, checkOut, guests: form.guests, reason: form.reason, ...(message ? { message } : {}), ...(event ? { event } : {}) };
}

type ErrorConCodigo = { status?: number; code?: string; message?: string };
const comoError = (e: unknown): ErrorConCodigo => (e && typeof e === 'object' ? (e as ErrorConCodigo) : {});

// Qué hay que recargar tras un error al solicitar: el calendario (409 FECHAS_NO_DISPONIBLES: alguien
// ha ocupado esas fechas), el perfil (403 NO_VERIFICADO / EMAIL_NO_VERIFICADO: el perfil cargado
// estaba desfasado y así aparece el aviso) o el anuncio (ESTANCIA_CORTA/LARGA: el anfitrión ha
// cambiado las noches; 404: ya no acepta solicitudes).
export function recargasTrasError(e: unknown): { calendario: boolean; perfil: boolean; alojamiento: boolean } {
  const { status, code } = comoError(e);
  return {
    calendario: code === 'FECHAS_NO_DISPONIBLES',
    perfil: code === 'NO_VERIFICADO' || code === 'EMAIL_NO_VERIFICADO',
    // 404 EVENTO_NO_ENCONTRADO es del evento vinculado (F4.10), no del anuncio.
    alojamiento: code === 'ESTANCIA_CORTA' || code === 'ESTANCIA_LARGA' || (status === 404 && code !== 'EVENTO_NO_ENCONTRADO'),
  };
}

// Texto propio para algunos errores de POST /stays; null = usar el de la API (mensajeDeError).
export function mensajeErrorSolicitud(e: unknown): string | null {
  const { status, code, message } = comoError(e);
  if (code === 'FECHAS_NO_DISPONIBLES') return 'Esas fechas acaban de ocuparse. Hemos actualizado el calendario: elige otras.';
  if (code === 'ESTANCIA_CORTA' || code === 'ESTANCIA_LARGA') {
    return `${message || 'Las noches no encajan con el anuncio'}. El anfitrión ha cambiado las normas: revisa las fechas.`;
  }
  if (status === 404 && code !== 'EVENTO_NO_ENCONTRADO') return 'Este alojamiento ya no acepta solicitudes.';
  return null;
}

export const AVISO_SOLICITUD_ENVIADA = 'Solicitud enviada. Te avisaremos cuando el anfitrión responda.';
