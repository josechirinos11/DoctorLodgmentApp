// Notificaciones push en la app (F6.10). Lógica pura, sin React Native ni imports de valores: se
// prueba con `npm test` en Node. La parte nativa (expo-notifications) está en services/push.ts y
// context/PushContext.tsx.
//
// Qué manda la API (F6.05/F6.06) en `data` de cada push:
// - Notificación (F6.04): `{ notificacion: <id>, tipo, entidad: { kind, id }, datos }`.
// - Chat: `{ tipo: 'chat', usuario: <id del emisor> }` (no trae `notificacion`).
import { t } from '../i18n';

const ID_VALIDO = /^[a-f\d]{24}$/i;
const esId = (v: unknown): v is string => typeof v === 'string' && ID_VALIDO.test(v);
const objeto = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

// Pestaña de «Mis estancias» que interesa en cada aviso (como ROL_ESTANCIA de la web, F6.08).
export const ROL_ESTANCIA_PUSH: Readonly<Record<string, 'host' | 'guest'>> = {
  estancia_solicitada: 'host',
  estancia_confirmada: 'host',
  estancia_aceptada: 'guest',
  estancia_rechazada: 'guest',
  estancia_no_presentado: 'guest',
};

// Mismas rutas que `rutaConversacion` (utils/chat.ts), `rutaPublicacion` (home/navegacion.ts),
// `rutaEvento` (events/navegacion.ts) y el perfil público `/medico/<id>` (F1.17).
const ruta = (base: string, id: string) => `${base}/${encodeURIComponent(id)}`;

// Ruta de la app que abre un push al tocarlo, o null si no se sabe (entonces se abre la app sin más).
export function rutaDePush(data: unknown): string | null {
  const d = objeto(data);
  const tipo = typeof d.tipo === 'string' ? d.tipo : '';
  if (tipo === 'chat') return esId(d.usuario) ? ruta('/mensajes', d.usuario) : null;
  if (tipo.startsWith('verificacion_')) return '/verification';
  // F7.04/F7.09: la app no tiene pantalla de «mis denuncias»: el aviso solo abre la app.
  if (tipo === 'denuncia_revisada') return null;
  const id = objeto(d.entidad).id;
  if (!esId(id)) return null;
  if (tipo.startsWith('estancia_')) {
    const rol = ROL_ESTANCIA_PUSH[tipo];
    return rol ? `/estancias?rol=${rol}` : '/estancias';
  }
  if (tipo === 'nuevo_seguidor') return ruta('/medico', id);
  if (tipo === 'me_gusta' || tipo === 'comentario') return ruta('/publicacion', id);
  if (tipo.startsWith('evento_')) return ruta('/evento', id);
  return null;
}

// Pantalla a la que lleva una notificación de la lista (F6.11): la misma que su push.
export function rutaDeNotificacion(n: { type?: unknown; entity?: unknown } | null | undefined): string | null {
  return n ? rutaDePush({ tipo: n.type, entidad: n.entity }) : null;
}

// Id de la notificación (F6.04) que hay que marcar como leída al tocar el push (null en el chat).
export function notificacionDePush(data: unknown): string | null {
  const id = objeto(data).notificacion;
  return esId(id) ? id : null;
}

// Emisor de un push de chat (para no mostrarlo si ese hilo está abierto en pantalla).
export function emisorChatDePush(data: unknown): string | null {
  const d = objeto(data);
  return d.tipo === 'chat' && esId(d.usuario) ? d.usuario : null;
}

// ¿Se muestra el aviso con la app en primer plano? Todos salvo el chat del hilo que se está viendo
// (ahí el mensaje ya aparece en pantalla).
export function mostrarEnPrimerPlano(data: unknown, estaViendo: (usuarioId: string) => boolean): boolean {
  const emisor = emisorChatDePush(data);
  return !(emisor && estaViendo(emisor));
}

// projectId de EAS (lo escribe `eas init` en app.json → extra.eas.projectId). Sin él no hay push.
type ConfigExpo = {
  expoConfig?: { extra?: { eas?: { projectId?: unknown } } | null } | null;
  easConfig?: { projectId?: unknown } | null;
};
export function projectIdDe(constantes: ConfigExpo | null | undefined): string | null {
  const candidatos = [constantes?.expoConfig?.extra?.eas?.projectId, constantes?.easConfig?.projectId];
  for (const c of candidatos) {
    if (typeof c === 'string' && c.trim()) return c.trim();
  }
  return null;
}

// Token de Expo como lo valida la API (F6.05).
export const esTokenExpo = (token: unknown): token is string =>
  typeof token === 'string' && /^(ExponentPushToken|ExpoPushToken)\[[^\]\s]{1,200}\]$/.test(token);

// Estado del permiso, simplificado para las pantallas.
// - concedido: se registra el dispositivo.
// - preguntar: se puede pedir (con la explicación antes).
// - denegado: solo desde los ajustes del sistema.
export type EstadoPermisoPush = 'concedido' | 'preguntar' | 'denegado';
type Permiso = { granted?: boolean; status?: string; canAskAgain?: boolean; ios?: { status?: number } | null };
// iOS: 2 = autorizado, 3 = provisional, 4 = efímero (IosAuthorizationStatus).
export function estadoPermisoDe(p: Permiso | null | undefined): EstadoPermisoPush {
  if (!p) return 'preguntar';
  const ios = p.ios?.status;
  if (p.granted || p.status === 'granted' || ios === 2 || ios === 3 || ios === 4) return 'concedido';
  return p.canAskAgain === false ? 'denegado' : 'preguntar';
}

// Aviso «Activa las notificaciones» (Inicio): si se pulsa «Ahora no», vuelve a salir pasados estos días.
export const DIAS_POSPONER_AVISO_PUSH = 30;
export function debeMostrarAvisoPush(estado: EstadoPermisoPush | null, pospuestoHasta: number | null, ahora = Date.now()): boolean {
  if (estado !== 'preguntar') return false;
  return !pospuestoHasta || pospuestoHasta <= ahora;
}
export const pospuestoHastaDesde = (ahora = Date.now()) => ahora + DIAS_POSPONER_AVISO_PUSH * 24 * 60 * 60 * 1000;

// Texto de la fila de Ajustes según el estado.
export function textoEstadoPush(estado: EstadoPermisoPush | null, disponible: boolean): string {
  if (!disponible) return t('No disponibles en esta versión de la app');
  if (estado === 'concedido') return t('Activadas en este dispositivo');
  if (estado === 'denegado') return t('Desactivadas: actívalas en los ajustes del teléfono');
  return t('Desactivadas: toca para activarlas');
}
