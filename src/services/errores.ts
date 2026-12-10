// Formato único de error de la API para las pantallas.
//
// Los servicios (src/services/*) nunca dejan salir un error de axios: lo convierten en
// `ErrorApi`, que solo lleva un mensaje legible, el estado HTTP y el código de la API. Así
// una pantalla puede mostrar `error.message` o registrarlo sin riesgo: el error de axios
// lleva `config.data` (la contraseña en el login) y `config.headers` (el token).
//
// Sin dependencias (ni axios ni React Native): se prueba con `npm test` en Node.

export const SIN_CONEXION = 'No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.';
export const ERROR_SERVIDOR = 'Error en el servidor. Inténtalo más tarde.';
export const ERROR_GENERICO = 'No se pudo completar la acción.';

// Códigos propios de la app (los demás los envía la API, p. ej. SESION_INVALIDA o NO_VERIFICADO).
export const CODIGO_SIN_CONEXION = 'SIN_CONEXION';
export const CODIGO_CANCELADA = 'CANCELADA';

export class ErrorApi extends Error {
  // Estado HTTP; 0 si no hubo respuesta (sin conexión, tiempo agotado o cancelada).
  readonly status: number;
  // Código de la API (`code` de la respuesta) o de la app (SIN_CONEXION, CANCELADA).
  readonly code?: string;

  constructor(mensaje: string, opciones: { status?: number; code?: string } = {}) {
    super(mensaje);
    this.name = 'ErrorApi';
    this.status = opciones.status ?? 0;
    this.code = opciones.code;
  }

  // Token caducado, anulado o de una sesión cerrada (401; versiones antiguas: 403 «Token inválido»).
  get sesionInvalida(): boolean {
    return this.status === 401 || (this.status === 403 && this.message === 'Token inválido');
  }

  get sinConexion(): boolean {
    return this.code === CODIGO_SIN_CONEXION;
  }

  get cancelada(): boolean {
    return this.code === CODIGO_CANCELADA;
  }
}

type ErrorAxiosMinimo = {
  name?: string;
  code?: string;
  message?: string;
  response?: { status?: number; data?: unknown };
};

// Convierte cualquier error (de axios o no) en un ErrorApi sin datos sensibles.
export function aErrorApi(error: unknown): ErrorApi {
  if (error instanceof ErrorApi) return error;
  const e = (error ?? {}) as ErrorAxiosMinimo;

  if (e.code === 'ERR_CANCELED' || e.name === 'CanceledError') {
    return new ErrorApi('Petición cancelada', { code: CODIGO_CANCELADA });
  }

  const status = e.response?.status;
  if (!status) return new ErrorApi(SIN_CONEXION, { code: CODIGO_SIN_CONEXION });

  const datos = (e.response?.data ?? {}) as { message?: unknown; code?: unknown };
  const mensajeApi = typeof datos.message === 'string' && datos.message.trim() ? datos.message : undefined;
  const mensaje = mensajeApi ?? (status >= 500 ? ERROR_SERVIDOR : ERROR_GENERICO);
  return new ErrorApi(mensaje, { status, code: typeof datos.code === 'string' ? datos.code : undefined });
}

// Texto para mostrar en una pantalla: el de la API, o el indicado si el error no es de la API.
export function mensajeDeError(error: unknown, porDefecto = ERROR_GENERICO): string {
  return error instanceof ErrorApi ? error.message : porDefecto;
}
