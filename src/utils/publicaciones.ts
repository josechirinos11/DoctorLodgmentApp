// Publicaciones y feed (F5.10), como `src/logica/publicaciones.js` de la web (F5.06). Lógica pura,
// sin React Native ni imports de valores: se prueba con `npm test` en Node.
// API: POST /posts (multipart con text, event, group e images ×≤4, o JSON sin imágenes), PUT /posts/:id
// { text }, DELETE /posts/:id y GET /feed?cursor=&limit= (F5.02-F5.05).

// Mismos límites que la API (post.model.js).
export const MAX_TEXTO_PUBLICACION = 3000;
export const MAX_IMAGENES_PUBLICACION = 4;
// nginx limita la petición ENTERA a 10 MB (413 sin JSON): se deja margen para el resto del multipart.
export const MAX_BYTES_PUBLICACION = 9.5 * 1024 * 1024;

const recortar = (t: unknown): string => (typeof t === 'string' ? t.trim() : '');
const mb = (bytes: number): string => (Math.round((bytes / (1024 * 1024)) * 10) / 10).toString().replace('.', ',');

type UsuarioPublicador = {
  _id?: string;
  isActive?: boolean;
  role?: string;
  emailVerifiedAt?: string | null;
} | null | undefined;

// Por qué no puede publicar (null si puede). La API pide email y título verificados
// (null en emailVerifiedAt = pendiente; sin el campo, cuenta antigua que no se bloquea).
export function motivoSinPublicar(usuario: UsuarioPublicador): string | null {
  if (!usuario) return 'Inicia sesión para publicar.';
  if (usuario.emailVerifiedAt === null) return 'Confirma tu email para poder publicar.';
  if (!usuario.isActive) return 'Para publicar necesitas tener tu título de medicina verificado. Mientras tanto puedes leer el feed.';
  return null;
}

// Validación antes de enviar: texto o al menos una foto, sin pasar los límites.
export function validarPublicacion({ texto = '', fotos = 0 }: { texto?: string; fotos?: number }): string | null {
  const t = recortar(texto);
  if (!t && fotos === 0) return 'Escribe algo o añade al menos una foto.';
  if (t.length > MAX_TEXTO_PUBLICACION) return `El texto no puede superar ${MAX_TEXTO_PUBLICACION} caracteres (llevas ${t.length}).`;
  if (fotos > MAX_IMAGENES_PUBLICACION) return `Puedes añadir como mucho ${MAX_IMAGENES_PUBLICACION} fotos.`;
  return null;
}

// Cuántas fotos más caben.
export const huecosFotos = (actuales: number): number => Math.max(0, MAX_IMAGENES_PUBLICACION - actuales);

// Aviso cuando se eligen más fotos de las que caben (las que sobran se descartan).
export function avisoFotosSobran(sobran: number): string {
  if (sobran <= 0) return '';
  return `Solo se pueden añadir ${MAX_IMAGENES_PUBLICACION} fotos: ${sobran === 1 ? 'una se ha quedado fuera' : `${sobran} se han quedado fuera`}.`;
}

// Las fotos ya reducidas van en UNA petición: si juntas no caben, mensaje para el usuario (si no, null).
// Un tamaño desconocido cuenta como 0 (si nginx lo rechaza, el 413 se explica igual).
export function excesoPeticion(tamanos: readonly (number | null | undefined)[]): string | null {
  const total = tamanos.reduce<number>((s, t) => s + (typeof t === 'number' && t > 0 ? t : 0), 0);
  if (total <= MAX_BYTES_PUBLICACION) return null;
  return `Las fotos pesan demasiado juntas (${mb(total)} MB; máximo ${mb(MAX_BYTES_PUBLICACION)} MB). Quita alguna e inténtalo de nuevo.`;
}

// Campos de texto de POST /posts, sin vacíos (las fotos van aparte, en `images`).
export function camposPublicacion({ texto = '', evento = '', grupo = '' }: { texto?: string; evento?: string | null; grupo?: string | null }) {
  const campos: { text?: string; event?: string; group?: string } = {};
  const t = recortar(texto);
  if (t) campos.text = t;
  if (evento) campos.event = evento;
  if (grupo) campos.group = grupo;
  return campos;
}

// Editar: solo el texto. Una publicación sin fotos no puede quedarse vacía.
export function validarEdicion(texto: string, publicacion: { images?: unknown[] } | null | undefined): string | null {
  const t = recortar(texto);
  if (t.length > MAX_TEXTO_PUBLICACION) return `El texto no puede superar ${MAX_TEXTO_PUBLICACION} caracteres (llevas ${t.length}).`;
  if (!t && !((publicacion?.images?.length ?? 0) > 0)) return 'Una publicación sin fotos necesita texto.';
  return null;
}

type ConAutor = { author?: { _id?: string } | string | null } | null | undefined;
const idDe = (x: { _id?: string } | string | null | undefined): string | undefined => (x && typeof x === 'object' ? x._id : x ?? undefined);
export const esAutor = (publicacion: ConAutor, usuario: UsuarioPublicador): boolean =>
  Boolean(usuario?._id && idDe(publicacion?.author) === usuario._id);
// Editar solo el autor; borrar, el autor o un administrador (403 NO_ES_TU_PUBLICACION).
export const puedeEditarPublicacion = (publicacion: ConAutor, usuario: UsuarioPublicador): boolean => esAutor(publicacion, usuario);
export const puedeBorrarPublicacion = (publicacion: ConAutor, usuario: UsuarioPublicador): boolean =>
  esAutor(publicacion, usuario) || usuario?.role === 'admin';

// Une páginas sin repetir publicaciones (por si una llega dos veces).
export function unirPublicaciones<T extends { _id: string }>(actuales: readonly T[] = [], nuevas: readonly T[] = []): T[] {
  const vistos = new Set(actuales.map((p) => p._id));
  return [...actuales, ...nuevas.filter((p) => !vistos.has(p._id))];
}

// La publicación recién hecha arriba (sin duplicarla si el feed ya la trae).
export const insertarArriba = <T extends { _id: string }>(lista: readonly T[], nueva: T): T[] =>
  [nueva, ...lista.filter((p) => p._id !== nueva._id)];
export const sustituir = <T extends { _id: string }>(lista: readonly T[], nueva: T): T[] =>
  lista.map((p) => (p._id === nueva._id ? nueva : p));
export const sinPublicacion = <T extends { _id: string }>(lista: readonly T[], id: string): T[] => lista.filter((p) => p._id !== id);

// Nombre del grupo en el idioma de la app (español; si no, inglés).
export const nombreGrupo = (grupo: { name?: { es?: string; en?: string } } | null | undefined): string =>
  grupo?.name?.es || grupo?.name?.en || 'Grupo';

// Fecha relativa corta: «ahora», «hace 5 min», «hace 3 h», «ayer», «hace 4 días» y, después, la
// fecha (sin Intl: Hermes no lo tiene completo). La fecha se muestra en la hora local.
const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];
export function fechaPublicacion(iso: string | null | undefined, ahora: Date = new Date()): string {
  const d = new Date(iso ?? '');
  if (Number.isNaN(d.getTime())) return '';
  const min = Math.floor((ahora.getTime() - d.getTime()) / 60000);
  if (min < 1) return 'ahora';
  if (min < 60) return `hace ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `hace ${h} h`;
  const dias = Math.floor(h / 24);
  if (dias === 1) return 'ayer';
  if (dias < 7) return `hace ${dias} días`;
  const anio = d.getFullYear() === ahora.getFullYear() ? '' : ` ${d.getFullYear()}`;
  return `${d.getDate()} ${MESES_CORTOS[d.getMonth()]}${anio}`;
}

const contador = (n: unknown): number => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);
const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

// «3 me gusta · 1 comentario» (solo lectura hasta F5.11). '' si no hay ninguno.
export function textoContadores(publicacion: { likesCount?: number; commentsCount?: number } | null | undefined): string {
  const likes = contador(publicacion?.likesCount);
  const comentarios = contador(publicacion?.commentsCount);
  return [
    likes > 0 ? `${likes} me gusta` : '',
    comentarios > 0 ? plural(comentarios, 'comentario', 'comentarios') : '',
  ].filter(Boolean).join(' · ');
}

// Eventos que se pueden asociar: los próximos publicados a los que voy y, si llega uno elegido de
// fuera (p. ej. desde el detalle de un evento), ese el primero (sin repetir).
export function opcionesEventoPublicacion<T extends { _id: string; title: string; status?: string }>(
  aLosQueVoy: readonly T[] = [],
  elegido: T | null = null,
): { valor: string; texto: string }[] {
  const lista = elegido?._id ? [elegido, ...aLosQueVoy.filter((e) => e._id !== elegido._id)] : [...aLosQueVoy];
  return lista
    .filter((e) => e?.status === 'publicado' || e?.status === undefined)
    .map((e) => ({ valor: e._id, texto: e.title || 'Evento' }));
}

// Rejilla de fotos de la tarjeta (ancho disponible `ancho`, separación `hueco`): posición y tamaño
// de cada foto. 1 → una grande (con su proporción, entre 3:4 y 16:9); 2 → dos columnas; 3 → una
// grande a la izquierda y dos a la derecha; 4 → 2×2.
export type CeldaFoto = { x: number; y: number; ancho: number; alto: number };
export function disposicionFotos(
  fotos: readonly { width?: number; height?: number }[],
  ancho: number,
  hueco = 4,
): { celdas: CeldaFoto[]; alto: number } {
  const n = Math.min(fotos.length, MAX_IMAGENES_PUBLICACION);
  if (n === 0 || !(ancho > 0)) return { celdas: [], alto: 0 };
  const mitad = (ancho - hueco) / 2;
  if (n === 1) {
    const { width, height } = fotos[0];
    const proporcion = width && height && width > 0 && height > 0 ? height / width : 0.75;
    const alto = Math.round(ancho * Math.min(4 / 3, Math.max(9 / 16, proporcion)));
    return { celdas: [{ x: 0, y: 0, ancho, alto }], alto };
  }
  if (n === 2) {
    const alto = Math.round(mitad * 1.25);
    return { celdas: [{ x: 0, y: 0, ancho: mitad, alto }, { x: mitad + hueco, y: 0, ancho: mitad, alto }], alto };
  }
  if (n === 3) {
    const alto = Math.round(ancho * 0.75);
    const altoPeq = (alto - hueco) / 2;
    return {
      celdas: [
        { x: 0, y: 0, ancho: mitad, alto },
        { x: mitad + hueco, y: 0, ancho: mitad, alto: altoPeq },
        { x: mitad + hueco, y: altoPeq + hueco, ancho: mitad, alto: altoPeq },
      ],
      alto,
    };
  }
  const lado = mitad;
  return {
    celdas: [
      { x: 0, y: 0, ancho: lado, alto: lado },
      { x: lado + hueco, y: 0, ancho: lado, alto: lado },
      { x: 0, y: lado + hueco, ancho: lado, alto: lado },
      { x: lado + hueco, y: lado + hueco, ancho: lado, alto: lado },
    ],
    alto: Math.round(lado * 2 + hueco),
  };
}

// ── Errores (ErrorApi de services/errores.ts, comprobado por forma para no importar nada) ──
type ErrorConCodigo = { name?: string; message?: string; status?: number; code?: string };

const mensajePor = (textos: Record<string, string>, porDefecto: string) => (error: unknown): string => {
  const e = (error ?? {}) as ErrorConCodigo;
  if (e.status === 413) return 'Las fotos pesan demasiado para enviarlas juntas. Quita alguna e inténtalo de nuevo.';
  if (e.status === 429 && !e.code) return 'Demasiadas peticiones seguidas. Espera un momento e inténtalo de nuevo.';
  if (e.code && textos[e.code]) return textos[e.code];
  return (e.name === 'ErrorApi' && e.message) || porDefecto;
};

export const mensajeErrorPublicar = mensajePor({
  PUBLICACION_INVALIDA: 'Revisa el texto: escribe algo (o añade una foto) y no pases de 3000 caracteres.',
  DEMASIADAS_IMAGENES: `Puedes añadir como mucho ${MAX_IMAGENES_PUBLICACION} fotos.`,
  EVENTO_NO_DISPONIBLE: 'Ese evento ya no admite publicaciones (no existe o no está publicado). Quítalo e inténtalo de nuevo.',
  GRUPO_NO_DISPONIBLE: 'Ese grupo ya no está disponible. Quítalo e inténtalo de nuevo.',
  NO_ERES_MIEMBRO: 'Ya no eres miembro de ese grupo: únete de nuevo o publica sin grupo.',
  NO_VERIFICADO: 'Para publicar necesitas tener tu título de medicina verificado.',
  EMAIL_NO_VERIFICADO: 'Confirma tu email para poder publicar.',
  DEMASIADAS_PUBLICACIONES: 'Has llegado al máximo de publicaciones de las últimas 24 horas. Inténtalo más tarde.',
}, 'No se pudo publicar. Inténtalo de nuevo.');

export const mensajeErrorEditar = mensajePor({
  PUBLICACION_INVALIDA: 'Revisa el texto: no pases de 3000 caracteres (y si no tiene fotos, no lo dejes vacío).',
  NO_ES_TU_PUBLICACION: 'Solo el autor puede editar esta publicación.',
}, 'No se pudo guardar el cambio.');

export const mensajeErrorBorrar = mensajePor({
  NO_ES_TU_PUBLICACION: 'Solo el autor puede borrar esta publicación.',
}, 'No se pudo borrar la publicación.');

export const mensajeErrorFeed = mensajePor({
  CURSOR_INVALIDO: 'La lista ha cambiado: se ha vuelto a cargar desde el principio.',
  LIMITE_INVALIDO: 'No se pudo cargar el feed.',
}, 'No se pudieron cargar las publicaciones.');

// 400 CURSOR_INVALIDO: el cursor ya no vale (p. ej. tras una actualización): se vuelve a la primera página.
export const esCursorInvalido = (error: unknown): boolean => (error as ErrorConCodigo | null)?.code === 'CURSOR_INVALIDO';
// 404 al editar o borrar: la publicación ya no existe (o ya no se puede ver): se quita de la lista.
export const esPublicacionNoDisponible = (error: unknown): boolean => (error as ErrorConCodigo | null)?.status === 404;
export const PUBLICACION_NO_DISPONIBLE = 'Esta publicación ya no está disponible.';
