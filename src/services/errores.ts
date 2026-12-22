// Formato único de error de la API para las pantallas.
//
// Los servicios (src/services/*) nunca dejan salir un error de axios: lo convierten en
// `ErrorApi`, que solo lleva un mensaje legible, el estado HTTP y el código de la API. Así
// una pantalla puede mostrar `error.message` o registrarlo sin riesgo: el error de axios
// lleva `config.data` (la contraseña en el login) y `config.headers` (el token).
//
// Sin dependencias (ni axios ni React Native): se prueba con `npm test` en Node.
//
// Idiomas (F9.11): la API responde en español; en inglés `message` es la traducción de su `code`
// (src/i18n/en/erroresApi.ts, la misma que la web) y el texto original queda en `textoApi` (para
// comparar con un texto de la API, usar `textoApi` o, mejor, `code`).
import { mensajeApi, t } from '../i18n';

// Textos en español (las claves del diccionario); en pantalla salen ya traducidos.
export const SIN_CONEXION = 'No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.'; // i18n-ignorar
export const ERROR_SERVIDOR = 'Error en el servidor. Inténtalo más tarde.'; // i18n-ignorar
export const ERROR_GENERICO = 'No se pudo completar la acción.'; // i18n-ignorar
const textoSinConexion = () => t('No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.');
const textoErrorServidor = () => t('Error en el servidor. Inténtalo más tarde.');
const textoErrorGenerico = () => t('No se pudo completar la acción.');

// Códigos propios de la app (los demás los envía la API, p. ej. SESION_INVALIDA o NO_VERIFICADO).
export const CODIGO_SIN_CONEXION = 'SIN_CONEXION';
export const CODIGO_CANCELADA = 'CANCELADA';

export class ErrorApi extends Error {
  // Estado HTTP; 0 si no hubo respuesta (sin conexión, tiempo agotado o cancelada).
  readonly status: number;
  // Código de la API (`code` de la respuesta) o de la app (SIN_CONEXION, CANCELADA).
  readonly code?: string;
  // Mensaje original de la API (en español), si lo hubo; `message` es el texto para mostrar.
  readonly textoApi?: string;

  constructor(mensaje: string, opciones: { status?: number; code?: string; textoApi?: string } = {}) {
    super(mensaje);
    this.name = 'ErrorApi';
    this.status = opciones.status ?? 0;
    this.code = opciones.code;
    this.textoApi = opciones.textoApi;
  }

  // Token caducado, anulado o de una sesión cerrada (401; versiones antiguas: 403 «Token inválido»).
  get sesionInvalida(): boolean {
    return this.status === 401 || (this.status === 403 && (this.textoApi ?? this.message) === 'Token inválido'); // i18n-ignorar (texto de la API)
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
    return new ErrorApi(t('Petición cancelada'), { code: CODIGO_CANCELADA });
  }

  const status = e.response?.status;
  if (!status) return new ErrorApi(textoSinConexion(), { code: CODIGO_SIN_CONEXION });

  const datos = (e.response?.data ?? {}) as { message?: unknown; code?: unknown };
  const textoApi = typeof datos.message === 'string' && datos.message.trim() ? datos.message : undefined;
  const code = typeof datos.code === 'string' ? datos.code : undefined;
  const mensaje = textoApi ? mensajeApi(textoApi, code) : (status >= 500 ? textoErrorServidor() : textoErrorGenerico());
  return new ErrorApi(mensaje, { status, code, textoApi });
}

// Texto para mostrar en una pantalla: el de la API, o el indicado si el error no es de la API.
export function mensajeDeError(error: unknown, porDefecto?: string): string {
  return error instanceof ErrorApi ? error.message : (porDefecto ?? textoErrorGenerico());
}
