import type { EstadoLegal, VersionesLegales } from './legal';

// Usuarios tal como los devuelve la API (DoctorLodgmentNODEjs: models/user.model.js).
//
// - Fechas: cadenas ISO 8601 (así las serializa MongoDB/Express).
// - Un dato sin rellenar es '' (también las imágenes) y la galería vacía es [] (F0.06).
//   Para saber si hay imagen, comprobar que es una URL http(s).
// - La API nunca envía la contraseña ni los publicId de Cloudinary (F0.05). Las respuestas
//   llevan además campos internos (`__v`) que la app no usa.
// - Perfil profesional (F1.02): especialidades por CÓDIGO del catálogo (GET /specialties, máx. 3),
//   idiomas ISO 639-1 (máx. 10), biografía (500) y centro (150). La colegiación es PRIVADA:
//   solo la ve el propio usuario (y un admin).

export type Rol = 'user' | 'admin';

export const ESTADOS_VERIFICACION = ['sin_titulo', 'pendiente', 'verificado', 'rechazado'] as const;
export type EstadoVerificacion = (typeof ESTADOS_VERIFICACION)[number];

// El usuario con sesión: GET /auth/profile, PUT /users/:id, POST /auth/register.
export type Usuario = {
  _id: string;
  email: string;
  name: string;
  lastName: string;
  address: string;
  phone: string;
  city: string;
  country: string;
  idNumber: string;
  // Verificado: un administrador ha revisado su título.
  isActive: boolean;
  role: Rol;
  gallery: string[];
  profileImage: string;
  // Título antiguo con URL pública (anterior a F1.03); solo se lee para el estado de verificación.
  titleMedicineImage: string;
  verificationStatus: EstadoVerificacion;
  // Motivo del rechazo (o '').
  verificationNote: string;
  verifiedAt?: string;
  verifiedBy?: string;
  // Perfil profesional (F1.02).
  specialties: string[];
  bio: string;
  languages: string[];
  workplace: string;
  licenseCountry: string;
  licenseBody: string;
  licenseNumber: string;
  // Email confirmado (F1.05): fecha ISO; null = pendiente; sin el campo = cuenta anterior a la
  // verificación, que no se bloquea. Usar `emailPendiente()` de utils/perfil.ts.
  emailVerifiedAt?: string | null;
  // Solo viene (y a true) en las cuentas de demostración (F0.07).
  esDemo?: boolean;
  // Términos y privacidad aceptados (F8.03): solo en el propio usuario. `legal.pending` = hay que
  // pedirle que acepte las versiones vigentes antes de seguir (PuertaLegal, F8.07).
  legal?: EstadoLegal;
  createdAt: string;
  updatedAt: string;
};

// Lo que cualquier usuario con sesión puede ver de otro (CAMPOS_PUBLICOS de la API):
// nunca email, teléfono, dirección, DNI, la imagen del título ni la colegiación.
export type UsuarioPublico = Pick<
  Usuario,
  | '_id' | 'name' | 'lastName' | 'city' | 'country' | 'profileImage' | 'gallery' | 'isActive' | 'createdAt'
  | 'specialties' | 'bio' | 'languages' | 'workplace'
> & {
  // F8.04: cuenta borrada (chat, valoraciones y estancias la mandan como «Usuario eliminado»; en las
  // estancias con _id null). Ver esCuentaBorrada de utils/legal.ts.
  cuentaBorrada?: boolean;
};

export type CampoColegiacion = 'licenseCountry' | 'licenseBody' | 'licenseNumber';

// Campos que el propio usuario puede cambiar en PUT /users/:id (el resto se ignora).
// Las especialidades y los idiomas se validan en la API (400 con el motivo).
export type DatosPerfil = Partial<
  Pick<
    Usuario,
    | 'name' | 'lastName' | 'address' | 'phone' | 'city' | 'country' | 'idNumber'
    | 'specialties' | 'bio' | 'languages' | 'workplace' | CampoColegiacion
  >
>;

// POST /auth/register: contraseña de 6 caracteres como mínimo; role, isActive y
// emailVerifiedAt (null: pendiente) los fija el servidor, que envía el correo de verificación.
export type DatosRegistro = DatosPerfil & {
  email: string;
  password: string;
  // Versiones de GET /legal que el usuario ha aceptado (obligatorio desde F8.03: si no, 400).
  legal: VersionesLegales;
};

// El título antiguo (`titleMedicineImage`) no se toca desde la app: la verificación va por
// /verification (F1.14).
export type TipoImagenUsuario = 'profileImage' | 'gallery';
