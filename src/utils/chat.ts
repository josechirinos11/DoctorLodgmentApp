// Chat entre médicos (F6.09), como `src/logica/chat.js` de la web (F6.07): fusión de mensajes, no
// leídos, «leído», textos y validación. Lógica pura, sin React Native: se prueba con `npm test` en
// Node. Textos con t() (F9.11), los mismos que la web.
import { mesCorto, t, tn } from '../i18n';
// API: ROUTES_DESCRIPTION secciones 8, 9 (F6.01) y 33 (tiempo real, F6.02).
import type { Conversacion, EventoLeido, Mensaje, UltimoMensaje } from '../types';

export const MAX_MENSAJE = 2000; // caracteres (MAX_CONTENIDO de la API)
export const AVISO_LONGITUD = 1800; // a partir de aquí se muestra el contador
export const LIMITE_HILO = 30; // mensajes por tramo (por defecto de la API)
// Sondeo de respaldo (solo con la pantalla visible y la app en primer plano): rápido si el socket
// no está conectado, lento si lo está (los eventos perdidos no se reenvían).
export const SONDEO_SIN_CONEXION = 10000;
export const SONDEO_CON_CONEXION = 60000;
export const SONDEO_NO_LEIDOS = 30000; // total de la pestaña, solo sin conexión

type ConId = { _id?: unknown } | string | null | undefined;
export const idDe = (v: ConId | unknown): string =>
  v && typeof v === 'object' ? String((v as { _id?: unknown })._id ?? '') : v == null ? '' : String(v);

const instante = (m: { createdAt?: string }) => new Date(m.createdAt ?? '').getTime() || 0;

// Une dos listas de mensajes sin repetir (por _id; gana la versión nueva) y en orden cronológico.
// El emisor recibe también su propio mensaje por el socket: así no sale dos veces. «Leído» nunca
// vuelve atrás: la respuesta del envío (readAt null) puede llegar después del chat:leido.
export function unirMensajes(actuales: readonly Mensaje[] = [], nuevos: readonly Mensaje[] = []): Mensaje[] {
  const porId = new Map<string, Mensaje>();
  for (const m of actuales ?? []) porId.set(idDe(m), m);
  for (const m of nuevos ?? []) {
    const previo = porId.get(idDe(m));
    porId.set(idDe(m), { ...previo, ...m, readAt: m.readAt ?? previo?.readAt ?? null });
  }
  return [...porId.values()].sort((a, b) => instante(a) - instante(b) || (idDe(a) < idDe(b) ? -1 : idDe(a) > idDe(b) ? 1 : 0));
}

// Si llegan menos de `limite`, no hay más antiguos.
export const hayMasAnteriores = (recibidos: readonly unknown[] | null | undefined, limite = LIMITE_HILO) =>
  (recibidos?.length ?? 0) >= limite;

// ¿El mensaje es de la conversación entre `yo` y `otro`?
export function esDelHilo(m: Pick<Mensaje, 'sender' | 'receiver'> | null | undefined, yo: string, otro: string): boolean {
  const de = idDe(m?.sender);
  const para = idDe(m?.receiver);
  return (de === yo && para === otro) || (de === otro && para === yo);
}

// ¿Hay mensajes de `otro` sin leer?
export const sinLeerDe = (mensajes: readonly Mensaje[] | null | undefined, otro: string) =>
  (mensajes ?? []).some((m) => idDe(m.sender) === otro && !m.readAt);

// Evento chat:leido (o respuesta de marcar): `lector` leyó lo que le envió `otro` hasta `readAt`
// (lo que llegó después de marcar sigue sin leer). Devuelve la misma lista si no cambia nada.
export function conLeido<T extends readonly Mensaje[] | null | undefined>(mensajes: T, { lector, otro, readAt }: EventoLeido): T {
  if (!mensajes) return mensajes;
  const hasta = readAt ? new Date(readAt).getTime() : Infinity;
  let cambia = false;
  const lista = mensajes.map((m) => {
    if (m.readAt || idDe(m.sender) !== idDe(otro) || idDe(m.receiver) !== idDe(lector) || instante(m) > hasta) return m;
    cambia = true;
    return { ...m, readAt: readAt ?? new Date().toISOString() };
  });
  return (cambia ? lista : mensajes) as T;
}

// Resumen del último mensaje con la forma de GET /chat.
export const ultimoDe = (m: Mensaje, yo: string): UltimoMensaje => ({
  _id: m._id,
  content: m.content ?? '',
  image: Boolean(m.image),
  createdAt: m.createdAt,
  mio: idDe(m.sender) === yo,
  leido: Boolean(m.readAt),
});

// Mensaje nuevo (enviado o recibido) en la lista de conversaciones: sube la conversación arriba con
// su último mensaje y, si es para mí y no la estoy viendo, suma un no leído. Devuelve null si la
// conversación no está en la lista (hay que pedirla de nuevo: no tenemos los datos del usuario).
export function conMensajeEnConversaciones(
  convs: readonly Conversacion[] | null | undefined,
  mensaje: Mensaje,
  yo: string,
  { viendo = false }: { viendo?: boolean } = {},
): Conversacion[] | null {
  if (!convs) return null;
  const mio = idDe(mensaje.sender) === yo;
  const otro = mio ? idDe(mensaje.receiver) : idDe(mensaje.sender);
  const i = convs.findIndex((c) => idDe(c.usuario) === otro);
  if (i < 0) return null;
  const conv = convs[i];
  const ultimo = conv.ultimoMensaje;
  // Ya contado (respuesta del envío + socket) o llegó tarde (no es el último): la misma lista.
  if (ultimo && (idDe(ultimo) === idDe(mensaje) || instante(ultimo) > instante(mensaje))) return convs as Conversacion[];
  const nueva: Conversacion = {
    ...conv,
    ultimoMensaje: ultimoDe(mensaje, yo),
    noLeidos: !mio && !viendo && !mensaje.readAt ? (conv.noLeidos ?? 0) + 1 : conv.noLeidos ?? 0,
  };
  return [nueva, ...convs.slice(0, i), ...convs.slice(i + 1)];
}

// chat:leido en la lista: si el lector soy yo, esa conversación queda sin no leídos; si es el otro,
// mi último mensaje pasa a «leído».
export function conLeidoEnConversaciones<T extends readonly Conversacion[] | null | undefined>(
  convs: T,
  { lector, otro }: Pick<EventoLeido, 'lector' | 'otro'>,
  yo: string,
): T {
  if (!convs) return convs;
  const deLector = idDe(lector);
  const deOtro = idDe(otro);
  let cambia = false;
  const lista = convs.map((c) => {
    const con = idDe(c.usuario);
    if (deLector === yo && con === deOtro && c.noLeidos) {
      cambia = true;
      return { ...c, noLeidos: 0 };
    }
    if (deOtro === yo && con === deLector && c.ultimoMensaje?.mio && !c.ultimoMensaje.leido) {
      cambia = true;
      return { ...c, ultimoMensaje: { ...c.ultimoMensaje, leido: true } };
    }
    return c;
  });
  return (cambia ? lista : convs) as T;
}

// Globo: nunca más de «99+». La pestaña no lleva globo con 0.
export const textoGlobo = (n: number) => (n > 99 ? '99+' : String(n));
export const globoPestana = (n: number | null | undefined): string | undefined => (n && n > 0 ? textoGlobo(n) : undefined);
export const etiquetaNoLeidos = (n: number) => tn(n, '1 mensaje sin leer', '{n} mensajes sin leer');

// Texto del último mensaje en la lista de conversaciones.
export function textoUltimoMensaje(ultimo: UltimoMensaje | null | undefined): string {
  if (!ultimo) return '';
  const cuerpo = (ultimo.content ?? '').replace(/\s+/g, ' ').trim() || (ultimo.image ? t('Foto') : '');
  return ultimo.mio ? t('Tú: {mensaje}', { mensaje: cuerpo }) : cuerpo;
}

// Hora en la lista: «14:05» hoy, «ayer», día de la semana esta semana y, si no, la fecha (sin Intl:
// Hermes no lo tiene completo). Hora local.
// Día de la semana abreviado (getDay(): 0 = domingo).
const diaAbreviado = (getDay: number) => {
  switch (getDay) {
    case 1: return t('lun');
    case 2: return t('mar');
    case 3: return t('mié');
    case 4: return t('jue');
    case 5: return t('vie');
    case 6: return t('sáb');
    default: return t('dom');
  }
};
const dosCifras = (n: number) => String(n).padStart(2, '0');
const horaMinutos = (d: Date) => `${dosCifras(d.getHours())}:${dosCifras(d.getMinutes())}`;
const inicioDia = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const diasEntre = (d: Date, ahora: Date) => Math.round((inicioDia(ahora) - inicioDia(d)) / 86400000);
const fechaCorta = (d: Date, ahora: Date) =>
  `${d.getDate()} ${mesCorto(d.getMonth())}${d.getFullYear() === ahora.getFullYear() ? '' : ` ${d.getFullYear()}`}`;

export function horaConversacion(iso: string | null | undefined, ahora: Date = new Date()): string {
  const d = new Date(iso ?? '');
  if (Number.isNaN(d.getTime())) return '';
  const dias = diasEntre(d, ahora);
  if (dias <= 0) return horaMinutos(d);
  if (dias === 1) return t('ayer');
  if (dias < 7) return diaAbreviado(d.getDay());
  return fechaCorta(d, ahora);
}

// Hora en cada burbuja: «14:05» hoy y, si no, con el día delante («ayer 14:05», «3 dic 14:05»).
export function horaMensaje(iso: string | null | undefined, ahora: Date = new Date()): string {
  const d = new Date(iso ?? '');
  if (Number.isNaN(d.getTime())) return '';
  const dias = diasEntre(d, ahora);
  if (dias <= 0) return horaMinutos(d);
  if (dias === 1) return t('ayer {hora}', { hora: horaMinutos(d) });
  return `${fechaCorta(d, ahora)} ${horaMinutos(d)}`;
}

// Validación antes de enviar (la API recorta el texto y admite 2000 caracteres).
export function validarMensaje(texto: string | null | undefined, conImagen: boolean): string | null {
  const limpio = (texto ?? '').trim();
  if (!limpio && !conImagen) return t('Escribe un mensaje o adjunta una imagen.');
  if (limpio.length > MAX_MENSAJE) return t('El mensaje no puede superar los {max} caracteres.', { max: MAX_MENSAJE });
  return null;
}

// Contador solo cerca del límite.
export const textoContador = (texto: string | null | undefined): string =>
  (texto ?? '').length >= AVISO_LONGITUD ? `${(texto ?? '').length} / ${MAX_MENSAJE}` : '';

// Errores del chat por code (F6.01).
type ErrorConCodigo = { name?: string; message?: string; status?: number; code?: string };
export function mensajeErrorChat(error: unknown): string {
  const e = (error ?? {}) as ErrorConCodigo;
  switch (e.code) {
    case 'MENSAJE_LARGO': return t('El mensaje no puede superar los {max} caracteres.', { max: MAX_MENSAJE });
    case 'MENSAJE_VACIO': return t('Escribe un mensaje o adjunta una imagen.');
    case 'CHAT_CONSIGO_MISMO': return t('No puedes enviarte mensajes a ti mismo.');
    case 'USUARIO_INVALIDO': return t('Esta conversación no existe.');
    case 'EMAIL_NO_VERIFICADO': return t('Confirma tu email para poder enviar mensajes.');
    case 'CURSOR_INVALIDO':
    case 'LIMITE_INVALIDO': return t('No se pudieron cargar los mensajes anteriores. Inténtalo de nuevo.');
    default: break;
  }
  if (e.status === 404) return t('Este usuario no existe o ya no está disponible.');
  if (e.status === 413) return t('La imagen pesa demasiado. Elige otra.');
  if (e.status === 429 && !e.code) return t('Demasiadas peticiones seguidas. Espera un momento e inténtalo de nuevo.');
  return (e.name === 'ErrorApi' && e.message) || t('No se pudo completar la acción.');
}

// ── Enlaces (F6.10 push de chat, deep links) ──────────────────────────────────────────────────
// El hilo con un usuario es `/mensajes/<id>` (deep link doctorlodgment://mensajes/<id>).
const ID_VALIDO = /^[a-f\d]{24}$/i;
export const esIdUsuario = (id: unknown): id is string => typeof id === 'string' && ID_VALIDO.test(id);
export const rutaConversacion = (usuarioId: string) => `/mensajes/${encodeURIComponent(usuarioId)}`;

// Push de chat (F6.06 API → F6.10 app): `data = { tipo: 'chat', usuario: <id del emisor> }` abre el
// hilo con ese usuario. Devuelve la ruta, o null si no es un push de chat válido.
export function rutaPushChat(data: unknown): string | null {
  if (!data || typeof data !== 'object') return null;
  const { tipo, usuario } = data as { tipo?: unknown; usuario?: unknown };
  return tipo === 'chat' && esIdUsuario(usuario) ? rutaConversacion(usuario) : null;
}
