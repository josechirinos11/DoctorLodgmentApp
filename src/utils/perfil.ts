// Registro y perfil profesional (F1.12): validaciones y ayudas puras, iguales que las de la web
// (DoctorLodgmentFrontend: src/logica/perfil.js y src/logica/validacion.js) y con los límites de
// la API (F1.02, user.model.js). Sin dependencias: se prueba con `npm test` en Node.

export const MIN_PASSWORD = 6;
export const MAX_ESPECIALIDADES = 3;

const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type FormRegistro = {
  name: string;
  lastName: string;
  email: string;
  password: string;
  repassword: string;
  city: string;
  country: string;
  specialties: string[];
};

export const REGISTRO_VACIO: FormRegistro = {
  name: '',
  lastName: '',
  email: '',
  password: '',
  repassword: '',
  city: '',
  country: '',
  specialties: [],
};

// Primer fallo del formulario de registro, o null si se puede enviar (mismo orden que la web).
export function validarRegistro(d: FormRegistro): string | null {
  if (!d.name?.trim() || !d.lastName?.trim()) return 'Escribe tu nombre y tus apellidos.';
  if (!d.email?.trim() || !d.password) return 'Escribe tu correo y tu contraseña.';
  if (!CORREO.test(d.email.trim())) return 'Escribe un correo válido.';
  if (d.password.length < MIN_PASSWORD) return `La contraseña debe tener al menos ${MIN_PASSWORD} caracteres.`;
  if (d.password !== d.repassword) return 'Las contraseñas no coinciden.';
  if ((d.specialties ?? []).length > MAX_ESPECIALIDADES) return `Elige como mucho ${MAX_ESPECIALIDADES} especialidades.`;
  return null;
}

// Cuerpo de POST /auth/register: textos recortados y sin los opcionales vacíos.
export function datosRegistro(d: FormRegistro) {
  return {
    email: d.email.trim(),
    password: d.password,
    name: d.name.trim(),
    lastName: d.lastName.trim(),
    city: d.city.trim() || undefined,
    country: d.country.trim() || undefined,
    specialties: d.specialties.length ? [...d.specialties] : undefined,
  };
}

type EspecialidadCatalogo = { code: string; name?: { es?: string; en?: string } };

// Nombre de una especialidad por su código; si no está en el catálogo (o aún no ha cargado), el código.
export function nombreEspecialidad(catalogo: EspecialidadCatalogo[] | null | undefined, codigo: string): string {
  const s = (catalogo ?? []).find((e) => e.code === codigo);
  return s?.name?.es || s?.name?.en || codigo;
}

// Busca en el catálogo por nombre, sin distinguir mayúsculas ni tildes.
const normalizar = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
export function filtrarEspecialidades<T extends EspecialidadCatalogo>(catalogo: T[], texto: string): T[] {
  const q = normalizar(texto ?? '');
  if (!q) return catalogo;
  return catalogo.filter((e) => normalizar(e.name?.es || e.name?.en || e.code).includes(q));
}

// Añade o quita un valor de una lista sin repetir y sin pasar del máximo.
export function anadir(lista: string[], valor: string, max = Infinity): string[] {
  if (!valor || lista.includes(valor) || lista.length >= max) return lista;
  return [...lista, valor];
}
export const quitar = (lista: string[], valor: string): string[] => lista.filter((v) => v !== valor);

// F1.05: emailVerifiedAt null = pendiente; sin el campo = cuenta anterior, que no se bloquea.
export const emailPendiente = (usuario: { emailVerifiedAt?: string | null } | null | undefined): boolean =>
  usuario?.emailVerifiedAt === null;

type ErrorConCodigo = { status?: number; code?: string; message?: string };

// Mensaje para un fallo al reenviar el enlace. nginx (F1.07) responde 429 sin JSON: sin el
// código de la API, se explica igual.
export function mensajeReenvio(error: unknown, porDefecto: string): string {
  const e = (error ?? {}) as ErrorConCodigo;
  if (e.status === 429 && !e.code) return 'Demasiados intentos. Espera unos minutos y vuelve a probar.';
  return typeof e.message === 'string' && e.message && typeof e.status === 'number' ? e.message : porDefecto;
}

// ---------------------------------------------------------------------------------------------
// Perfil propio (F1.13): mismos límites y criterios que la web (src/logica/perfil.js,
// src/logica/validacion.js y src/logica/formato.js) y la API (F1.02, user.model.js).

export const MAX_IDIOMAS = 10;
export const LIMITES_PERFIL = { bio: 500, workplace: 150, licenseCountry: 100, licenseBody: 150, licenseNumber: 50 } as const;
export const IDIOMA_VALIDO = /^[a-z]{2,3}$/;

// Idiomas que se ofrecen (ISO 639-1), los mismos que la web. Los nombres van fijos: Hermes (el
// motor JS de la app) no trae `Intl.DisplayNames`, así que no se puede depender de él.
export const NOMBRES_IDIOMA: Record<string, string> = {
  es: 'Español', en: 'Inglés', fr: 'Francés', de: 'Alemán', it: 'Italiano', pt: 'Portugués', ca: 'Catalán',
  eu: 'Euskera', gl: 'Gallego', nl: 'Neerlandés', sv: 'Sueco', da: 'Danés', no: 'Noruego', fi: 'Finés',
  pl: 'Polaco', cs: 'Checo', sk: 'Eslovaco', hu: 'Húngaro', ro: 'Rumano', bg: 'Búlgaro', el: 'Griego',
  hr: 'Croata', sl: 'Esloveno', sr: 'Serbio', uk: 'Ucraniano', ru: 'Ruso', tr: 'Turco', ar: 'Árabe',
  he: 'Hebreo', fa: 'Persa', hi: 'Hindi', ur: 'Urdu', bn: 'Bengalí', zh: 'Chino', ja: 'Japonés',
  ko: 'Coreano', vi: 'Vietnamita', th: 'Tailandés', id: 'Indonesio', ms: 'Malayo', tl: 'Tagalo', sw: 'Suajili',
};
export const IDIOMAS = Object.keys(NOMBRES_IDIOMA);

type NombresIntl = { of(codigo: string): string | undefined };
type ConstructorNombres = new (locales: string[], opciones: { type: string }) => NombresIntl;
let nombresIntl: NombresIntl | null = null;
try {
  const DisplayNames = (globalThis as { Intl?: { DisplayNames?: ConstructorNombres } }).Intl?.DisplayNames;
  nombresIntl = DisplayNames ? new DisplayNames(['es'], { type: 'language' }) : null;
} catch {
  nombresIntl = null;
}

// «es» → «Español». Un código fuera de la lista: el nombre de Intl si lo hay; si no, en mayúsculas.
export function nombreIdioma(codigo: string): string {
  if (typeof codigo !== 'string' || !codigo) return '';
  if (NOMBRES_IDIOMA[codigo]) return NOMBRES_IDIOMA[codigo];
  let n = '';
  try {
    n = nombresIntl?.of(codigo) ?? '';
  } catch {
    n = '';
  }
  return n && n !== codigo ? n[0].toLocaleUpperCase('es') + n.slice(1) : codigo.toUpperCase();
}

export type OpcionLista = { valor: string; texto: string };

// Opciones del selector de idiomas, por nombre (incluye los ya elegidos que no estén en la lista).
export function opcionesIdioma(elegidos: string[] = []): OpcionLista[] {
  const codigos = [...new Set([...IDIOMAS, ...elegidos.filter((c) => IDIOMA_VALIDO.test(c))])];
  return codigos.map((c) => ({ valor: c, texto: nombreIdioma(c) })).sort((a, b) => a.texto.localeCompare(b.texto, 'es'));
}

// Filtra opciones por texto, sin distinguir mayúsculas ni tildes.
export function filtrarOpciones(opciones: OpcionLista[], busqueda: string): OpcionLista[] {
  const q = normalizar(busqueda ?? '');
  return q ? opciones.filter((o) => normalizar(o.texto).includes(q)) : opciones;
}

// Formulario de «Editar perfil»: datos personales, perfil profesional y colegiación (privada).
export const CAMPOS_PERSONALES = ['name', 'lastName', 'phone', 'city', 'country', 'address', 'idNumber'] as const;
export const CAMPOS_PROFESIONALES = ['workplace', 'bio'] as const;
export const CAMPOS_COLEGIACION = ['licenseCountry', 'licenseBody', 'licenseNumber'] as const;
const CAMPOS_TEXTO = [...CAMPOS_PERSONALES, ...CAMPOS_PROFESIONALES, ...CAMPOS_COLEGIACION];
export type CampoTextoPerfil = (typeof CAMPOS_TEXTO)[number];

export type FormPerfil = Record<CampoTextoPerfil, string> & { specialties: string[]; languages: string[] };

type UsuarioParcial = { [campo: string]: unknown } | null | undefined;

const comoTexto = (v: unknown): string => (typeof v === 'string' ? v : '');
const listaTextos = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x !== '') : []);

// Estado inicial del formulario a partir del usuario de la API (vacíos = '').
export function formPerfil(usuario: UsuarioParcial): FormPerfil {
  const datos = { specialties: listaTextos(usuario?.specialties), languages: listaTextos(usuario?.languages) } as FormPerfil;
  for (const k of CAMPOS_TEXTO) datos[k] = comoTexto(usuario?.[k]);
  return datos;
}

// Cuerpo de PUT /users/:id con los textos recortados (el email no se cambia aquí).
export function datosPerfilForm(form: FormPerfil): FormPerfil {
  const datos = { specialties: [...form.specialties], languages: [...form.languages] } as FormPerfil;
  for (const k of CAMPOS_TEXTO) datos[k] = comoTexto(form[k]).trim();
  return datos;
}

// ¿Hay cambios sin guardar? (compara lo que se enviaría).
export const hayCambios = (form: FormPerfil, usuario: UsuarioParcial): boolean =>
  JSON.stringify(datosPerfilForm(form)) !== JSON.stringify(datosPerfilForm(formPerfil(usuario)));

const NOMBRES_LIMITE: Record<keyof typeof LIMITES_PERFIL, string> = {
  bio: 'La biografía', workplace: 'El centro de trabajo', licenseCountry: 'El país de colegiación',
  licenseBody: 'El colegio u organismo', licenseNumber: 'El número de colegiado',
};

// Primer fallo del formulario, o null si se puede guardar. Nombre y apellidos no se pueden dejar
// vacíos (como en el registro); el resto, como validarPerfilProfesional de la web.
export function validarPerfil(d: FormPerfil): string | null {
  if (!d.name?.trim() || !d.lastName?.trim()) return 'Escribe tu nombre y tus apellidos.';
  const specialties = d.specialties ?? [];
  const languages = d.languages ?? [];
  if (specialties.length > MAX_ESPECIALIDADES) return `Elige como mucho ${MAX_ESPECIALIDADES} especialidades.`;
  if (languages.length > MAX_IDIOMAS) return `Elige como mucho ${MAX_IDIOMAS} idiomas.`;
  if (languages.some((c) => !IDIOMA_VALIDO.test(c))) return 'Hay un idioma no válido.';
  for (const k of Object.keys(LIMITES_PERFIL) as (keyof typeof LIMITES_PERFIL)[]) {
    if ((d[k] ?? '').trim().length > LIMITES_PERFIL[k]) return `${NOMBRES_LIMITE[k]} admite como máximo ${LIMITES_PERFIL[k]} caracteres.`;
  }
  return null;
}

// Imagen: solo cuenta si es una URL http(s) (las vacías son '').
export const esUrl = (url: unknown): url is string => typeof url === 'string' && /^https?:\/\//.test(url);

type ConNombre = { name?: string; lastName?: string } | null | undefined;
const partesNombre = (u: ConNombre) => [u?.name, u?.lastName].map((p) => (p ?? '').trim()).filter(Boolean);

export const nombreCompleto = (usuario: ConNombre): string => partesNombre(usuario).join(' ');

export const iniciales = (usuario: ConNombre): string =>
  (partesNombre(usuario).map((p) => p[0]).join('') || '?').slice(0, 2).toUpperCase();

// Verificación de la colegiación (como estadoVerificacion de la web): los usuarios anteriores a
// IMP-04 no tienen verificationStatus.
export type EstadoColegiacion = 'sin_titulo' | 'pendiente' | 'verificado' | 'rechazado';
export const TEXTO_VERIFICACION: Record<EstadoColegiacion, string> = {
  sin_titulo: 'Envía tu colegiación para verificar tu cuenta',
  pendiente: 'Colegiación en revisión',
  verificado: 'Colegiación verificada',
  rechazado: 'Verificación rechazada',
};

export function estadoVerificacion(
  usuario: { isActive?: boolean; verificationStatus?: string; titleMedicineImage?: string } | null | undefined,
): EstadoColegiacion {
  if (usuario?.isActive) return 'verificado';
  const s = usuario?.verificationStatus;
  if (s && s !== 'verificado' && s in TEXTO_VERIFICACION) return s as EstadoColegiacion;
  return esUrl(usuario?.titleMedicineImage) ? 'pendiente' : 'sin_titulo';
}

// ---------------------------------------------------------------------------------------------
// Cambio de contraseña con la sesión iniciada (F1.15, API F1.06). Mismas reglas, orden y textos
// que la web (F1.10: `validarCambioPassword` de src/logica/validacion.js y `mensajeCambioPassword`
// de src/logica/sesion.js).

export type FormCambioPassword = { actual: string; password: string; repassword: string };

export const CAMBIO_VACIO: FormCambioPassword = { actual: '', password: '', repassword: '' };

export const TEXTO_CORTA = `La contraseña debe tener al menos ${MIN_PASSWORD} caracteres.`;
export const TEXTO_MISMA = 'La contraseña nueva debe ser distinta de la actual.';

export function validarCambioPassword({ actual, password, repassword }: FormCambioPassword): string | null {
  if (!actual) return 'Escribe tu contraseña actual.';
  if (!password || password.length < MIN_PASSWORD) return TEXTO_CORTA;
  if (password !== repassword) return 'Las contraseñas no coinciden.';
  if (password === actual) return TEXTO_MISMA;
  return null;
}

// nginx limita los intentos (F1.07) y responde 429 sin el JSON de la API.
export const DEMASIADOS_INTENTOS = 'Demasiados intentos seguidos. Espera un minuto y vuelve a intentarlo.';
export const CAMBIO_GENERICO = 'No se pudo cambiar la contraseña.';

// Textos para los códigos de la API; los demás errores traen ya un mensaje claro de la API.
const TEXTOS: Record<string, string> = {
  CONTRASENA_INCORRECTA: 'La contraseña actual no es correcta.',
  CONTRASENA_CORTA: TEXTO_CORTA,
  MISMA_CONTRASENA: TEXTO_MISMA,
  CAMBIO_SIMULTANEO: 'La contraseña acaba de cambiar en otra sesión. Vuelve a iniciar sesión.',
};

export function mensajeCambioPassword(error: unknown): string {
  const e = (error ?? {}) as ErrorConCodigo;
  if (e.status === 429) return DEMASIADOS_INTENTOS;
  if (e.code && TEXTOS[e.code]) return TEXTOS[e.code];
  return typeof e.message === 'string' && e.message ? e.message : CAMBIO_GENERICO;
}

// 409: otra sesión cambió la contraseña a la vez y el token de esta ya no vale: hay que volver a entrar.
export const esCambioSimultaneo = (error: unknown): boolean =>
  (error as ErrorConCodigo | null)?.code === 'CAMBIO_SIMULTANEO';
