import { mesCorto, porIdioma, t, tn } from '../i18n';
import type { AccionEstancia, EstadoEstancia, EstanciaConDatos, LlegadaEstancia, RolEstancia } from '../types';

// «Mis estancias» (F3.09): qué botones pintar, textos por estado, datos de llegada y errores.
// Lógica pura (se prueba con `npm test`) con los mismos criterios y textos que la página de
// estancias de la web (F3.06, src/logica/estancias.js). Aquí no se importan valores de otros
// archivos (solo tipos y los idiomas). Textos en el idioma activo (F9.11).
//
// Las reglas de quién puede hacer qué y cuándo (TRANSICIONES de la API, F3.01) NO se copian: cada
// estancia de /stays trae `acciones` (lo que este usuario puede hacer HOY con PATCH) y aquí solo se
// decide cómo se pinta cada una.

// Nombre de cada estado (como ESTADOS de la web, src/logica/formato.js).
export const TEXTO_ESTADO: Record<EstadoEstancia, string> = porIdioma(() => ({
  pendiente: t('Pendiente'),
  aceptada: t('Aceptada'),
  confirmada: t('Confirmada'),
  en_curso: t('En curso'),
  finalizada: t('Finalizada'),
  no_presentado: t('No presentado'),
  rechazada: t('Rechazada'),
  cancelada: t('Cancelada'),
  caducada: t('Caducada'),
}));

// Tono del chip de estado: 'espera' (falta que alguien actúe), 'ok' (va bien), 'fin' (terminada
// con normalidad) o 'mal' (no salió).
export type TonoEstado = 'espera' | 'ok' | 'fin' | 'mal';
export const TONO_ESTADO: Record<EstadoEstancia, TonoEstado> = {
  pendiente: 'espera', aceptada: 'espera', confirmada: 'ok', en_curso: 'ok', finalizada: 'fin',
  no_presentado: 'mal', rechazada: 'mal', cancelada: 'mal', caducada: 'mal',
};

export type BotonAccion = {
  accion: AccionEstancia;
  texto: string;
  principal: boolean; // botón relleno (avanza el ciclo) o de contorno
  destructiva?: boolean;
  // Pregunta antes de las irreversibles.
  confirmar?: { titulo: string; texto: string; boton: string };
};

// Cómo se pinta cada acción (textos de la web).
export const ACCIONES_ESTANCIA: Record<AccionEstancia, Omit<BotonAccion, 'accion'>> = porIdioma(() => ({
  aceptar: { texto: t('Aceptar'), principal: true },
  confirmar: { texto: t('Confirmar estancia'), principal: true },
  registrar_llegada: { texto: t('Registrar llegada'), principal: true },
  registrar_salida: {
    texto: t('Registrar salida'), principal: false,
    confirmar: {
      titulo: t('Registrar salida'), boton: t('Registrar salida'),
      texto: t('¿Registrar la salida? La estancia se dará por terminada y se liberarán las noches que queden.'),
    },
  },
  rechazar: {
    texto: t('Rechazar'), principal: false, destructiva: true,
    confirmar: { titulo: t('Rechazar solicitud'), boton: t('Rechazar'), texto: t('¿Rechazar esta solicitud? No se puede deshacer.') },
  },
  marcar_no_presentado: {
    texto: t('No se presentó'), principal: false, destructiva: true,
    confirmar: {
      titulo: t('No se presentó'), boton: t('Marcar'),
      texto: t('¿Marcar que el huésped no se presentó? La estancia se cerrará y no se podrá deshacer.'),
    },
  },
  cancelar: {
    texto: t('Cancelar estancia'), principal: false, destructiva: true,
    confirmar: { titulo: t('Cancelar estancia'), boton: t('Cancelar estancia'), texto: t('¿Cancelar esta estancia? No se puede deshacer.') },
  },
}));

const ORDEN = Object.keys(ACCIONES_ESTANCIA) as AccionEstancia[];

// Botones de una estancia: las `acciones` que manda la API, en orden fijo (primero las que avanzan
// el ciclo) y sin las que la app no conoce.
export function accionesVisibles(estancia: { acciones?: unknown } | null | undefined): BotonAccion[] {
  const acciones = Array.isArray(estancia?.acciones) ? estancia.acciones : [];
  return ORDEN.filter((a) => acciones.includes(a)).map((accion) => ({ accion, ...ACCIONES_ESTANCIA[accion] }));
}

// Pestaña desde la ruta (?rol=host|guest, como los enlaces de los correos de F3.05). Por defecto,
// huésped.
export const rolDeParametro = (valor: string | string[] | null | undefined): RolEstancia =>
  ((Array.isArray(valor) ? valor[0] : valor) === 'host' ? 'host' : 'guest');

// Frase bajo la estancia que explica en qué punto está y qué toca hacer.
export function explicacionEstado(estancia: { status?: string } | null | undefined, rol: RolEstancia): string {
  const huesped = rol === 'guest';
  switch (estancia?.status) {
    case 'pendiente': return huesped
      ? t('Esperando la respuesta del anfitrión. Si no responde en 72 horas, la solicitud caduca.')
      : t('Responde a la solicitud: si no lo haces en 72 horas, caduca.');
    case 'aceptada': return huesped
      ? t('El anfitrión ha aceptado. Confirma la estancia para recibir la dirección y las instrucciones de llegada.')
      : t('Has aceptado. Falta que el huésped confirme la estancia.');
    case 'confirmada': return t('Estancia confirmada. El día de llegada, registradla al llegar.');
    case 'en_curso': return t('Estancia en curso. Registrad la salida al terminar (si nadie lo hace, se cierra sola al día siguiente).');
    case 'finalizada': return t('Estancia terminada.');
    case 'no_presentado': return huesped ? t('El anfitrión indicó que no te presentaste.') : t('Marcaste que el huésped no se presentó.');
    case 'rechazada': return huesped ? t('El anfitrión no pudo aceptar esta solicitud.') : t('Rechazaste esta solicitud.');
    case 'cancelada': return t('Estancia cancelada.');
    case 'caducada': return t('La solicitud caducó sin respuesta del anfitrión.');
    default: return '';
  }
}

// Aviso tras una acción correcta (lo nuevo que pasa).
export const AVISO_TRAS_ACCION: Partial<Record<AccionEstancia, string>> = porIdioma(() => ({
  aceptar: t('Solicitud aceptada. El huésped tiene que confirmarla.'),
  confirmar: t('Estancia confirmada. Ya tienes la dirección y las instrucciones de llegada.'),
  registrar_llegada: t('Llegada registrada. ¡Buena estancia!'),
  registrar_salida: t('Salida registrada: la estancia ha terminado.'),
}));

const texto = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const coordenada = (n: unknown, max: number): n is number => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= max;

export type DatosLlegada = { direccion: string; instrucciones: string; punto: { lat: number; lng: number } | null };

// `arrival` de la estancia (F3.03, null si no se puede ver) → lo que hay que enseñar, o null.
export function llegadaVisible(arrival: Partial<LlegadaEstancia> | null | undefined): DatosLlegada | null {
  if (!arrival) return null;
  const p = arrival.exactLocation;
  const punto = p && coordenada(p.lat, 90) && coordenada(p.lng, 180) ? { lat: p.lat, lng: p.lng } : null;
  const datos = { direccion: texto(arrival.address), instrucciones: texto(arrival.arrivalInstructions), punto };
  return datos.direccion || datos.instrucciones || punto ? datos : null;
}

const ACTIVAS: readonly string[] = ['pendiente', 'aceptada', 'confirmada', 'en_curso'];

// Qué enseñar sobre la llegada en una estancia (como la web):
//   'datos'           → el huésped puede verla (confirmada / en curso) y hay datos.
//   'sin_datos'       → el huésped puede verla pero el anfitrión no ha puesto nada.
//   'al_confirmar'    → huésped en aceptada: aparecerá al confirmar.
//   'falta_direccion' → anfitrión de una estancia activa sin dirección ni instrucciones.
//   null              → nada.
export type AvisoLlegada = 'datos' | 'sin_datos' | 'al_confirmar' | 'falta_direccion' | null;
export function avisoLlegada(
  estancia: { status?: string; arrival?: Partial<LlegadaEstancia> | null } | null | undefined,
  rol: RolEstancia,
): AvisoLlegada {
  if (!estancia) return null;
  if (rol === 'guest') {
    if (estancia.arrival) return llegadaVisible(estancia.arrival) ? 'datos' : 'sin_datos';
    return estancia.status === 'aceptada' ? 'al_confirmar' : null;
  }
  if (!ACTIVAS.includes(estancia.status ?? '') || !estancia.arrival) return null;
  const datos = llegadaVisible(estancia.arrival);
  return datos?.direccion || datos?.instrucciones ? null : 'falta_direccion';
}

// Enlace para abrir el punto exacto en la app de mapas del teléfono (Android: geo:, que abre la
// app elegida; iOS: Apple Maps), o en OpenStreetMap si no hay plataforma.
export function enlaceMapa(p: { lat: number; lng: number }, plataforma?: string): string {
  if (plataforma === 'android') return `geo:${p.lat},${p.lng}?q=${p.lat},${p.lng}`;
  if (plataforma === 'ios') return `https://maps.apple.com/?ll=${p.lat},${p.lng}&q=${p.lat},${p.lng}`;
  return `https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lng}#map=18/${p.lat}/${p.lng}`;
}

// Tras un 409 al actuar (otra persona o el sistema la cambió, fuera de plazo, fechas ocupadas…)
// la estancia que vemos está desfasada: hay que recargar la lista para ver su estado y acciones.
export const debeRecargar = (error: unknown): boolean => (error as { status?: number } | null)?.status === 409;

const MENSAJES_ERROR: Record<string, string> = porIdioma(() => ({
  ESTANCIA_CAMBIADA: t('La estancia ha cambiado mientras tanto. Te mostramos su estado actual.'),
  ESTADO_INCOMPATIBLE: t('La estancia ya no está en ese estado. Te mostramos su estado actual.'),
  CALENDARIO_OCUPADO: t('El calendario del alojamiento está ocupado ahora mismo. Inténtalo de nuevo en unos segundos.'),
  FECHAS_NO_DISPONIBLES: t('Esas fechas ya no están libres en el alojamiento, así que no se puede confirmar. Habla con el anfitrión.'),
}));

// Mensaje para el error de una acción (por `code` de la API; si no, el texto de la API).
export function mensajeErrorAccion(error: unknown): string {
  const e = error as { code?: string; message?: string } | null | undefined;
  return (e?.code && MENSAJES_ERROR[e.code]) || e?.message || t('No se pudo completar la acción.');
}

// ---- Listas ----

const FINALES: readonly string[] = ['finalizada', 'no_presentado', 'rechazada', 'cancelada', 'caducada'];
const dia = (iso: unknown): string => (typeof iso === 'string' ? iso.slice(0, 10) : '');

// Separa en «Próximas y en curso» (estados que aún cambian, la llegada más cercana primero) y
// «Anteriores» (estados finales, la más reciente primero; la API ya las manda así).
export function separarEstancias<T extends Pick<EstanciaConDatos, 'status' | 'checkIn'>>(
  estancias: readonly T[] | null | undefined,
): { activas: T[]; anteriores: T[] } {
  const lista = Array.isArray(estancias) ? estancias : [];
  const activas = lista.filter((s) => !FINALES.includes(s.status)).sort((a, b) => (dia(a.checkIn) < dia(b.checkIn) ? -1 : 1));
  const anteriores = lista.filter((s) => FINALES.includes(s.status)).sort((a, b) => (dia(a.checkIn) < dia(b.checkIn) ? 1 : -1));
  return { activas, anteriores };
}

// ---- Fechas ----

// Hermes no tiene Intl completo: meses del idioma activo (src/i18n).
const DIA = /^\d{4}-\d{2}-\d{2}$/;
const fechaDia = (d: string) => `${Number(d.slice(8, 10))} ${mesCorto(Number(d.slice(5, 7)) - 1)} ${d.slice(0, 4)}`;
const msDia = (d: string) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)));

export const nochesEstancia = (s: { checkIn?: string; checkOut?: string }): number => {
  const a = dia(s.checkIn);
  const b = dia(s.checkOut);
  return DIA.test(a) && DIA.test(b) ? Math.max(0, Math.round((msDia(b) - msDia(a)) / 86400000)) : 0;
};

// «12 dic 2026 → 15 dic 2026 · 3 noches · 2 huéspedes». Los días de la API son medianoche UTC.
export function textoFechasEstancia(s: { checkIn?: string; checkOut?: string; guests?: number }): string {
  const a = dia(s.checkIn);
  const b = dia(s.checkOut);
  if (!DIA.test(a) || !DIA.test(b)) return '';
  const n = nochesEstancia(s);
  const partes = [`${fechaDia(a)} → ${fechaDia(b)}`, tn(n, '1 noche', '{n} noches')];
  if (s.guests && s.guests > 0) partes.push(tn(s.guests, '1 huésped', '{n} huéspedes'));
  return partes.join(' · ');
}

// Momento de un paso (hora del teléfono): «5 dic 2026, 14:05».
export function fechaHoraPaso(iso: string | undefined | null): string {
  if (!iso) return '';
  const f = new Date(iso);
  if (Number.isNaN(f.getTime())) return '';
  const h = `${String(f.getHours()).padStart(2, '0')}:${String(f.getMinutes()).padStart(2, '0')}`;
  return `${f.getDate()} ${mesCorto(f.getMonth())} ${f.getFullYear()}, ${h}`;
}

export type PasoEstancia = { texto: string; fecha: string };

type ConPasos = Partial<Pick<EstanciaConDatos,
  'status' | 'createdAt' | 'respondedAt' | 'confirmedAt' | 'checkedInAt' | 'checkedOutAt' | 'noShowAt' | 'cancelledAt'
  | 'expiredAt' | 'autoFinishedAt' | 'cancelledBy' | 'guest' | 'host'>>;

const idDe = (v: unknown): string => {
  if (v && typeof v === 'object' && '_id' in v) return String((v as { _id: unknown })._id);
  return typeof v === 'string' ? v : '';
};

// Historial de la estancia (fechas de cada paso que ya ha ocurrido), en el orden del ciclo de vida
// (no por fecha: así un dato raro no desordena la historia).
export function pasosEstancia(s: ConPasos | null | undefined, rol: RolEstancia): PasoEstancia[] {
  if (!s) return [];
  const pasos: [string, string | undefined][] = [[rol === 'guest' ? t('Solicitada') : t('Recibida'), s.createdAt]];
  if (s.respondedAt) pasos.push([s.status === 'rechazada' ? t('Rechazada') : t('Aceptada'), s.respondedAt]);
  pasos.push([t('Confirmada'), s.confirmedAt], [t('Llegada registrada'), s.checkedInAt], [t('Salida registrada'), s.checkedOutAt]);
  pasos.push([t('No presentado'), s.noShowAt]);
  if (s.cancelledAt) {
    const quien = idDe(s.cancelledBy);
    const cancelada = !quien ? t('Cancelada')
      : quien === idDe(s.guest) ? t('Cancelada por el huésped')
        : quien === idDe(s.host) ? t('Cancelada por el anfitrión') : t('Cancelada');
    pasos.push([cancelada, s.cancelledAt]);
  }
  pasos.push([t('Caducada'), s.expiredAt], [t('Finalizada automáticamente'), s.autoFinishedAt]);
  return pasos.map(([texto, iso]) => ({ texto, fecha: fechaHoraPaso(iso) })).filter((p) => p.fecha);
}

// Punto de entrada a las valoraciones (F3.10): ¿se puede valorar ya esta estancia?
export const puedeValorar = (s: { review?: { canReview?: boolean } | null } | null | undefined): boolean =>
  Boolean(s?.review?.canReview);
