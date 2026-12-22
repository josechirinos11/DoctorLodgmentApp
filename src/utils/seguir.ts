import { porIdioma, t, tn } from '../i18n';
import type { FiltrosMedicos, Seguimiento } from '../types';

// Seguir médicos, sus listas y el directorio de colegas (F5.12; mismos criterios que la web,
// src/logica/seguir.js de F5.08). Lógica pura, probada con `npm test`.
// API (F5.01): POST|DELETE /profiles/:id/follow → { following, followsYou, followersCount, followingCount };
// GET /profiles/:id/followers|following?page= (20 por página, cada uno con following y followingSince);
// GET /profiles/:id trae `seguimiento` con lo mismo. Directorio (F1.02): GET /profiles?q=&specialty=&country=&page=.

// Mismos límites que la API (social.service.js recorta q a 100 caracteres).
export const MAX_TEXTO_MEDICOS = 100;
// Pausa al escribir en el directorio antes de buscar (no una petición por letra).
export const PAUSA_BUSQUEDA_MS = 500;
const CODIGO_ESPECIALIDAD = /^[a-z][a-z0-9_]{0,59}$/;

type UsuarioSesion = { _id?: string; isActive?: boolean; emailVerifiedAt?: string | null } | null | undefined;
type PerfilSeguible = { _id?: string; isActive?: boolean } | null | undefined;

const contador = (n: unknown): number => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);

// Por qué no puede seguir (null si puede). La API pide email y título verificados.
export function motivoSinSeguir(usuario: UsuarioSesion): string | null {
  if (!usuario) return t('Inicia sesión para seguir a otros médicos.');
  // F1.05: emailVerifiedAt null = pendiente; sin el campo = cuenta anterior, que no se bloquea.
  if (usuario.emailVerifiedAt === null) return t('Confirma tu email para poder seguir a otros médicos.');
  if (!usuario.isActive) return t('Para seguir a otros médicos necesitas tener tu título de medicina verificado.');
  return null;
}

// ¿Se pinta el botón? Nunca en el perfil propio; solo a médicos verificados (la API no deja seguir a
// otros), salvo que ya lo siga: dejar de seguir siempre se puede.
export function muestraSeguir(perfil: PerfilSeguible, yo: UsuarioSesion, following = false): boolean {
  if (!perfil?._id || !yo?._id || perfil._id === yo._id) return false;
  return Boolean(perfil.isActive) || Boolean(following);
}

// Estado { following, followsYou, followersCount, followingCount } con la respuesta del POST/DELETE.
export const conRespuestaSeguir = (actual: Partial<Seguimiento> | null | undefined, r: Partial<Seguimiento> | null | undefined): Seguimiento => ({
  following: Boolean(r?.following),
  followsYou: Boolean(r?.followsYou ?? actual?.followsYou),
  followersCount: contador(r?.followersCount ?? actual?.followersCount),
  followingCount: contador(r?.followingCount ?? actual?.followingCount),
});

export const textoSeguidores = (n: unknown): string => tn(contador(n), '1 seguidor', '{n} seguidores');
export const textoSeguidos = (n: unknown): string => tn(contador(n), '1 seguido', '{n} seguidos');
export const textoBotonSeguir = (following: boolean): string => (following ? t('Dejar de seguir') : t('Seguir'));

// Listas de un perfil: /medicos/<id>/seguidores y /medicos/<id>/siguiendo.
export type ListaSeguimiento = 'seguidores' | 'siguiendo';
export const LISTAS_SEGUIMIENTO: Record<ListaSeguimiento, { texto: string }> = porIdioma(() => ({
  seguidores: { texto: t('Seguidores') },
  siguiendo: { texto: t('Siguiendo') },
}));
export const leerListaSeguimiento = (lista: unknown): ListaSeguimiento => (lista === 'siguiendo' ? 'siguiendo' : 'seguidores');

// Texto de lista vacía según de quién es la lista.
export function textoListaVacia(lista: ListaSeguimiento, propia: boolean): string {
  if (lista === 'siguiendo') return propia ? t('Todavía no sigues a nadie. Busca colegas en «Médicos».') : t('Todavía no sigue a nadie.');
  return propia ? t('Todavía no te sigue nadie.') : t('Todavía no le sigue nadie.');
}

// Filtros del directorio tal como se escriben en la pantalla.
export type FormMedicos = { q: string; specialty: string; country: string };
export const FORM_MEDICOS_VACIO: FormMedicos = { q: '', specialty: '', country: '' };

// Especialidad de un parámetro de ruta (?specialty=): si no parece un código, se ignora.
export function especialidadDeRuta(valor: unknown): string {
  const v = String(Array.isArray(valor) ? valor[0] ?? '' : valor ?? '').trim().toLowerCase();
  return CODIGO_ESPECIALIDAD.test(v) ? v : '';
}

const limpio = (texto: unknown): string => String(texto ?? '').trim().replace(/\s+/g, ' ').slice(0, MAX_TEXTO_MEDICOS);

// Filtros → consulta de GET /profiles: sin vacíos, con el texto recortado y la página si es > 1.
export function consultaMedicos(form: Partial<FormMedicos>, pagina = 1): FiltrosMedicos {
  const salida: FiltrosMedicos = {};
  const q = limpio(form.q);
  const country = limpio(form.country);
  if (q) salida.q = q;
  if (form.specialty && CODIGO_ESPECIALIDAD.test(form.specialty)) salida.specialty = form.specialty;
  if (country) salida.country = country;
  if (Number.isInteger(pagina) && pagina > 1) salida.page = pagina;
  return salida;
}
export const hayFiltrosMedicos = (form: Partial<FormMedicos>): boolean => Object.keys(consultaMedicos(form)).length > 0;
export const textoTotalMedicos = (n: unknown): string => tn(contador(n), '1 médico', '{n} médicos');

// Línea secundaria de una fila: especialidades (con su nombre) y lugar.
export function lineaMedico(
  usuario: { specialties?: string[]; city?: string; country?: string },
  nombreEspecialidad: (codigo: string) => string,
): string {
  const especialidades = (usuario.specialties ?? []).map(nombreEspecialidad).filter(Boolean).join(', ');
  const lugar = [usuario.city, usuario.country].map((t) => (t ?? '').trim()).filter(Boolean).join(', ');
  return [especialidades, lugar].filter(Boolean).join(' · ');
}

// Cambios de seguimiento hechos en otra pantalla: la fila usa el último conocido.
export const conCambiosSeguimiento = <T extends { _id: string; following: boolean }>(filas: T[], cambios: Record<string, boolean>): T[] =>
  filas.map((f) => (f._id in cambios && cambios[f._id] !== f.following ? { ...f, following: cambios[f._id] } : f));

// ── Errores (ErrorApi de services/errores.ts, comprobado por forma para no importar nada) ──
type ErrorConCodigo = { name?: string; message?: string; status?: number; code?: string };

// Los textos van en funciones (se calculan al usarlos, en el idioma activo).
const mensajePor = (textos: () => Record<string, string>, porDefecto: () => string) => (error: unknown): string => {
  const e = (error ?? {}) as ErrorConCodigo;
  if (e.status === 429 && !e.code) return t('Demasiadas peticiones seguidas. Espera un momento e inténtalo de nuevo.');
  const propios = textos();
  if (e.code && propios[e.code]) return propios[e.code];
  if (e.status === 404 && propios[404]) return propios[404];
  return (e.name === 'ErrorApi' && e.message) || porDefecto();
};

export const mensajeErrorSeguir = mensajePor(() => ({
  EMAIL_NO_VERIFICADO: t('Confirma tu email para poder seguir a otros médicos.'),
  NO_VERIFICADO: t('Para seguir a otros médicos necesitas tener tu título de medicina verificado.'),
  PERFIL_NO_VERIFICADO: t('Solo se puede seguir a médicos con el título verificado.'),
  NO_PUEDES_SEGUIRTE: t('No puedes seguirte a ti mismo.'),
  DEMASIADOS_SEGUIMIENTOS: t('Has seguido a demasiados médicos en las últimas 24 horas. Inténtalo más tarde.'),
  404: t('Este perfil ya no está disponible.'),
}), () => t('No se pudo guardar el cambio. Inténtalo de nuevo.'));

export const mensajeErrorListaSeguimiento = mensajePor(() => ({
  PAGINA_INVALIDA: t('Esa página no existe.'),
  404: t('Este perfil no existe o ya no está disponible.'),
}), () => t('No se pudo cargar la lista.'));

export const mensajeErrorMedicos = mensajePor(() => ({}), () => t('No se pudo hacer la búsqueda.'));
