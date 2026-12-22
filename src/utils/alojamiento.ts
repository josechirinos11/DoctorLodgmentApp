import { mesCorto, porIdioma, t, tn } from '../i18n';
import type { AlojamientoConAnfitrion, MotivoEstancia, Norma, SolicitudEstancia } from '../types';

// Detalle de un alojamiento (F2.10): textos y comprobaciones sin dependencias de React Native, con
// los mismos criterios que la web (DoctorLodgmentFrontend: Alojamiento.jsx y logica/alojamiento.js
// tras F2.08). Se prueba con `npm test`. Aquí no se importan valores de otros utils (solo tipos y,
// desde F9.11, los idiomas de src/i18n).

// Como MAX_NOCHES de la API (listing.model.js) y de utils/busqueda.ts.
const MAX_NOCHES = 30;
// Días que se piden al calendario (F2.04: máx. 366), lo que cabe en los meses que se pueden ver.
export const DIAS_CALENDARIO = 366;
export const MESES_DISPONIBILIDAD = 12;

// Funciones (no constantes) para que salgan en el idioma activo (F9.11).
export const textoTituloNoDisponible = (): string => t('Alojamiento no disponible');
export const textoAlojamientoNoDisponible = (): string => t('Este alojamiento no existe o no está disponible para ti.');

// 404 (no existe, o su anfitrión está fuera del ámbito demo del visor) o 400 (id inválido).
export function esAlojamientoNoDisponible(error: unknown): boolean {
  const status = (error as { status?: number } | null)?.status;
  return status === 404 || status === 400;
}

// Normas rápidas (lista cerrada NORMAS de la API) con su texto, como la web.
export const TEXTO_NORMA: Record<Norma, string> = porIdioma(() => ({
  no_fumar: t('No fumar'),
  no_mascotas: t('Sin mascotas'),
  no_fiestas: t('Sin fiestas'),
  no_visitas: t('Sin visitas'),
  silencio_nocturno: t('Silencio por la noche'),
}));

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

// «Hasta 30 noches por estancia», «De 2 a 7 noches por estancia», «Estancias de 3 noches».
export function textoNoches({ minNights, maxNights }: Pick<NormasAnuncio, 'minNights' | 'maxNights'>): string {
  if (minNights === maxNights) return tn(minNights, 'Estancias de 1 noche', 'Estancias de {n} noches');
  if (minNights <= 1) return tn(maxNights, 'Hasta 1 noche por estancia', 'Hasta {n} noches por estancia');
  return t('De {min} a {max} noches por estancia', { min: minNights, max: maxNights });
}

// Fotos que se pueden mostrar (solo URLs http(s), sin repetir); la primera es la portada.
export const fotosDe = (a: { photos?: unknown } | null | undefined): string[] =>
  [...new Set(lista(a?.photos).filter((u): u is string => typeof u === 'string' && /^https?:\/\//.test(u)))];

// Hermes no tiene Intl completo: meses de src/i18n. Fechas de la API en UTC (como la web).
const fecha = (iso?: string | null): string => {
  if (!iso) return '';
  const f = new Date(iso);
  return Number.isNaN(f.getTime()) ? '' : `${f.getUTCDate()} ${mesCorto(f.getUTCMonth())} ${f.getUTCFullYear()}`;
};

// Fechas en las que el anfitrión ofrece el alojamiento: «Desde el 1 ene 2027 hasta el 30 jun 2027»,
// «Hasta el …», o '' si no las limita.
export function textoFechasOfrecidas(a: { availableFrom?: string | null; availableTo?: string | null } | null | undefined): string {
  const desde = fecha(a?.availableFrom);
  const hasta = fecha(a?.availableTo);
  if (desde && hasta) return t('Desde el {desde} hasta el {hasta}', { desde, hasta });
  if (desde) return t('Desde el {desde}', { desde });
  if (hasta) return t('Hasta el {hasta}', { hasta });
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

export const TEXTO_ESTADO_DIA: Record<EstadoDia, string> = porIdioma(() => ({ pasado: t('pasado'), no_disponible: t('ocupado'), libre: t('libre') }));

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

export const textoNumNoches = (n: number): string => tn(n, '1 noche', '{n} noches');

// Texto de ayuda bajo el calendario (como la web).
export function ayudaCalendario({ checkIn, checkOut }: FechasEstancia, seleccionable: boolean): string {
  if (!seleccionable) return t('Los días marcados como ocupados no se pueden reservar como día de llegada.');
  if (!checkIn) return t('Toca el día de llegada y después el de salida.');
  if (!checkOut) return t('Llegada el {llegada}. Ahora toca el día de salida (puede ser un día ocupado si la noche anterior está libre).', { llegada: fecha(checkIn) });
  return t('Llegada el {llegada} y salida el {salida}: {noches}.', { llegada: fecha(checkIn), salida: fecha(checkOut), noches: textoNumNoches(nochesEntre(checkIn, checkOut)) });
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
  if (!checkIn || !checkOut) return t('Elige las fechas de llegada y salida.');
  if (checkIn < hoy) return t('La llegada no puede ser en el pasado.');
  if (checkOut <= checkIn) return t('La salida debe ser posterior a la llegada.');
  const n = nochesEntre(checkIn, checkOut);
  if (n > MAX_NOCHES) return t('Como máximo {n} noches por estancia.', { n: MAX_NOCHES });
  if (n < minNights) return t('Este alojamiento pide como mínimo {n} noches.', { n: minNights });
  if (n > maxNights) return tn(maxNights, 'Este alojamiento admite como máximo {n} noche.', 'Este alojamiento admite como máximo {n} noches.');
  if (availableFrom && checkIn < availableFrom.slice(0, 10)) return t('Fuera de las fechas disponibles.');
  if (availableTo && checkOut > availableTo.slice(0, 10)) return t('Fuera de las fechas disponibles.');
  const ocupadas = nochesOcupadas(checkIn, checkOut, noDisponibles ?? new Set());
  if (ocupadas.length) {
    return ocupadas.length === 1
      ? t('Las fechas incluyen días ocupados: la noche del {fecha}. Elige otras.', { fecha: fecha(ocupadas[0]) })
      : t('Las fechas incluyen días ocupados: {n} noches (desde el {fecha}). Elige otras.', { n: ocupadas.length, fecha: fecha(ocupadas[0]) });
  }
  return null;
}

// Motivos de POST /stays (MOTIVOS de stay.model.js), en el orden del selector.
export const MOTIVOS: MotivoEstancia[] = ['congreso', 'rotacion', 'guardia', 'curso', 'otro'];
export const TEXTO_MOTIVO: Record<MotivoEstancia, string> = porIdioma(() => ({
  congreso: t('Congreso'),
  rotacion: t('Rotación'),
  guardia: t('Guardia'),
  curso: t('Curso'),
  otro: t('Otro'),
}));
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
  if (!Number.isInteger(form.guests) || form.guests < 1) return t('Indica cuántos huéspedes sois.');
  if (form.guests > maxGuests) return t('Este alojamiento admite hasta {n} huéspedes.', { n: maxGuests });
  if (form.message.trim().length > MAX_MENSAJE_SOLICITUD) return t('El mensaje admite como máximo {n} caracteres.', { n: MAX_MENSAJE_SOLICITUD });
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
  if (code === 'FECHAS_NO_DISPONIBLES') return t('Esas fechas acaban de ocuparse. Hemos actualizado el calendario: elige otras.');
  if (code === 'ESTANCIA_CORTA' || code === 'ESTANCIA_LARGA') {
    return t('{motivo}. El anfitrión ha cambiado las normas: revisa las fechas.', { motivo: message || t('Las noches no encajan con el anuncio') });
  }
  if (status === 404 && code !== 'EVENTO_NO_ENCONTRADO') return t('Este alojamiento ya no acepta solicitudes.');
  return null;
}

export const avisoSolicitudEnviada = (): string => t('Solicitud enviada. Te avisaremos cuando el anfitrión responda.');
