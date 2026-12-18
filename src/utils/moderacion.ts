// Bloquear y denunciar en la app (F7.09), con los mismos textos y criterios que
// `src/logica/moderacion.js` de la web (F7.06). Lógica pura, sin React Native ni imports de valores:
// se prueba con `npm test` en Node. API: ROUTES_DESCRIPTION secciones 37 (bloqueos, F7.01) y 38
// (denuncias, F7.02).
import type { TipoObjetivoDenuncia } from '../types';

type ConId = { _id?: unknown } | string | null | undefined;
export const idDe = (v: ConId | unknown): string =>
  v && typeof v === 'object' ? String((v as { _id?: unknown })._id ?? '') : v == null ? '' : String(v);

// Límites de la API (GET /reports/options los repite; se usan si esa petición falla).
export const MAX_COMENTARIO_DENUNCIA = 1000;
export const MIN_COMENTARIO_OTRO = 10;

export type MotivoDenuncia = { code: string; texto: string; ayuda: string };

// Motivos (códigos de MOTIVOS_DENUNCIA de la API) con su texto y una ayuda corta.
export const MOTIVOS_DENUNCIA: readonly MotivoDenuncia[] = [
  { code: 'spam', texto: 'Spam o publicidad', ayuda: 'Anuncios, enlaces repetidos o contenido que no viene a cuento.' },
  { code: 'acoso', texto: 'Acoso o insultos', ayuda: 'Ataques, amenazas o mensajes que no quieres recibir.' },
  { code: 'contenido_inapropiado', texto: 'Contenido inapropiado', ayuda: 'Imágenes o textos ofensivos, sexuales o violentos.' },
  { code: 'suplantacion', texto: 'Suplantación de identidad', ayuda: 'Se hace pasar por otra persona o por un médico que no es.' },
  { code: 'fraude', texto: 'Fraude o estafa', ayuda: 'Pide dinero, datos o un alojamiento que no existe.' },
  { code: 'otro', texto: 'Otro motivo', ayuda: 'Cuéntanos qué ocurre en el comentario.' },
];

// Qué se denuncia, para el título («Denunciar esta publicación»).
export const QUE_SE_DENUNCIA: Readonly<Record<TipoObjetivoDenuncia, string>> = {
  user: 'este perfil',
  listing: 'este alojamiento',
  post: 'esta publicación',
  comment: 'este comentario',
  message: 'este mensaje',
  event: 'este evento',
  reference: 'esta valoración',
};
export const queSeDenuncia = (tipo: string) => (QUE_SE_DENUNCIA as Record<string, string>)[tipo] ?? 'este contenido';

export type OpcionesDenuncia = { motivos: MotivoDenuncia[]; maxComentario: number; minComentarioOtro: number };

const POR_DEFECTO = {
  motivos: MOTIVOS_DENUNCIA.map((m) => m.code),
  maxComentario: MAX_COMENTARIO_DENUNCIA,
  minComentarioOtro: MIN_COMENTARIO_OTRO,
};

// Respuesta de GET /reports/options (o null si falló) → motivos con texto y límites. Manda la API: un
// motivo nuevo que aún no tenga texto sale con su código legible.
export function opcionesDenuncia(respuesta: unknown): OpcionesDenuncia {
  const r = (respuesta && typeof respuesta === 'object' ? respuesta : POR_DEFECTO) as {
    motivos?: unknown; maxComentario?: unknown; minComentarioOtro?: unknown;
  };
  const codigos = Array.isArray(r.motivos) && r.motivos.length ? r.motivos.map(String) : POR_DEFECTO.motivos;
  const entero = (v: unknown, defecto: number) => (Number.isInteger(v) && (v as number) > 0 ? (v as number) : defecto);
  return {
    motivos: codigos.map((code) => MOTIVOS_DENUNCIA.find((m) => m.code === code)
      ?? { code, texto: code.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()), ayuda: '' }),
    maxComentario: entero(r.maxComentario, MAX_COMENTARIO_DENUNCIA),
    minComentarioOtro: entero(r.minComentarioOtro, MIN_COMENTARIO_OTRO),
  };
}

export type FormularioDenuncia = { reason?: string | null; comment?: string | null; block?: boolean };

// Error del formulario (o null).
export function validarDenuncia({ reason, comment = '' }: FormularioDenuncia = {}, opciones: OpcionesDenuncia = opcionesDenuncia(null)): string | null {
  if (!reason) return 'Elige un motivo.';
  if (!opciones.motivos.some((m) => m.code === reason)) return 'Elige uno de los motivos de la lista.';
  const texto = String(comment ?? '').trim();
  if (texto.length > opciones.maxComentario) return `El comentario puede tener como mucho ${opciones.maxComentario} caracteres.`;
  if (reason === 'otro' && texto.length < opciones.minComentarioOtro) {
    return `Con «Otro motivo», cuéntanos qué ocurre (al menos ${opciones.minComentarioOtro} caracteres).`;
  }
  return null;
}

export type DatosDenuncia = { targetKind: string; targetId: string; reason: string; comment?: string; block?: true };

// Cuerpo de POST /reports (sin comentario vacío; block solo si se marcó).
export function datosDenuncia(kind: string, id: ConId, { reason, comment = '', block = false }: FormularioDenuncia = {}): DatosDenuncia {
  const datos: DatosDenuncia = { targetKind: kind, targetId: idDe(id), reason: String(reason ?? '') };
  const texto = String(comment ?? '').trim();
  if (texto) datos.comment = texto;
  if (block) datos.block = true;
  return datos;
}

type ConRol = { _id?: unknown; role?: unknown } | null | undefined;
export const esAdmin = (usuario: ConRol) => usuario?.role === 'admin';

// ¿Puede denunciar algo cuyo responsable es `responsable` (usuario, id o null en eventos importados)?
// Nunca lo propio ni siendo administrador (la API responde 400 NO_PUEDES_DENUNCIARTE / 403 ADMIN_NO_DENUNCIA).
export function puedeDenunciar(usuario: ConRol, responsable: ConId | unknown): boolean {
  if (!usuario?._id || esAdmin(usuario)) return false;
  // F8.04: lo de una cuenta borrada ya está anonimizado y no hay a quién aplicar una medida.
  if (responsable && typeof responsable === 'object' && (responsable as { cuentaBorrada?: unknown }).cuentaBorrada) return false;
  const otro = idDe(responsable);
  return !otro || otro !== idDe(usuario);
}

// ¿Puede bloquear a `otro`? Hace falta saber quién es, que no sea uno mismo y no ser administrador.
// Los administradores tampoco se pueden bloquear (la API responde 409 USUARIO_NO_BLOQUEABLE).
export function puedeBloquear(usuario: ConRol, otro: ConId | unknown): boolean {
  const id = idDe(otro);
  if (!usuario?._id || esAdmin(usuario) || !id || id === idDe(usuario)) return false;
  return !(otro && typeof otro === 'object' && (esAdmin(otro as ConRol) || (otro as { cuentaBorrada?: unknown }).cuentaBorrada));
}

// Qué pasa al bloquear (texto de la confirmación). Los efectos son para los dos (F7.01).
export const EFECTOS_BLOQUEO: readonly string[] = [
  'Dejaréis de seguiros y no podréis volver a hacerlo mientras dure el bloqueo.',
  'No podréis escribiros: la conversación desaparece de tus mensajes (el historial se guarda por si lo desbloqueas).',
  'Dejarás de ver sus publicaciones, comentarios y alojamientos, y esa persona no podrá ver tu perfil ni lo tuyo.',
  'Las solicitudes de estancia pendientes entre los dos se cierran. Las estancias ya aceptadas o confirmadas siguen igual.',
  'No se le avisa. Puedes desbloquearlo cuando quieras desde Ajustes › Usuarios bloqueados.',
];

export const DONDE_DESBLOQUEAR = 'Puedes desbloquearlo desde Ajustes › Usuarios bloqueados.';
export const textoBloqueado = (nombre: string) => `Has bloqueado a ${nombre || 'esta persona'}. ${DONDE_DESBLOQUEAR}`;

// Confirmación neutra tras denunciar: nunca dice qué se hará ni si otros lo denunciaron.
export function confirmacionDenuncia({ blocked = false }: { blocked?: boolean } = {}, nombreResponsable = ''): string {
  const base = 'Gracias por avisarnos. El equipo de DoctorLodgment lo revisará y te avisaremos cuando lo hayamos revisado.';
  if (!blocked) return base;
  return `${base} Además, has bloqueado a ${nombreResponsable || 'esta persona'}.`;
}

type ConCodigo = { code?: unknown; status?: unknown; message?: unknown };
const comoError = (e: unknown) => (e && typeof e === 'object' ? e : {}) as ConCodigo;
const mensajeDe = (e: ConCodigo, defecto: string) => (typeof e.message === 'string' && e.message ? e.message : defecto);

export function mensajeErrorDenuncia(error: unknown): string {
  const e = comoError(error);
  switch (e.code) {
    case 'DENUNCIA_DUPLICADA': return 'Ya lo denunciaste y está en revisión. Gracias.';
    case 'NO_PUEDES_DENUNCIARTE': return 'No puedes denunciarte a ti mismo ni lo que has publicado tú.';
    case 'ADMIN_NO_DENUNCIA': return 'Los administradores no denuncian: modéralo directamente desde la administración.';
    case 'OBJETIVO_NO_ENCONTRADO': return 'Este contenido ya no existe o no está disponible.';
    case 'DEMASIADAS_DENUNCIAS': return 'Has enviado muchas denuncias en las últimas 24 horas. Inténtalo más tarde.';
    case 'DENUNCIA_INVALIDA': return 'Revisa el motivo y el comentario e inténtalo de nuevo.';
    default: return e.status === 429 ? 'Has enviado muchas denuncias seguidas. Inténtalo más tarde.' : mensajeDe(e, 'No se pudo enviar la denuncia.');
  }
}

export function mensajeErrorBloqueo(error: unknown): string {
  const e = comoError(error);
  switch (e.code) {
    case 'NO_PUEDES_BLOQUEARTE': return 'No puedes bloquearte a ti mismo.';
    case 'ADMIN_NO_BLOQUEA': return 'Los administradores no bloquean usuarios.';
    case 'USUARIO_NO_BLOQUEABLE': return 'No se puede bloquear a la administración de DoctorLodgment.';
    default:
      if (e.status === 404) return 'Este usuario ya no existe o no está disponible.';
      return mensajeDe(e, 'No se pudo completar la acción.');
  }
}

// Bloqueados: une páginas sin repetir y dice si hay más.
export function unirBloqueados<T>(actuales: readonly T[] = [], nuevos: readonly T[] = []): T[] {
  const vistos = new Set(actuales.map(idDe));
  return [...actuales, ...nuevos.filter((u) => !vistos.has(idDe(u)))];
}
export const hayMasBloqueados = (r: { pagina?: unknown; paginas?: unknown } | null | undefined) =>
  Boolean(r) && Number(r?.pagina) < Number(r?.paginas);
export const textoBloqueados = (total: number) => (total === 1 ? '1 usuario bloqueado' : `${total} usuarios bloqueados`);

// Tras bloquear: lo de esa persona desaparece al momento de las listas (la API ya no lo devolverá).
// Devuelven la misma lista si no hay nada que quitar.
export function sinAutor<T extends { author?: unknown }>(lista: readonly T[], usuarioId: string): T[] {
  const id = String(usuarioId ?? '');
  const filtrada = lista.filter((x) => idDe(x.author) !== id);
  return filtrada.length === lista.length ? (lista as T[]) : filtrada;
}
export function sinUsuario<T extends { usuario?: unknown }>(lista: readonly T[], usuarioId: string): T[] {
  const id = String(usuarioId ?? '');
  const filtrada = lista.filter((x) => idDe(x.usuario) !== id);
  return filtrada.length === lista.length ? (lista as T[]) : filtrada;
}
