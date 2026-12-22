import { mesLargo, t, tn } from '../i18n';
import type { FiltrosGrupos } from '../types';
import { nombreGrupo } from './publicaciones';

// Grupos por especialidad (F5.13; mismos criterios que la web, src/logica/grupos.js de F5.09). Lógica
// pura: se prueba con `npm test`. Textos con t() (F9.11).
// API (F5.04): GET /groups?mine=&q=&specialty=&page= (20 por página, orden del catálogo) y
// GET /groups/:id → grupo con membersCount, member, memberSince y suggested; POST|DELETE
// /groups/:id/membership → { member, membersCount }; GET /groups/:id/members|posts?page=.

// Mismos límites que la API (q se recorta a 100 caracteres).
export const MAX_TEXTO_GRUPOS = 100;
// Pausa al escribir en el buscador antes de pedir (no una petición por letra).
export const PAUSA_BUSQUEDA_GRUPOS_MS = 500;
// Grupos que se enseñan en el bloque «Tus grupos» de Inicio.
export const MAX_DESTACADOS_INICIO = 6;
const CODIGO_ESPECIALIDAD = /^[a-z][a-z0-9_]{0,59}$/;

type UsuarioSesion = {
  _id?: string;
  isActive?: boolean;
  role?: string;
  emailVerifiedAt?: string | null;
  specialties?: string[];
} | null | undefined;

type GrupoBase = {
  _id: string;
  kind?: string;
  specialty?: string;
  member?: boolean;
  membersCount?: number;
  memberSince?: string | null;
  suggested?: boolean;
  isActive?: boolean;
};

const contador = (n: unknown): number => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);

// Nombre del grupo en el idioma de la app (si falta, el del otro idioma): el de utils/publicaciones.ts.
export { nombreGrupo };

// Filtros del listado tal como se escriben en la pantalla.
export type FormGrupos = { q: string; specialty: string; mine: boolean };
export const FORM_GRUPOS_VACIO: FormGrupos = { q: '', specialty: '', mine: false };

// Filtros → consulta de GET /groups: sin vacíos, con el texto recortado y la página si es > 1.
export function consultaGrupos(form: Partial<FormGrupos>, pagina = 1): FiltrosGrupos {
  const salida: FiltrosGrupos = {};
  const q = String(form.q ?? '').trim().replace(/\s+/g, ' ').slice(0, MAX_TEXTO_GRUPOS);
  if (q) salida.q = q;
  if (form.specialty && CODIGO_ESPECIALIDAD.test(form.specialty)) salida.specialty = form.specialty;
  if (form.mine === true) salida.mine = 'true';
  if (Number.isInteger(pagina) && pagina > 1) salida.page = pagina;
  return salida;
}
export const hayFiltrosGrupos = (form: Partial<FormGrupos>): boolean => Object.keys(consultaGrupos(form)).length > 0;

// ?mine=1 en la ruta /grupos (enlace «Ver todos» del bloque de Inicio).
export const esSoloMios = (valor: unknown): boolean => {
  const v = Array.isArray(valor) ? valor[0] : valor;
  return v === '1' || v === 'true' || v === true;
};

export const textoMiembros = (n: unknown): string => tn(contador(n), '1 miembro', '{n} miembros');
export const textoTotalGrupos = (n: unknown): string => tn(contador(n), '1 grupo', '{n} grupos');
// En las filas (compacto) «Salir», para dejar sitio a nombres largos como el de Dermatología.
export const textoBotonGrupo = (member: boolean, compacto = false): string => (member ? (compacto ? t('Salir') : t('Salir del grupo')) : t('Unirme'));

// «Miembro desde el 3 de diciembre de 2026» (sin Intl: Hermes no lo tiene completo; hora local).
export function textoMiembroDesde(iso: string | null | undefined): string {
  const d = new Date(iso ?? '');
  if (!iso || Number.isNaN(d.getTime())) return t('Eres miembro');
  return t('Miembro desde el {dia} de {mes} de {anio}', { dia: d.getDate(), mes: mesLargo(d.getMonth()), anio: d.getFullYear() });
}

// Por qué no puede unirse (null si puede). La API pide email y título verificados; salir, siempre.
export function motivoSinUnirse(usuario: UsuarioSesion): string | null {
  if (!usuario) return t('Inicia sesión para unirte a grupos.');
  // F1.05: emailVerifiedAt null = pendiente; sin el campo = cuenta anterior, que no se bloquea.
  if (usuario.emailVerifiedAt === null) return t('Confirma tu email para unirte a grupos.');
  if (!usuario.isActive) return t('Para unirte a grupos necesitas tener tu título de medicina verificado.');
  return null;
}

// ¿Se pinta el botón? Salir siempre; unirse solo a un grupo activo.
export const muestraBotonGrupo = (grupo: GrupoBase | null | undefined): boolean =>
  Boolean(grupo?._id) && (Boolean(grupo?.member) || grupo?.isActive !== false);

// Grupo con la respuesta de unirse/salir ({ member, membersCount }). memberSince: se conserva si ya lo
// era (o ahora, si acaba de entrar); suggested: es de una de mis especialidades y ya no soy miembro.
export function conRespuestaMembresia<T extends GrupoBase>(
  grupo: T,
  r: { member?: boolean; membersCount?: number } | null | undefined,
  usuario: UsuarioSesion,
  ahora: Date = new Date(),
): T {
  const member = Boolean(r?.member);
  const mias = new Set(usuario?.specialties ?? []);
  return {
    ...grupo,
    member,
    membersCount: contador(r?.membersCount ?? grupo.membersCount),
    memberSince: member ? (grupo.memberSince ?? ahora.toISOString()) : null,
    suggested: !member && grupo.kind === 'especialidad' && mias.has(grupo.specialty ?? ''),
  };
}

// Aplica los cambios de membresía conocidos (id → grupo) a una lista de la API.
export const conCambiosGrupos = <T extends GrupoBase>(grupos: readonly T[], cambios: Record<string, Partial<T>>): T[] =>
  grupos.map((g) => (cambios[g._id] ? { ...g, ...cambios[g._id] } : g));

// Publicar en el grupo: miembros (y el administrador, que no lo necesita), en un grupo activo.
export const puedePublicarEnGrupo = (grupo: GrupoBase | null | undefined, usuario: UsuarioSesion): boolean =>
  Boolean(grupo && grupo.isActive !== false && (grupo.member || usuario?.role === 'admin'));

// Texto en lugar del botón de publicar del grupo (null si puede publicar).
export function motivoSinPublicarEnGrupo(grupo: GrupoBase | null | undefined, usuario: UsuarioSesion): string | null {
  if (!grupo) return null;
  if (grupo.isActive === false) return t('Este grupo está desactivado: no admite miembros ni publicaciones nuevas.');
  if (puedePublicarEnGrupo(grupo, usuario)) return null;
  return motivoSinUnirse(usuario) ?? t('Únete al grupo para publicar en él.');
}

// Sugeridos: los de mis especialidades (una consulta por especialidad) a los que no pertenezco, sin repetir.
export function sugeridosDe<T extends GrupoBase>(listas: readonly (readonly T[])[]): T[] {
  const vistos = new Set<string>();
  const salida: T[] = [];
  for (const g of listas.flat()) {
    if (!g?._id || !g.suggested || vistos.has(g._id)) continue;
    vistos.add(g._id);
    salida.push(g);
  }
  return salida;
}

// Especialidades para pedir sugeridos (códigos válidos, sin repetir).
export const especialidadesParaSugerir = (usuario: UsuarioSesion): string[] =>
  [...new Set((usuario?.specialties ?? []).filter((s) => CODIGO_ESPECIALIDAD.test(s)))];

// Inicio: los primeros grupos (el orden del catálogo) y cuántos quedan fuera.
export function destacadosInicio<T>(respuesta: { resultados?: T[]; total?: number } | null | undefined, max = MAX_DESTACADOS_INICIO) {
  const grupos = respuesta?.resultados ?? [];
  const total = Math.max(contador(respuesta?.total), grupos.length);
  const visibles = grupos.slice(0, max);
  return { grupos: visibles, resto: total - visibles.length };
}

// Grupos del formulario de publicar: los míos y, si llega uno por parámetro (desde su página) que no
// está entre ellos, ese también si puedo publicar en él (soy miembro o administrador) y está activo.
export function conGrupoInicial<T extends GrupoBase>(mios: readonly T[], inicial: T | null | undefined, esAdmin: boolean): T[] {
  if (!inicial?._id || mios.some((g) => g._id === inicial._id)) return [...mios];
  if (inicial.isActive === false || !(inicial.member || esAdmin)) return [...mios];
  return [inicial, ...mios];
}

// La publicación recién hecha, ¿es de este grupo? (desde el formulario se puede cambiar de grupo).
export const esDelGrupo = (publicacion: { group?: { _id?: string } | null } | null | undefined, grupoId: string): boolean =>
  Boolean(grupoId && publicacion?.group?._id === grupoId);

// ── Errores (ErrorApi de services/errores.ts, comprobado por forma para no importar nada) ──
type ErrorConCodigo = { name?: string; message?: string; status?: number; code?: string };

// Los textos van en funciones (se calculan al usarlos, en el idioma activo).
const mensajePor = (textos: () => Record<string, string>, porDefecto: () => string) => (error: unknown): string => {
  const e = (error ?? {}) as ErrorConCodigo;
  if (e.status === 429 && !e.code) return t('Demasiadas peticiones seguidas. Espera un momento e inténtalo de nuevo.');
  const propios = textos();
  if (e.code && propios[e.code]) return propios[e.code];
  if ((e.status === 404 || e.status === 400) && propios[404]) return propios[404];
  return (e.name === 'ErrorApi' && e.message) || porDefecto();
};

export const mensajeErrorMembresia = mensajePor(() => ({
  EMAIL_NO_VERIFICADO: t('Confirma tu email para unirte a grupos.'),
  NO_VERIFICADO: t('Para unirte a grupos necesitas tener tu título de medicina verificado.'),
  GRUPO_INACTIVO: t('Este grupo ya no admite miembros nuevos.'),
  GRUPO_PRIVADO: t('Este grupo es privado.'),
  404: t('Este grupo ya no está disponible.'),
}), () => t('No se pudo guardar el cambio. Inténtalo de nuevo.'));

export const mensajeErrorGrupos = mensajePor(() => ({
  PAGINA_INVALIDA: t('Esa página no existe.'),
  FILTRO_INVALIDO: t('Revisa los filtros de la búsqueda.'),
}), () => t('No se pudieron cargar los grupos.'));

// Texto en español (clave); en pantalla, `textoGrupoNoDisponible()` (traducido).
export const GRUPO_NO_DISPONIBLE = 'Este grupo no existe o ya no está disponible.'; // i18n-ignorar
export const textoGrupoNoDisponible = (): string => t('Este grupo no existe o ya no está disponible.');
export const mensajeErrorGrupo = mensajePor(() => ({ 404: textoGrupoNoDisponible() }), () => t('No se pudo cargar el grupo.'));
export const esGrupoNoDisponible = (error: unknown): boolean => {
  const s = (error as ErrorConCodigo | null)?.status;
  return s === 404 || s === 400;
};

export const mensajeErrorMiembros = mensajePor(() => ({
  SOLO_MIEMBROS: t('Solo los miembros pueden ver quién está en este grupo.'),
  404: t('Este grupo ya no está disponible.'),
}), () => t('No se pudieron cargar los miembros.'));

export const mensajeErrorPublicacionesGrupo = mensajePor(() => ({
  SOLO_MIEMBROS: t('Solo los miembros pueden ver lo que se publica en este grupo.'),
  PAGINA_INVALIDA: t('Esa página no existe.'),
  404: t('Este grupo ya no está disponible.'),
}), () => t('No se pudieron cargar las publicaciones.'));
