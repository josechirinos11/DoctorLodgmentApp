import type { UsuarioPublico } from './usuario';

// Notificaciones dentro de la aplicación (F6.04, models/notification.model.js) y preferencias de
// aviso (F6.06). ROUTES_DESCRIPTION secciones 33 (tiempo real), 34 y 36.

export type EntidadNotificacion = { kind: 'stay' | 'post' | 'event' | 'verification' | 'user' | string; id: string };

// Resumen guardado con cada notificación (según el tipo: estancia, publicación, evento...).
export type DatosNotificacion = {
  listing?: string;
  title?: string;
  city?: string;
  checkIn?: string;
  checkOut?: string;
  motivo?: string;
  extracto?: string;
  comment?: string;
  startDate?: string;
  // estancia_cancelada sin actor porque la otra parte borró su cuenta (F8.04).
  cuentaBorrada?: boolean;
};

// Una notificación de GET /notifications (y del evento notificacion:nueva).
export type Notificacion = {
  _id: string;
  type: string;
  // Quien la provoca; null si es del sistema, de la administración o de un usuario borrado.
  actor: (Pick<UsuarioPublico, '_id' | 'name' | 'lastName' | 'profileImage'> & Partial<UsuarioPublico>) | null;
  entity: EntidadNotificacion;
  data?: DatosNotificacion | null;
  readAt: string | null;
  read?: boolean;
  createdAt: string;
  expiresAt?: string;
};

// GET /notifications?page=&unread=1 (20 por página, las últimas primero).
export type PaginaNotificaciones = {
  resultados: Notificacion[];
  total: number;
  pagina: number;
  paginas: number;
  noLeidas: number;
};

// Evento notificacion:leida: ids = null → todas.
export type EventoNotificacionLeida = { ids: string[] | null; readAt: string | null; noLeidas?: number };

export type CanalAviso = 'push' | 'email';

// GET/PATCH /notifications/preferences.
export type AvisoCatalogo = {
  tipo: string;
  grupo: string;
  canales: CanalAviso[];
  porDefecto?: Partial<Record<CanalAviso, boolean>>;
  obligatorios?: CanalAviso[];
};
export type RespuestaPreferencias = {
  preferencias: Partial<Record<CanalAviso, Record<string, boolean>>>;
  catalogo: AvisoCatalogo[];
  grupos: string[];
};
export type CambioPreferencias = Partial<Record<CanalAviso, Record<string, boolean>>>;
