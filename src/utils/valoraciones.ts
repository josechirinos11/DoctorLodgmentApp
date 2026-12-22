import { mesCorto, numeroDecimal, porIdioma, t, tn } from '../i18n';
import type {
  Referencia, ReferenciaConAutor, ResumenReferencias, Subpuntuacion, Subpuntuaciones, ValoracionAlojamiento,
  ValoracionDeEstancia,
} from '../types';

// Valoraciones con puntuación, doble ciego y respuesta (F3.10 sobre la API de F3.04), con los
// mismos criterios y textos que la web (DoctorLodgmentFrontend: src/logica/valoraciones.js, F3.07).
// - Puntuación 1-5 obligatoria; el huésped puntúa además el alojamiento (subpuntuaciones opcionales).
// - Doble ciego: una valoración no la ve nadie más que su autor hasta que escriben los dos (se
//   publican a la vez) o vence el plazo (review.deadline = primer instante fuera de plazo).
// - El valorado puede responder una vez, cuando la valoración ya es visible.
// - Las referencias anteriores a F3.04 no tienen puntuación: se muestran solo con su experiencia.
// Se prueba con `npm test`. Aquí no se importan valores de otros utils (solo tipos y los idiomas).
// Textos en el idioma activo (F9.11), con las mismas claves que la web.

export const SUBPUNTUACIONES: Record<Subpuntuacion, string> = porIdioma(() => ({
  cleanliness: t('Limpieza'),
  communication: t('Comunicación'),
  accuracy: t('Exactitud del anuncio'),
}));
const CLAVES_SUB = Object.keys(SUBPUNTUACIONES) as Subpuntuacion[];

export const TEXTO_MIN = 10;
export const TEXTO_MAX = 1000;
export const RESPUESTA_MIN = 2;
export const RESPUESTA_MAX = 1000;
// Opciones del filtro de búsqueda (minRating, entero 1-5 en la API).
export const MINIMOS_VALORACION = [3, 4, 5] as const;

const esNumero = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const esPuntuacion = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 5;
const recortar = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

// 4.5 → «4,5» (en inglés «4.5»; Hermes no tiene Intl completo: a mano); null o vacío → ''.
export const formatoMedia = (media: unknown): string => (esNumero(media) ? numeroDecimal(media, 1) : '');
export const textoNumValoraciones = (n: number | null | undefined): string => tn(n || 0, '1 valoración', '{n} valoraciones');

// «4,5 · 3 valoraciones» o '' si no hay ninguna puntuada.
export function textoValoracionMedia(media: unknown, n: number | null | undefined): string {
  if (!esNumero(media) || !n) return '';
  return `${formatoMedia(media)} · ${textoNumValoraciones(n)}`;
}

// Texto accesible de unas estrellas: «4,5 de 5 estrellas».
export const textoEstrellas = (valor: number): string => t('{valor} de 5 estrellas', { valor: Number.isInteger(valor) ? valor : formatoMedia(valor) });

// Estrellas llenas (redondeo de la media) para pintar 5 iconos.
export const estrellasLlenas = (valor: unknown): number => (esNumero(valor) ? Math.max(0, Math.min(5, Math.round(valor))) : 0);

// Último día para valorar (el plazo incluye ese día): deadline − 1 día, «5 dic 2026» (UTC, como la web).
export function ultimoDiaValoracion(deadline: string | null | undefined): string {
  if (!deadline) return '';
  const d = new Date(deadline);
  if (Number.isNaN(d.getTime())) return '';
  const ultimo = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - 86400000);
  return `${ultimo.getUTCDate()} ${mesCorto(ultimo.getUTCMonth())} ${ultimo.getUTCFullYear()}`;
}

type ConPlazo = { publishedAt?: string | null; deadline?: string | null } | null | undefined;

// Una valoración es visible para los demás si se publicó, si su plazo venció o si es antigua.
export function publicada(ref: ConPlazo, ahora: Date = new Date()): boolean {
  if (!ref) return false;
  if (ref.publishedAt || !ref.deadline) return true;
  return new Date(ref.deadline) <= ahora;
}

export type EstadoValoracion = {
  plazoAbierto: boolean;
  ultimoDia: string;
  puedeValorar: boolean;
  mia: Referencia | null;
  miaPublicada: boolean;
  otra: Referencia | null;
  // El otro ya escribió, pero su valoración sigue a ciegas hasta que yo valore.
  otroHaValorado: boolean;
  // Plazo cerrado sin que el otro escribiera.
  otroSinValorar: boolean;
};

// Qué mostrar de la valoración de una estancia (review de /stays) para quien la mira, o null si
// la estancia no se puede valorar (no está finalizada).
export function estadoValoracion(review: ValoracionDeEstancia | null | undefined, ahora: Date = new Date()): EstadoValoracion | null {
  if (!review) return null;
  const plazoAbierto = review.deadline ? new Date(review.deadline) > ahora : false;
  const mia = review.mine ?? null;
  const otra = review.other ?? null;
  return {
    plazoAbierto,
    ultimoDia: ultimoDiaValoracion(review.deadline),
    puedeValorar: Boolean(review.canReview) && !mia,
    mia,
    miaPublicada: publicada(mia, ahora),
    otra,
    otroHaValorado: Boolean(review.otherSubmitted) && !otra,
    otroSinValorar: !plazoAbierto && !review.otherSubmitted,
  };
}

// Explicación del doble ciego para la estancia (quien = nombre de la otra persona).
export function textoDobleCiego(estado: EstadoValoracion | null, quien = t('la otra persona')): string {
  if (!estado) return '';
  const dia = estado.ultimoDia;
  if (estado.puedeValorar) {
    return t('Tienes hasta el {dia} para valorar. Las valoraciones son a ciegas: {quien} no verá la tuya, ni tú la suya, hasta que valoréis los dos o termine el plazo, lo que ocurra antes.', { dia, quien });
  }
  if (estado.mia && !estado.miaPublicada) {
    return t('Tu valoración se publicará cuando {quien} también valore o, si no lo hace, al terminar el plazo (el {dia}), lo que ocurra antes.', { quien, dia });
  }
  if (!estado.mia && !estado.plazoAbierto) return t('El plazo para valorar esta estancia terminó el {dia}.', { dia });
  return '';
}

// Texto corto bajo «Enviar valoración» (pista de la issue). Función: sale en el idioma activo.
export const textoEnvioACiegas = (): string =>
  t('No se puede editar después. Se publicará cuando la otra persona también valore o al terminar el plazo.');

export type FormValoracion = { rating: number; subratings: Subpuntuaciones; text: string };
export const FORM_VALORACION_VACIO: FormValoracion = { rating: 0, subratings: {}, text: '' };

// Formulario → mensaje de error o null.
export function validarValoracion({ rating, subratings, text }: Partial<FormValoracion> = {}): string | null {
  if (!esPuntuacion(rating)) return t('Elige una puntuación de 1 a 5 estrellas.');
  for (const [k, v] of Object.entries(subratings ?? {})) {
    if (v && (!(k in SUBPUNTUACIONES) || !esPuntuacion(v))) return t('Las puntuaciones del alojamiento van de 1 a 5 estrellas.');
  }
  const txt = recortar(text);
  if (txt.length < TEXTO_MIN) return t('Escribe al menos {min} caracteres sobre tu experiencia.', { min: TEXTO_MIN });
  if (txt.length > TEXTO_MAX) return t('La valoración no puede pasar de {max} caracteres.', { max: TEXTO_MAX });
  return null;
}

// Cuerpo de POST /references. Las subpuntuaciones solo cuando valora el huésped y solo las puestas
// (la API da 400 si las envía el anfitrión).
export function datosValoracion(stayId: string, { rating, subratings, text }: FormValoracion, esHuesped: boolean) {
  const datos: { stay: string; rating: number; text: string; subratings?: Subpuntuaciones } = { stay: stayId, rating, text: recortar(text) };
  if (esHuesped) {
    const sub: Subpuntuaciones = {};
    for (const k of CLAVES_SUB) if (esPuntuacion(subratings?.[k])) sub[k] = subratings[k];
    if (Object.keys(sub).length) datos.subratings = sub;
  }
  return datos;
}

export function validarRespuesta(text: unknown): string | null {
  const txt = recortar(text);
  if (txt.length < RESPUESTA_MIN) return t('Escribe tu respuesta.');
  if (txt.length > RESPUESTA_MAX) return t('La respuesta no puede pasar de {max} caracteres.', { max: RESPUESTA_MAX });
  return null;
}

// Puede responder quien la recibió (yo), una vez y con la valoración ya visible.
export const puedeResponder = (ref: (ConPlazo & { reply?: { text?: string } }) | null | undefined, soyElValorado: boolean, ahora: Date = new Date()): boolean =>
  Boolean(ref && soyElValorado && !ref.reply?.text && publicada(ref, ahora));

const MENSAJES_ERROR: Record<string, string> = porIdioma(() => ({
  PUNTUACION_INVALIDA: t('Revisa la puntuación: debe ser de 1 a 5 estrellas.'),
  PLAZO_VALORACION_VENCIDO: t('El plazo para valorar esta estancia ya ha terminado.'),
  VALORACION_REPETIDA: t('Ya habías valorado esta estancia.'),
  ESTANCIA_NO_TERMINADA: t('Podrás valorar cuando la estancia esté finalizada.'),
  ESTANCIA_NO_VALORABLE: t('Esta estancia no se puede valorar.'),
  RESPUESTA_REPETIDA: t('Ya habías respondido a esta valoración.'),
  VALORACION_NO_PUBLICADA: t('Esta valoración aún no se ha publicado: podrás responder cuando se publique.'),
  NO_ES_TU_VALORACION: t('Solo puede responder quien recibió la valoración.'),
  RESPUESTA_INVALIDA: t('La respuesta debe tener entre {min} y {max} caracteres.', { min: RESPUESTA_MIN, max: RESPUESTA_MAX }),
}));

type ErrorConCodigo = { code?: string; message?: string; status?: number } | null | undefined;

export const mensajeErrorValoracion = (error: unknown): string => {
  const e = error as ErrorConCodigo;
  return (e?.code && MENSAJES_ERROR[e.code]) || e?.message || t('No se pudo guardar.');
};
// Tras estos errores lo que se ve está desfasado: se recarga.
export const debeRecargarValoracion = (error: unknown): boolean => (error as ErrorConCodigo)?.status === 409;

export type PapelValoracion = { papel: string; media: number; puntuadas: number; texto: string };

// Resumen del perfil (resumen de /references/user/:id o `referencias` de /profiles/:id).
export function resumenPerfil(resumen: Partial<ResumenReferencias> | null | undefined): {
  media: number | null; puntuadas: number; texto: string; papeles: PapelValoracion[];
} {
  const media = esNumero(resumen?.media) ? resumen.media : null;
  const puntuadas = resumen?.puntuadas || 0;
  const papeles = ([
    [t('Como anfitrión'), resumen?.comoAnfitrion],
    [t('Como huésped'), resumen?.comoHuesped],
  ] as const)
    .filter(([, b]) => esNumero(b?.media) && b?.puntuadas)
    .map(([papel, b]) => ({ papel, media: b!.media as number, puntuadas: b!.puntuadas, texto: textoValoracionMedia(b!.media, b!.puntuadas) }));
  return { media, puntuadas, texto: textoValoracionMedia(media, puntuadas), papeles };
}

export type MediasAlojamiento = {
  media: number;
  total: number;
  texto: string;
  subpuntuaciones: { clave: Subpuntuacion; texto: string; media: number }[];
};

// Medias del alojamiento (Listing.rating) o null si no tiene valoraciones.
export function mediasAlojamiento(rating: ValoracionAlojamiento | null | undefined): MediasAlojamiento | null {
  if (!rating?.count || !esNumero(rating.average)) return null;
  return {
    media: rating.average,
    total: rating.count,
    texto: textoValoracionMedia(rating.average, rating.count),
    subpuntuaciones: CLAVES_SUB
      .filter((k) => esNumero(rating[k]))
      .map((clave) => ({ clave, texto: SUBPUNTUACIONES[clave], media: rating[clave] as number })),
  };
}

// Subpuntuaciones de una valoración (solo las puestas).
export const subpuntuacionesDe = (ref: { subratings?: Subpuntuaciones } | null | undefined) => CLAVES_SUB
  .filter((k) => esPuntuacion(ref?.subratings?.[k]))
  .map((clave) => ({ clave, texto: SUBPUNTUACIONES[clave], valor: ref!.subratings![clave] as number }));

// Alojamiento valorado de una referencia de un huésped (populate de /references/user/:id) o null.
export function alojamientoValorado(ref: Pick<ReferenciaConAutor, 'authorRole' | 'listing'>): { _id: string; title: string; lugar: string } | null {
  const l = ref.listing;
  if (ref.authorRole !== 'huesped' || !l || typeof l !== 'object' || !l._id) return null;
  const lugar = [l.city, l.country].map(recortar).filter(Boolean).join(', ');
  return { _id: l._id, title: l.title || t('Alojamiento'), lugar };
}

// Sustituye la respuesta de una referencia de la lista tras responder.
export function conRespuesta<T extends { _id: string; reply?: unknown }>(lista: T[], nueva: { _id: string; reply?: unknown } | null | undefined): T[] {
  if (!nueva) return lista;
  return lista.map((r) => (r._id === nueva._id ? { ...r, reply: nueva.reply } : r));
}

// Texto del filtro de valoración mínima.
export const textoMinimo = (n: number): string => (n === 5 ? t('5 estrellas') : t('{n} estrellas o más', { n }));
