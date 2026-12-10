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
