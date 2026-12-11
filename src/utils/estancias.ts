import type { AccionEstancia, EstadoEstancia, EstanciaConDatos, LlegadaEstancia, RolEstancia } from '../types';

// «Mis estancias» (F3.09): qué botones pintar, textos por estado, datos de llegada y errores.
// Lógica pura (se prueba con `npm test`) con los mismos criterios y textos que la página de
// estancias de la web (F3.06, src/logica/estancias.js). Aquí no se importan valores de otros
// archivos (solo tipos).
//
// Las reglas de quién puede hacer qué y cuándo (TRANSICIONES de la API, F3.01) NO se copian: cada
// estancia de /stays trae `acciones` (lo que este usuario puede hacer HOY con PATCH) y aquí solo se
// decide cómo se pinta cada una.

// Nombre de cada estado (como ESTADOS de la web, src/logica/formato.js).
export const TEXTO_ESTADO: Record<EstadoEstancia, string> = {
  pendiente: 'Pendiente',
  aceptada: 'Aceptada',
  confirmada: 'Confirmada',
  en_curso: 'En curso',
  finalizada: 'Finalizada',
  no_presentado: 'No presentado',
  rechazada: 'Rechazada',
  cancelada: 'Cancelada',
  caducada: 'Caducada',
};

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
export const ACCIONES_ESTANCIA: Record<AccionEstancia, Omit<BotonAccion, 'accion'>> = {
  aceptar: { texto: 'Aceptar', principal: true },
  confirmar: { texto: 'Confirmar estancia', principal: true },
  registrar_llegada: { texto: 'Registrar llegada', principal: true },
  registrar_salida: {
    texto: 'Registrar salida', principal: false,
    confirmar: {
      titulo: 'Registrar salida', boton: 'Registrar salida',
      texto: '¿Registrar la salida? La estancia se dará por terminada y se liberarán las noches que queden.',
    },
  },
  rechazar: {
    texto: 'Rechazar', principal: false, destructiva: true,
    confirmar: { titulo: 'Rechazar solicitud', boton: 'Rechazar', texto: '¿Rechazar esta solicitud? No se puede deshacer.' },
  },
  marcar_no_presentado: {
    texto: 'No se presentó', principal: false, destructiva: true,
    confirmar: {
      titulo: 'No se presentó', boton: 'Marcar',
      texto: '¿Marcar que el huésped no se presentó? La estancia se cerrará y no se podrá deshacer.',
    },
  },
  cancelar: {
    texto: 'Cancelar estancia', principal: false, destructiva: true,
    confirmar: { titulo: 'Cancelar estancia', boton: 'Cancelar estancia', texto: '¿Cancelar esta estancia? No se puede deshacer.' },
  },
};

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
      ? 'Esperando la respuesta del anfitrión. Si no responde en 72 horas, la solicitud caduca.'
      : 'Responde a la solicitud: si no lo haces en 72 horas, caduca.';
    case 'aceptada': return huesped
      ? 'El anfitrión ha aceptado. Confirma la estancia para recibir la dirección y las instrucciones de llegada.'
      : 'Has aceptado. Falta que el huésped confirme la estancia.';
    case 'confirmada': return 'Estancia confirmada. El día de llegada, registradla al llegar.';
    case 'en_curso': return 'Estancia en curso. Registrad la salida al terminar (si nadie lo hace, se cierra sola al día siguiente).';
    case 'finalizada': return 'Estancia terminada.';
    case 'no_presentado': return huesped ? 'El anfitrión indicó que no te presentaste.' : 'Marcaste que el huésped no se presentó.';
    case 'rechazada': return huesped ? 'El anfitrión no pudo aceptar esta solicitud.' : 'Rechazaste esta solicitud.';
    case 'cancelada': return 'Estancia cancelada.';
    case 'caducada': return 'La solicitud caducó sin respuesta del anfitrión.';
    default: return '';
  }
}

// Aviso tras una acción correcta (lo nuevo que pasa).
export const AVISO_TRAS_ACCION: Partial<Record<AccionEstancia, string>> = {
  aceptar: 'Solicitud aceptada. El huésped tiene que confirmarla.',
  confirmar: 'Estancia confirmada. Ya tienes la dirección y las instrucciones de llegada.',
  registrar_llegada: 'Llegada registrada. ¡Buena estancia!',
  registrar_salida: 'Salida registrada: la estancia ha terminado.',
};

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

const MENSAJES_ERROR: Record<string, string> = {
  ESTANCIA_CAMBIADA: 'La estancia ha cambiado mientras tanto. Te mostramos su estado actual.',
  ESTADO_INCOMPATIBLE: 'La estancia ya no está en ese estado. Te mostramos su estado actual.',
  CALENDARIO_OCUPADO: 'El calendario del alojamiento está ocupado ahora mismo. Inténtalo de nuevo en unos segundos.',
  FECHAS_NO_DISPONIBLES: 'Esas fechas ya no están libres en el alojamiento, así que no se puede confirmar. Habla con el anfitrión.',
};

// Mensaje para el error de una acción (por `code` de la API; si no, el texto de la API).
export function mensajeErrorAccion(error: unknown): string {
  const e = error as { code?: string; message?: string } | null | undefined;
  return (e?.code && MENSAJES_ERROR[e.code]) || e?.message || 'No se pudo completar la acción.';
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

// Hermes no tiene Intl completo: meses fijos.
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];
const DIA = /^\d{4}-\d{2}-\d{2}$/;
const fechaDia = (d: string) => `${Number(d.slice(8, 10))} ${MESES[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;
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
  const partes = [`${fechaDia(a)} → ${fechaDia(b)}`, n === 1 ? '1 noche' : `${n} noches`];
  if (s.guests && s.guests > 0) partes.push(`${s.guests} huésped${s.guests === 1 ? '' : 'es'}`);
  return partes.join(' · ');
}

// Momento de un paso (hora del teléfono): «5 dic 2026, 14:05».
export function fechaHoraPaso(iso: string | undefined | null): string {
  if (!iso) return '';
  const f = new Date(iso);
  if (Number.isNaN(f.getTime())) return '';
  const h = `${String(f.getHours()).padStart(2, '0')}:${String(f.getMinutes()).padStart(2, '0')}`;
  return `${f.getDate()} ${MESES[f.getMonth()]} ${f.getFullYear()}, ${h}`;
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
  const pasos: [string, string | undefined][] = [[rol === 'guest' ? 'Solicitada' : 'Recibida', s.createdAt]];
  if (s.respondedAt) pasos.push([s.status === 'rechazada' ? 'Rechazada' : 'Aceptada', s.respondedAt]);
  pasos.push(['Confirmada', s.confirmedAt], ['Llegada registrada', s.checkedInAt], ['Salida registrada', s.checkedOutAt]);
  pasos.push(['No presentado', s.noShowAt]);
  if (s.cancelledAt) {
    const quien = idDe(s.cancelledBy);
    const por = !quien ? '' : quien === idDe(s.guest) ? ' por el huésped' : quien === idDe(s.host) ? ' por el anfitrión' : '';
    pasos.push([`Cancelada${por}`, s.cancelledAt]);
  }
  pasos.push(['Caducada', s.expiredAt], ['Finalizada automáticamente', s.autoFinishedAt]);
  return pasos.map(([t, iso]) => ({ texto: t, fecha: fechaHoraPaso(iso) })).filter((p) => p.fecha);
}

// Punto de entrada a las valoraciones (F3.10): ¿se puede valorar ya esta estancia?
export const puedeValorar = (s: { review?: { canReview?: boolean } | null } | null | undefined): boolean =>
  Boolean(s?.review?.canReview);
