// Usuarios tal como los devuelve la API (DoctorLodgmentNODEjs: models/user.model.js).
//
// - Fechas: cadenas ISO 8601 (así las serializa MongoDB/Express).
// - Un dato sin rellenar es '' (también las imágenes) y la galería vacía es [] (F0.06).
//   Para saber si hay imagen, comprobar que es una URL http(s).
// - La API nunca envía la contraseña ni los publicId de Cloudinary (F0.05). Las respuestas
//   llevan además campos internos (`__v`, `sessionVersion`) que la app no usa.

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
  titleMedicineImage: string;
  verificationStatus: EstadoVerificacion;
  // Motivo del rechazo (o '').
  verificationNote: string;
  verifiedAt?: string;
  verifiedBy?: string;
  createdAt: string;
  updatedAt: string;
};

// Lo que cualquier usuario con sesión puede ver de otro (CAMPOS_PUBLICOS de la API):
// nunca email, teléfono, dirección, DNI ni la imagen del título.
export type UsuarioPublico = Pick<
  Usuario,
  '_id' | 'name' | 'lastName' | 'city' | 'country' | 'profileImage' | 'gallery' | 'isActive' | 'createdAt'
>;

// Campos que el propio usuario puede cambiar en PUT /users/:id (el resto se ignora).
export type DatosPerfil = Partial<
  Pick<Usuario, 'name' | 'lastName' | 'address' | 'phone' | 'city' | 'country' | 'idNumber'>
>;

// POST /auth/register: contraseña de 6 caracteres como mínimo; role e isActive los fija el servidor.
export type DatosRegistro = DatosPerfil & {
  email: string;
  password: string;
};

export type TipoImagenUsuario = 'profileImage' | 'titleMedicineImage' | 'gallery';
