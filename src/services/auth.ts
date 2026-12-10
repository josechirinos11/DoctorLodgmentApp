import type { DatosRegistro, Usuario } from '../types';
import { pedir } from './peticion';
import { anularEnServidor, api } from './sesion';

// Autenticación (/auth). Guardar o borrar el token es cosa de AuthContext (almacenToken).

export const authService = {
  // { token } si las credenciales son válidas; 401 «Credenciales inválidas» si no.
  login: (email: string, password: string) =>
    pedir(api.post<{ token: string }>('/auth/login', { email, password })),

  // Crea la cuenta y devuelve la sesión ya abierta; 409 si el email ya está registrado.
  registro: (datos: DatosRegistro) =>
    pedir(api.post<{ token: string; user: Usuario }>('/auth/register', datos)),

  // Usuario con sesión, siempre actual desde la base de datos.
  perfil: (signal?: AbortSignal) => pedir(api.get<Usuario>('/auth/profile', { signal })),

  // Respuesta neutra (exista o no el email); 503 RESET_NO_DISPONIBLE sin correo configurado.
  olvidePassword: (email: string) =>
    pedir(api.post<{ message: string }>('/auth/forgot-password', { email })),

  restablecerPassword: (token: string, password: string) =>
    pedir(api.post<{ message: string }>('/auth/reset-password', { token, password })),

  // Anula en el servidor un token que se está cerrando (ver sesion.ts).
  anularToken: async (token: string): Promise<void> => {
    await pedir(anularEnServidor(token));
  },
};
