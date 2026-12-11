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

// ── Detalle del evento (F4.10) ────────────────────────────────────────────────────────────────
// Asistencia (F4.03), alojamientos cerca y estancia vinculada (F4.04), con los criterios y textos
// del detalle de la web (F4.07, src/logica/eventos.js).

const sumarDia = (dia: string, n: number) => diaDeUtc(msDia(dia) + n * 86400000);
const nochesEntre = (a: string, b: string) => Math.round((msDia(b) - msDia(a)) / 86400000);

type EventoBasico = Pick<Evento, 'status' | 'startDate' | 'endDate'>;
type UsuarioBasico = { isActive?: boolean; role?: string; emailVerifiedAt?: string | null } | null | undefined;

// «Voy a asistir» se puede marcar en eventos publicados que no han terminado (en curso, sí).
// Quitarla se puede siempre (también en pasados o cancelados).
export const admiteAsistencia = (evento: EventoBasico | null | undefined, hoy: string = hoyUTC()): boolean =>
  evento?.status === 'publicado' && momentoEvento(evento, hoy) !== 'terminado';

// GET /events/:id/listings solo responde con eventos publicados, no terminados y con sede.
export const buscaAlojamientos = (
  evento: (EventoBasico & Pick<Evento, 'modality' | 'location'>) | null | undefined,
  hoy: string = hoyUTC(),
): boolean => admiteAsistencia(evento, hoy) && Boolean(puntoSede(evento));

// La lista de asistentes es para médicos con el título verificado y administradores; el resto ve
// solo el número (la API responde 403 NO_VERIFICADO).
export const puedeVerAsistentes = (usuario: UsuarioBasico): boolean => Boolean(usuario?.isActive || usuario?.role === 'admin');

// Por qué no puede marcar la asistencia (o null si puede). Mismas comprobaciones que la API.
export function motivoSinAsistencia(evento: EventoBasico | null | undefined, usuario: UsuarioBasico, hoy: string = hoyUTC()): string | null {
  if (evento?.status === 'cancelado') return 'El evento está cancelado.';
  if (evento?.status !== 'publicado') return 'El evento todavía no está publicado.';
  if (momentoEvento(evento, hoy) === 'terminado') return 'El evento ya ha terminado.';
  if (usuario?.emailVerifiedAt === null) return 'Confirma tu email para apuntarte a eventos.';
  if (!usuario?.isActive) return 'Para apuntarte a eventos necesitas tener tu título de medicina verificado.';
  return null;
}

// Fechas de la estancia para ir al evento (la misma regla que GET /events/:id/listings): llegada
// el primer día (hoy si ya ha empezado) y salida el día siguiente al último (endDate es el último
// día incluido; checkOut, el primer día libre). Más de 30 noches o evento terminado → null.
export const MAX_NOCHES_EVENTO = 30;
export function fechasEstanciaEvento(
  evento: Pick<Evento, 'startDate' | 'endDate'> | null | undefined,
  hoy: string = hoyUTC(),
): { checkIn: string; checkOut: string } | null {
  const inicio = diaDe(evento?.startDate);
  const fin = diaDe(evento?.endDate) || inicio;
  if (!inicio || fin < hoy) return null;
  const checkIn = inicio < hoy ? hoy : inicio;
  const checkOut = sumarDia(fin, 1);
  return nochesEntre(checkIn, checkOut) > MAX_NOCHES_EVENTO ? null : { checkIn, checkOut };
}

// ¿Tiene la estancia algún día en común con el evento? (POST /stays: checkIn <= último día y
// checkOut >= primer día; se puede llegar la víspera e irse el primer día).
export function coincideConEvento(
  fechas: { checkIn?: string; checkOut?: string } | null | undefined,
  evento: Pick<Evento, 'startDate' | 'endDate'> | null | undefined,
): boolean {
  const inicio = diaDe(evento?.startDate);
  const fin = diaDe(evento?.endDate) || inicio;
  if (!fechas?.checkIn || !fechas?.checkOut || !inicio) return false;
  return fechas.checkIn <= fin && fechas.checkOut >= inicio;
}

// Id del evento que llega en la ruta del alojamiento (?evento=<id>): un ObjectId o ''.
export function idEvento(valor: unknown): string {
  const v = Array.isArray(valor) ? valor[0] : valor;
  return typeof v === 'string' && /^[a-f0-9]{24}$/i.test(v) ? v : '';
}

// ¿Se puede vincular la estancia a este evento? null si sí; si no, el porqué.
export function motivoSinVincular(evento: Pick<Evento, 'status' | 'modality'> | null | undefined): string | null {
  if (!evento) return 'El evento ya no está disponible.';
  if (evento.status !== 'publicado') return evento.status === 'cancelado' ? 'El evento se ha cancelado.' : 'El evento no está publicado.';
  if (evento.modality === 'online') return 'Es un evento solo online.';
  return null;
}

// Motivo de la estancia que mejor encaja con el tipo de evento.
export const motivoDeEvento = (evento: Pick<Evento, 'type'> | null | undefined): 'curso' | 'congreso' =>
  evento?.type === 'curso' || evento?.type === 'taller' ? 'curso' : 'congreso';

// Alojamientos cerca (GET /events/:id/listings): radio en km (10 por defecto), huéspedes y orden.
export const RADIOS_KM = [5, 10, 25, 50] as const;
export const RADIO_POR_DEFECTO = 10;
export type OrdenCerca = 'distancia' | 'recientes';
export const ORDENES_CERCA: Record<OrdenCerca, string> = { distancia: 'Más cerca', recientes: 'Más nuevos' };
export const MAX_HUESPEDES_CERCA = 10;
// guests 0 = cualquiera.
export type BusquedaCerca = { radius: number; guests: number; sort: OrdenCerca };
export const BUSQUEDA_CERCA_INICIAL: BusquedaCerca = { radius: RADIO_POR_DEFECTO, guests: 0, sort: 'distancia' };

export type ConsultaCerca = { radius: string; guests?: string; sort?: 'recientes'; page?: string };
export function consultaAlojamientosEvento(b: Partial<BusquedaCerca>, pagina = 1): ConsultaCerca {
  const r = Number(b.radius);
  const salida: ConsultaCerca = { radius: String((RADIOS_KM as readonly number[]).includes(r) ? r : RADIO_POR_DEFECTO) };
  const g = Number(b.guests);
  if (Number.isInteger(g) && g >= 1 && g <= MAX_HUESPEDES_CERCA) salida.guests = String(g);
  if (b.sort === 'recientes') salida.sort = 'recientes';
  if (Number.isInteger(pagina) && pagina > 1) salida.page = String(pagina);
  return salida;
}

const conComa = (n: number) => (Math.round(n * 10) / 10).toString().replace('.', ',');
// «A 1,2 km de la sede», «A menos de 100 m de la sede». La distancia es desde la zona aproximada.
export function textoDistanciaSede(distancia: unknown, de = 'de la sede'): string {
  if (typeof distancia !== 'number' || !Number.isFinite(distancia) || distancia < 0) return '';
  if (distancia < 0.1) return `A menos de 100 m ${de}`;
  if (distancia < 1) return `A unos ${Math.round(distancia * 10) * 100} m ${de}`;
  return `A ${conComa(distancia)} km ${de}`;
}

// Explicación de los resultados de «Alojamientos cerca».
export function textoAlojamientosCerca(datos: { from: string | null; to: string | null; radiusKm: number } | null | undefined): string {
  if (!datos) return 'Colegas que ofrecen alojamiento cerca de la sede en las fechas del evento.';
  if (datos.from && datos.to) {
    return `Libres del ${fechaEvento(datos.from)} al ${fechaEvento(datos.to)} (llegada y salida), a menos de ${datos.radiusKm} km de la sede.`;
  }
  return `A menos de ${datos.radiusKm} km de la sede. El evento dura más de 30 noches: no se ha filtrado por fechas; elige las tuyas en el alojamiento.`;
}

export const textoTotalAlojamientos = (total: number): string => (total === 1 ? '1 alojamiento' : `${total} alojamientos`);

// Línea de un asistente: especialidades (nombres, como mucho 2) y ciudad.
export function lugarAsistente(
  asistente: { specialties?: string[]; city?: string; country?: string } | null | undefined,
  catalogo: { code: string; name?: { es?: string; en?: string } }[] | null | undefined,
): string {
  const esp = especialidadesEvento({ specialties: asistente?.specialties ?? [] }, catalogo).slice(0, 2).join(', ');
  const sitio = [limpio(asistente?.city), limpio(asistente?.country)].filter(Boolean).join(', ');
  return [esp, sitio].filter(Boolean).join(' · ');
}

// Sede: «IFEMA · Av. del Partenón 5» (nombre y dirección).
export const textoSede = (evento: Pick<Evento, 'venue' | 'address'> | null | undefined): string =>
  [limpio(evento?.venue), limpio(evento?.address)].filter(Boolean).join(' · ');

// Web oficial: solo https.
export const webDelEvento = (evento: Pick<Evento, 'website'> | null | undefined): string =>
  typeof evento?.website === 'string' && /^https:\/\//i.test(evento.website) ? evento.website : '';

// Evento de una estancia (F4.04: resumen o null) para «Mis estancias».
export function resumenEventoEstancia(
  evento: Pick<Evento, '_id' | 'title' | 'status' | 'startDate' | 'endDate' | 'city' | 'country' | 'modality'> | null | undefined,
): { id: string; titulo: string; fechas: string; lugar: string; cancelado: boolean } | null {
  if (!evento?._id) return null;
  return {
    id: evento._id,
    titulo: limpio(evento.title) || 'Evento',
    fechas: textoFechasEvento(evento),
    lugar: lugarEvento(evento),
    cancelado: evento.status === 'cancelado',
  };
}

// Mensajes por code (si no hay, el de la API).
const mensajePor = (textos: Record<string, string>, porDefecto: string) => (error: unknown): string => {
  if (!error) return '';
  const e = error as { code?: unknown; message?: unknown };
  if (typeof e.code === 'string' && textos[e.code]) return textos[e.code];
  return typeof e.message === 'string' && e.message ? e.message : porDefecto;
};
export const mensajeErrorAsistencia = mensajePor({
  EVENTO_NO_PUBLICADO: 'Este evento ya no admite asistentes (no está publicado o se ha cancelado).',
  EVENTO_TERMINADO: 'Este evento ya ha terminado.',
  NO_VERIFICADO: 'Para apuntarte a eventos necesitas tener tu título de medicina verificado.',
  EMAIL_NO_VERIFICADO: 'Confirma tu email para apuntarte a eventos.',
}, 'No se pudo guardar tu asistencia.');
export const mensajeErrorAsistentes = mensajePor({
  NO_VERIFICADO: 'Solo los médicos con el título verificado pueden ver quién va.',
  PAGINA_INVALIDA: 'Esa página no existe.',
}, 'No se pudo cargar la lista de asistentes.');
export const mensajeErrorAlojamientosEvento = mensajePor({
  EVENTO_NO_PUBLICADO: 'Este evento no está publicado: no se buscan alojamientos.',
  EVENTO_TERMINADO: 'Este evento ya ha terminado.',
  EVENTO_SIN_UBICACION: 'Este evento no tiene sede en el mapa: busca alojamiento por ciudad.',
  FILTRO_INVALIDO: 'Algún filtro no es válido. Revísalo e inténtalo de nuevo.',
  PAGINA_INVALIDA: 'Esa página no existe.',
}, 'No se pudieron cargar los alojamientos cerca.');

// Errores de POST /stays por el evento vinculado (null = no es del evento).
const TEXTOS_SOLICITUD_EVENTO: Record<string, string> = {
  EVENTO_NO_ENCONTRADO: 'El evento ya no está disponible. Quita el evento para enviar la solicitud.',
  EVENTO_NO_PUBLICADO: 'El evento ya no está publicado (quizá se ha cancelado). Quita el evento para enviar la solicitud.',
  EVENTO_ONLINE: 'Es un evento solo online: no se puede vincular a una estancia.',
  FECHAS_NO_COINCIDEN_EVENTO: 'Las fechas no coinciden con el evento: la estancia debe tener algún día en común con él.',
  EVENTO_INVALIDO: 'El evento no es válido. Quítalo para enviar la solicitud.',
};
export function mensajeErrorSolicitudEvento(error: unknown): string | null {
  const code = error && typeof error === 'object' ? (error as { code?: unknown }).code : undefined;
  return typeof code === 'string' && TEXTOS_SOLICITUD_EVENTO[code] ? TEXTOS_SOLICITUD_EVENTO[code] : null;
}

// ¿El error de POST /stays es por el evento vinculado? (entonces no hay que recargar el anuncio).
export const esErrorDelEvento = (error: unknown): boolean => mensajeErrorSolicitudEvento(error) !== null;

// Aviso antes de enviar si las fechas elegidas no coinciden con el evento vinculado.
export function avisoFechasEvento(
  fechas: { checkIn?: string; checkOut?: string },
  evento: Pick<Evento, 'title' | 'startDate' | 'endDate'> | null | undefined,
): string | null {
  if (!evento || coincideConEvento(fechas, evento)) return null;
  return `Las fechas no coinciden con «${evento.title || 'el evento'}» (${textoFechasEvento(evento)}): la estancia debe tener algún día en común con el evento, o quita el evento.`;
}
