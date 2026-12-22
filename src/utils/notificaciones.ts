// Centro de notificaciones y preferencias de aviso en la app (F6.11), con los mismos textos y
// criterios que `src/logica/notificaciones.js` de la web (F6.08). Lógica pura, sin React Native: se
// prueba con `npm test` en Node. Textos con t() (F9.11), las mismas claves que la web. El destino de cada tipo está en
// `rutaDeNotificacion` de utils/push.ts (único sitio con las rutas, compartido con el push).
// API: ROUTES_DESCRIPTION secciones 34 (notificaciones), 36 (preferencias) y 33 (tiempo real).
import type {
  AvisoCatalogo, CambioPreferencias, CanalAviso, EventoNotificacionLeida, Notificacion, RespuestaPreferencias,
} from '../types';
import { mesCorto, porIdioma, t, tn } from '../i18n';

export const POR_PAGINA = 20; // de la API
// Sondeo de respaldo del total (solo sin conexión en tiempo real y con la app en primer plano).
export const SONDEO_NOTIFICACIONES = 30000;

export const etiquetaNotificaciones = (n: number) => tn(n, '1 notificación sin leer', '{n} notificaciones sin leer');

type ConId = { _id?: unknown } | string | null | undefined;
const idDe = (v: ConId): string =>
  v && typeof v === 'object' ? String(v._id ?? '') : v == null ? '' : String(v);

type ConNombre = { name?: string | null; lastName?: string | null } | null | undefined;
const nombre = (u: ConNombre) => [u?.name, u?.lastName].map((p) => (p ?? '').trim()).filter(Boolean).join(' ');

// Fechas sin Intl (Hermes no lo tiene completo). Las de estancia son días (UTC).
const dosCifras = (n: number) => String(n).padStart(2, '0');
function diaUtc(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : `${d.getUTCDate()} ${mesCorto(d.getUTCMonth())} ${d.getUTCFullYear()}`;
}
export function rangoDias(desde?: string | null, hasta?: string | null): string {
  const a = desde ? diaUtc(desde) : '';
  const b = hasta ? diaUtc(hasta) : '';
  return a && b ? `${a} – ${b}` : '';
}

// Cuándo llegó: «ahora», «hace 5 min», «14:05» hoy, «ayer» y si no la fecha (hora local).
export function momentoNotificacion(iso: string | null | undefined, ahora: Date = new Date()): string {
  const d = new Date(iso ?? '');
  if (Number.isNaN(d.getTime())) return '';
  const ms = ahora.getTime() - d.getTime();
  if (ms < 60000) return t('ahora');
  if (ms < 3600000) return t('hace {n} min', { n: Math.floor(ms / 60000) });
  const inicio = (f: Date) => new Date(f.getFullYear(), f.getMonth(), f.getDate()).getTime();
  const dias = Math.round((inicio(ahora) - inicio(d)) / 86400000);
  if (dias <= 0) return `${dosCifras(d.getHours())}:${dosCifras(d.getMinutes())}`;
  if (dias === 1) return t('ayer');
  return `${d.getDate()} ${mesCorto(d.getMonth())}${d.getFullYear() === ahora.getFullYear() ? '' : ` ${d.getFullYear()}`}`;
}

type NotificacionParcial = Pick<Notificacion, 'type'> & Partial<Pick<Notificacion, 'actor' | 'data'>>;

const quien = (n: NotificacionParcial) => (n.actor ? nombre(n.actor) || t('Un médico') : t('Alguien'));
const titulo = (n: NotificacionParcial, defecto: string) => (n.data?.title ? `«${n.data.title}»` : defecto);

// Texto principal y detalle (segunda línea) de cada tipo. `actor` puede ser null (sistema,
// administración o usuario borrado).
export function textoNotificacion(n: NotificacionParcial | null | undefined): { texto: string; detalle: string } {
  if (!n) return { texto: t('Tienes una notificación nueva'), detalle: '' };
  const d = n.data ?? {};
  const alojamiento = titulo(n, t('tu alojamiento'));
  const fechas = rangoDias(d.checkIn, d.checkOut);
  const motivo = d.motivo ? t('Motivo: {motivo}', { motivo: d.motivo }) : '';
  switch (n.type) {
    case 'estancia_solicitada': return { texto: t('{quien} ha solicitado una estancia en {alojamiento}', { quien: quien(n), alojamiento }), detalle: fechas };
    case 'estancia_aceptada': return { texto: t('{quien} ha aceptado tu solicitud en {alojamiento}', { quien: quien(n), alojamiento }), detalle: fechas };
    case 'estancia_rechazada': return { texto: t('{quien} ha rechazado tu solicitud en {alojamiento}', { quien: quien(n), alojamiento }), detalle: fechas };
    case 'estancia_confirmada': return { texto: t('{quien} ha confirmado la estancia en {alojamiento}', { quien: quien(n), alojamiento }), detalle: fechas };
    case 'estancia_cancelada': return {
      // F8.04: la otra parte borró su cuenta (actor null, data.cuentaBorrada).
      texto: n.actor ? t('{quien} ha cancelado la estancia en {alojamiento}', { quien: quien(n), alojamiento })
        : d.cuentaBorrada ? t('La otra persona borró su cuenta: se ha cancelado la estancia en {alojamiento}', { alojamiento })
          : t('Se ha cancelado la estancia en {alojamiento}', { alojamiento }),
      detalle: fechas,
    };
    case 'estancia_caducada': return { texto: t('La solicitud de estancia en {alojamiento} ha caducado sin respuesta', { alojamiento }), detalle: fechas };
    case 'estancia_no_presentado': return { texto: t('{quien} ha marcado que no te presentaste en {alojamiento}', { quien: quien(n), alojamiento }), detalle: fechas };
    case 'estancia_finalizada': return { texto: t('Ha terminado la estancia en {alojamiento}: ya puedes valorarla', { alojamiento }), detalle: fechas };
    case 'verificacion_aprobada': return { texto: t('Tu colegiación está verificada: ya puedes usar toda la plataforma'), detalle: '' };
    case 'verificacion_rechazada': return { texto: t('Tu solicitud de verificación ha sido rechazada'), detalle: motivo };
    case 'nuevo_seguidor': return { texto: t('{quien} ha empezado a seguirte', { quien: quien(n) }), detalle: '' };
    case 'me_gusta': return { texto: t('A {quien} le gusta tu publicación', { quien: quien(n) }), detalle: d.extracto ?? '' };
    case 'comentario': return { texto: t('{quien} ha comentado tu publicación', { quien: quien(n) }), detalle: d.extracto ?? '' };
    case 'evento_aprobado': return { texto: t('Tu evento {evento} ya está publicado', { evento: titulo(n, t('propuesto')) }), detalle: '' };
    case 'evento_rechazado': return {
      texto: d.title ? t('Tu propuesta de evento {evento} ha sido rechazada', { evento: titulo(n, '') }) : t('Tu propuesta de evento ha sido rechazada'),
      detalle: motivo,
    };
    case 'evento_cancelado': return { texto: t('Se ha cancelado el evento {evento}', { evento: titulo(n, t('al que ibas')) }), detalle: motivo };
    // F7.04/F7.09: neutra, igual sea cual sea la decisión (nunca se dice qué se hizo con lo denunciado).
    case 'denuncia_revisada': return { texto: t('Hemos revisado tu denuncia'), detalle: t('Gracias por ayudarnos a cuidar la comunidad.') };
    default: return { texto: t('Tienes una notificación nueva'), detalle: '' };
  }
}

// Icono de Ionicons de cada tipo (solo, si no hay actor, o como insignia sobre su foto).
export type IconoNotificacion =
  | 'star-outline' | 'calendar-outline' | 'shield-checkmark-outline' | 'megaphone-outline' | 'person-add-outline'
  | 'heart-outline' | 'chatbubble-outline' | 'flag-outline' | 'notifications-outline';
export function iconoNotificacion(tipo = ''): IconoNotificacion {
  if (tipo === 'estancia_finalizada') return 'star-outline';
  if (tipo.startsWith('estancia_')) return 'calendar-outline';
  if (tipo.startsWith('verificacion_')) return 'shield-checkmark-outline';
  if (tipo.startsWith('evento_')) return 'megaphone-outline';
  if (tipo === 'nuevo_seguidor') return 'person-add-outline';
  if (tipo === 'me_gusta') return 'heart-outline';
  if (tipo === 'comentario') return 'chatbubble-outline';
  if (tipo === 'denuncia_revisada') return 'flag-outline';
  return 'notifications-outline';
}

export const sinLeer = (n: Pick<Notificacion, 'readAt' | 'read'> | null | undefined) => Boolean(n) && !n?.readAt && !n?.read;

const instante = (n: { createdAt?: string }) => new Date(n?.createdAt ?? '').getTime() || 0;

// Une dos listas sin repetir (por _id; gana la versión nueva salvo que vuelva a «sin leer») y con
// las últimas primero. Sirve para la nueva del socket y para las páginas siguientes.
export function unirNotificaciones(actuales: readonly Notificacion[] = [], nuevas: readonly Notificacion[] = []): Notificacion[] {
  const porId = new Map<string, Notificacion>();
  for (const n of actuales ?? []) porId.set(idDe(n), n);
  for (const n of nuevas ?? []) {
    if (!n || !idDe(n)) continue;
    const previa = porId.get(idDe(n));
    const readAt = n.readAt ?? previa?.readAt ?? null;
    porId.set(idDe(n), { ...previa, ...n, readAt, read: readAt != null });
  }
  return [...porId.values()].sort((a, b) => instante(b) - instante(a) || (idDe(a) < idDe(b) ? 1 : idDe(a) > idDe(b) ? -1 : 0));
}

// Evento notificacion:leida (o respuesta de marcar): ids = null → todas. Devuelve la misma lista
// si no cambia nada.
export function conLeidas<T extends readonly Notificacion[] | null | undefined>(
  lista: T,
  { ids = null, readAt = null }: Partial<EventoNotificacionLeida> = {},
  ahora: Date = new Date(),
): T {
  if (!lista) return lista;
  const marcar = ids == null ? null : new Set(ids.map(String));
  const fecha = readAt ?? ahora.toISOString();
  let cambia = false;
  const nueva = lista.map((n) => {
    if (n.readAt || (marcar && !marcar.has(idDe(n)))) return n;
    cambia = true;
    return { ...n, readAt: fecha, read: true };
  });
  return (cambia ? nueva : lista) as T;
}

// Total tras el evento notificacion:leida: su `noLeidas` si viene; si no, null (hay que pedirlo).
export const noLeidasDeEvento = (e: Partial<EventoNotificacionLeida> | null | undefined): number | null =>
  Number.isInteger(e?.noLeidas) && (e?.noLeidas as number) >= 0 ? (e?.noLeidas as number) : null;

// ── Preferencias (F6.06) ────────────────────────────────────────────────────────────────────
// Con porIdioma (F9.11): se usan como constantes y salen en el idioma activo.
export const CANALES: readonly { canal: CanalAviso; texto: string }[] = porIdioma(() => [
  { canal: 'push' as CanalAviso, texto: t('Móvil') },
  { canal: 'email' as CanalAviso, texto: t('Correo') },
]);

export const NOMBRES_GRUPO: Readonly<Record<string, string>> = porIdioma(() => ({
  chat: t('Mensajes'),
  estancias: t('Estancias'),
  social: t('Red profesional'),
  eventos: t('Eventos'),
  cuenta: t('Cuenta'),
}));

export const NOMBRES_AVISO: Readonly<Record<string, string>> = porIdioma(() => ({
  mensaje_chat: t('Mensajes nuevos del chat'),
  estancia_solicitada: t('Alguien solicita una estancia en tu alojamiento'),
  estancia_aceptada: t('El anfitrión acepta tu solicitud'),
  estancia_rechazada: t('El anfitrión rechaza tu solicitud'),
  estancia_confirmada: t('El huésped confirma la estancia'),
  estancia_cancelada: t('Se cancela una estancia'),
  estancia_caducada: t('Una solicitud caduca sin respuesta'),
  estancia_no_presentado: t('Se marca que el huésped no se presentó'),
  estancia_finalizada: t('Termina una estancia (para valorarla)'),
  recordatorio_valoracion: t('Recordatorio para valorar una estancia'),
  nuevo_seguidor: t('Alguien empieza a seguirte'),
  me_gusta: t('«Me gusta» en tus publicaciones'),
  comentario: t('Comentarios en tus publicaciones'),
  evento_aprobado: t('Se aprueba un evento que propusiste'),
  evento_rechazado: t('Se rechaza un evento que propusiste'),
  evento_cancelado: t('Se cancela un evento al que vas'),
  verificacion_aprobada: t('Tu colegiación queda verificada'),
  verificacion_rechazada: t('Se rechaza tu verificación'),
  denuncia_revisada: t('Revisamos una denuncia que enviaste'),
}));

const nombreAviso = (tipo: string) => (Object.prototype.hasOwnProperty.call(NOMBRES_AVISO, tipo) ? NOMBRES_AVISO[tipo] : tipo.replace(/_/g, ' '));
const nombreGrupo = (grupo: string) => (Object.prototype.hasOwnProperty.call(NOMBRES_GRUPO, grupo) ? NOMBRES_GRUPO[grupo] : grupo);

// 'si' | 'no' (interruptor), 'siempre' (obligatorio, fijo) o null (no sale por ese canal).
export type ValorCanal = 'si' | 'no' | 'siempre' | null;
export type FilaPreferencia = { tipo: string; texto: string; canales: Record<CanalAviso, ValorCanal> };
export type SeccionPreferencias = { grupo: string; titulo: string; filas: FilaPreferencia[] };

function valorCanal(a: AvisoCatalogo, canal: CanalAviso, prefs: RespuestaPreferencias['preferencias']): ValorCanal {
  if ((a.obligatorios ?? []).includes(canal)) return 'siempre';
  if (!(a.canales ?? []).includes(canal)) return null;
  const v = prefs?.[canal]?.[a.tipo];
  return (typeof v === 'boolean' ? v : a.porDefecto?.[canal] ?? true) ? 'si' : 'no';
}

// Respuesta de GET/PATCH /notifications/preferences → secciones para pintar, en el orden de `grupos`.
export function seccionesPreferencias(respuesta: RespuestaPreferencias | null | undefined): SeccionPreferencias[] {
  const catalogo = respuesta?.catalogo ?? [];
  const prefs = respuesta?.preferencias ?? {};
  const orden = [...(respuesta?.grupos ?? [])];
  for (const a of catalogo) if (!orden.includes(a.grupo)) orden.push(a.grupo);
  return orden.map((grupo) => ({
    grupo,
    titulo: nombreGrupo(grupo),
    filas: catalogo.filter((a) => a.grupo === grupo).map((a) => ({
      tipo: a.tipo,
      texto: nombreAviso(a.tipo),
      canales: { push: valorCanal(a, 'push', prefs), email: valorCanal(a, 'email', prefs) },
    })),
  })).filter((s) => s.filas.length > 0);
}

// Cambio optimista de una preferencia (misma forma que la respuesta de la API).
export function conPreferencia<T extends RespuestaPreferencias | null | undefined>(respuesta: T, canal: CanalAviso, tipo: string, valor: boolean): T {
  if (!respuesta) return respuesta;
  const prefs = respuesta.preferencias ?? {};
  return { ...respuesta, preferencias: { ...prefs, [canal]: { ...(prefs[canal] ?? {}), [tipo]: valor } } };
}

// Cuerpo del PATCH parcial.
export const cambioPreferencia = (canal: CanalAviso, tipo: string, valor: boolean): CambioPreferencias => ({ [canal]: { [tipo]: valor } });

type ConCodigo = { code?: unknown; message?: unknown };
export function mensajeErrorNotificaciones(error: unknown, porDefecto?: string): string {
  const e = (error && typeof error === 'object' ? error : {}) as ConCodigo;
  switch (e.code) {
    case 'NOTIFICACION_NO_ENCONTRADA': return t('Esta notificación ya no existe.');
    case 'PREFERENCIAS_INVALIDAS': return t('No se pudo guardar el cambio. Vuelve a abrir la pantalla e inténtalo de nuevo.');
    case 'PAGINA_INVALIDA':
    case 'PARAMETRO_INVALIDO': return t('No se pudieron cargar las notificaciones.');
    default: return typeof e.message === 'string' && e.message ? e.message : (porDefecto ?? t('No se pudo completar la acción.'));
  }
}
