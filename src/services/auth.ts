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

  // Enlace del correo (/restablecer?token=, F10.03: ResetPasswordScreen). 400 sin code si el
  // enlace no vale o la contraseña es corta.
  restablecerPassword: (token: string, password: string) =>
    pedir(api.post<{ message: string }>('/auth/reset-password', { token, password })),

  // Verificación del email (F1.05). El enlace del correo (/verificar-email?token=) abre la app si
  // está instalada (enlaces universales, F10.03: VerifyEmailScreen) o la web.
  // 200 { message, emailVerifiedAt } (también si ya lo estaba); 400 ENLACE_INVALIDO.
  verificarEmail: (token: string) =>
    pedir(api.post<{ message: string; emailVerifiedAt: string }>('/auth/verify-email', { token })),

  // Reenvía el enlace (con sesión): 202 { message }; 409 EMAIL_YA_VERIFICADO,
  // 429 REENVIO_DEMASIADO_PRONTO (1 por minuto, 5 al día), 503 VERIFICACION_NO_DISPONIBLE.
  reenviarVerificacion: () => pedir(api.post<{ message: string }>('/auth/resend-verification')),

  // Cambio de contraseña con sesión (F1.06): 200 { message, token }. La API cierra TODAS las
  // sesiones; el token nuevo es el de esta y hay que guardarlo (AuthContext.changePassword).
  // 400 CONTRASENA_INCORRECTA / CONTRASENA_CORTA / MISMA_CONTRASENA / DATOS_INVALIDOS (no cierran la
  // sesión), 403 CUENTA_DEMO, 409 CAMBIO_SIMULTANEO (el token de esta sesión ya no vale).
  cambiarContrasena: (currentPassword: string, newPassword: string) =>
    pedir(api.post<{ message: string; token: string }>('/auth/change-password', { currentPassword, newPassword })),

  // Anula en el servidor un token que se está cerrando (ver sesion.ts) y, si se pasa, da de baja
  // el token de push de este dispositivo (F6.10).
  anularToken: async (token: string, pushToken?: string | null): Promise<void> => {
    await pedir(anularEnServidor(token, pushToken));
  },
};
