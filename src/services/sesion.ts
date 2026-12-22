import AsyncStorage from '@react-native-async-storage/async-storage';
import axios, { AxiosError } from 'axios';
import * as SecureStore from 'expo-secure-store';

import { API_URL } from '../config/entorno';
import { idPeticion } from './capturaErrores';
import { ErrorApi } from './errores';

// Sesión segura de la app.
//
// - El token vive en expo-secure-store (Keychain en iOS, Keystore en Android), cifrado y
//   solo para este dispositivo. Antes estaba en AsyncStorage, que es un fichero sin cifrar.
// - Las peticiones van por un cliente propio (`api`), no por los valores globales de axios:
//   así el token solo viaja a la API de DoctorLodgment.
// - Un 401 de sesión inválida en cualquier petición cierra la sesión (avisa al contexto).
// - La URL de la API sale de `src/config/entorno.ts` (configurable por entorno).
// - Nada de lo que se registra en logs lleva contraseña, token ni datos personales.
// - Las pantallas no usan `api` directamente: llaman a los servicios por dominio
//   (auth.ts, usuarios.ts, alojamientos.ts...), que devuelven datos tipados y errores ErrorApi.

const CLAVE = 'doctorlodgment.token';
const CLAVE_ANTIGUA = 'token'; // AsyncStorage, versiones anteriores de la app

const OPCIONES: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

let tokenEnMemoria: string | null = null;
let alSesionInvalida: () => void = () => {};
let alEmailNoVerificado: () => void = () => {};
const oyentesToken = new Set<() => void>();
const avisarCambioToken = () => { for (const fn of [...oyentesToken]) fn(); };

export const almacenToken = {
  async leer(): Promise<string | null> {
    if (tokenEnMemoria) return tokenEnMemoria;
    tokenEnMemoria = await SecureStore.getItemAsync(CLAVE, OPCIONES);
    if (!tokenEnMemoria) {
      // Migración: una instalación anterior dejó el token en AsyncStorage sin cifrar.
      // Se mueve al almacén seguro y se borra de AsyncStorage.
      const antiguo = await AsyncStorage.getItem(CLAVE_ANTIGUA);
      if (antiguo) {
        await SecureStore.setItemAsync(CLAVE, antiguo, OPCIONES);
        tokenEnMemoria = antiguo;
      }
      await AsyncStorage.removeItem(CLAVE_ANTIGUA);
    }
    return tokenEnMemoria;
  },
  // El token ya leído (o guardado) en esta ejecución, sin ir al almacén: con sesión abierta siempre
  // está (lo usa el socket de tiempo real, que necesita leerlo de forma síncrona).
  actual(): string | null {
    return tokenEnMemoria;
  },
  async guardar(token: string): Promise<void> {
    const cambia = token !== tokenEnMemoria;
    tokenEnMemoria = token;
    await SecureStore.setItemAsync(CLAVE, token, OPCIONES);
    if (cambia) avisarCambioToken();
  },
  async borrar(): Promise<void> {
    const habia = tokenEnMemoria !== null;
    tokenEnMemoria = null;
    if (habia) avisarCambioToken();
    await SecureStore.deleteItemAsync(CLAVE, OPCIONES);
    await AsyncStorage.removeItem(CLAVE_ANTIGUA);
  },
};

export const alInvalidarSesion = (fn: () => void) => { alSesionInvalida = fn; };
// Avisa cuando se guarda un token distinto o se borra (p. ej. tras cambiar la contraseña, el socket
// de tiempo real se rehace con el nuevo). Devuelve la baja.
export const alCambiarToken = (fn: () => void) => {
  oyentesToken.add(fn);
  return () => { oyentesToken.delete(fn); };
};
// La API respondió 403 EMAIL_NO_VERIFICADO (F1.05): el contexto muestra el aviso con reenvío.
export const alFaltarEmailVerificado = (fn: () => void) => { alEmailNoVerificado = fn; };

// El backend responde 401 { message: 'Token inválido' } a una sesión cerrada, anulada o
// caducada (y las versiones anteriores, 403 con ese mensaje).
export function esSesionInvalida(error: unknown): boolean {
  if (error instanceof ErrorApi) return error.sesionInvalida;
  const e = error as AxiosError<{ message?: string }>;
  const status = e?.response?.status;
  return status === 401 || (status === 403 && e?.response?.data?.message === 'Token inválido'); // i18n-ignorar (texto de la API)
}

// Lo único que se puede registrar de un error: estado y mensaje de la API. Nunca el
// objeto de axios entero, que lleva `config.data` (con la contraseña en el login) y
// `config.headers` (con el token).
export function describirError(error: unknown): string {
  if (error instanceof ErrorApi) return error.status ? `${error.status} ${error.message}` : error.message;
  const e = error as AxiosError<{ message?: string }>;
  const status = e?.response?.status;
  const mensaje = e?.response?.data?.message || e?.message || 'Error desconocido'; // i18n-ignorar (solo para registros)
  return status ? `${status} ${mensaje}` : mensaje;
}

const SIN_SESION = new Set(['/auth/login', '/auth/register']);

// eslint-disable-next-line import/no-named-as-default-member -- uso documentado de axios (instancia propia)
export const api = axios.create({ baseURL: API_URL, timeout: 15000 });

api.interceptors.request.use(async (config) => {
  // El login y el registro van sin sesión: con un token viejo guardado (arranque sin conexión), una
  // contraseña mala daría un 401 «con sesión» que borraría el token y recargaría el login.
  const token = SIN_SESION.has(config.url ?? '') ? null : await almacenToken.leer();
  if (token && !config.headers.Authorization) config.headers.Authorization = `Bearer ${token}`; // i18n-ignorar
  // F9.10: con la captura de errores activa, cada petición lleva su id para enlazar el error de la app
  // con el de la API en Sentry (sin captura no se añade nada).
  const id = idPeticion();
  if (id && !config.headers['X-Request-Id']) config.headers['X-Request-Id'] = id;
  return config;
});

api.interceptors.response.use(undefined, async (error) => {
  // Solo si la petición llevaba sesión: un 401 del login (credenciales malas) no es esto.
  const conSesion = Boolean(error?.config?.headers?.Authorization);
  if (conSesion && esSesionInvalida(error)) {
    await almacenToken.borrar();
    alSesionInvalida();
  } else if (error?.response?.status === 403 && error?.response?.data?.code === 'EMAIL_NO_VERIFICADO') {
    alEmailNoVerificado();
  }
  return Promise.reject(error);
});

// Anula en el servidor el token que se está cerrando. Va con ese token explícito porque
// la copia local se borra antes de llamar. Si falla (sin conexión), la sesión local se
// cierra igual. `pushToken` (F6.10): el token de push de este dispositivo, para que la API lo borre
// también (ya borra el registrado con esta sesión aunque no se mande).
export function anularEnServidor(token: string, pushToken?: string | null) {
  return axios.post<void>(`${API_URL}/auth/logout`, pushToken ? { pushToken } : null, {
    headers: { Authorization: `Bearer ${token}` }, // i18n-ignorar
    timeout: 5000,
  });
}
