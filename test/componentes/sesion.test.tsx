// Sesión segura (src/services/sesion.ts): token en el almacén seguro, migración desde AsyncStorage,
// cabecera solo hacia la API y cierre de sesión ante un 401 con sesión.
import AsyncStorage from '@react-native-async-storage/async-storage';

import { authService } from '../../src/services/auth';
import { ErrorApi } from '../../src/services/errores';
import { alCambiarToken, alFaltarEmailVerificado, alInvalidarSesion, almacenToken, api as cliente } from '../../src/services/sesion';
import { usuariosService } from '../../src/services/usuarios';
import { almacenSeguro, CLAVE_TOKEN, respuesta, simularApi, SIN_RED } from './entorno';

describe('almacenToken', () => {
  test('guarda el token en el almacén seguro y lo lee de memoria después', async () => {
    await almacenToken.guardar('tok-1');
    expect(almacenSeguro().get(CLAVE_TOKEN)).toBe('tok-1');
    expect(almacenToken.actual()).toBe('tok-1');
    almacenSeguro().delete(CLAVE_TOKEN);
    expect(await almacenToken.leer()).toBe('tok-1');
  });

  test('borrar lo quita del almacén, de la memoria y la copia antigua de AsyncStorage', async () => {
    await almacenToken.guardar('tok-1');
    await AsyncStorage.setItem('token', 'antiguo');
    await almacenToken.borrar();
    expect(almacenSeguro().has(CLAVE_TOKEN)).toBe(false);
    expect(almacenToken.actual()).toBeNull();
    expect(await AsyncStorage.getItem('token')).toBeNull();
  });

  test('migra el token de una instalación antigua (AsyncStorage sin cifrar) al almacén seguro', async () => {
    await AsyncStorage.setItem('token', 'antiguo');
    expect(await almacenToken.leer()).toBe('antiguo');
    expect(almacenSeguro().get(CLAVE_TOKEN)).toBe('antiguo');
    expect(await AsyncStorage.getItem('token')).toBeNull();
  });

  test('avisa a los oyentes solo cuando el token cambia o se borra', async () => {
    const oyente = jest.fn();
    const baja = alCambiarToken(oyente);
    await almacenToken.guardar('tok-1');
    await almacenToken.guardar('tok-1');
    await almacenToken.guardar('tok-2');
    await almacenToken.borrar();
    expect(oyente).toHaveBeenCalledTimes(3);
    baja();
    await almacenToken.guardar('tok-3');
    expect(oyente).toHaveBeenCalledTimes(3);
  });
});

describe('cliente de la API', () => {
  test('añade el token guardado en la cabecera Authorization', async () => {
    const api = simularApi({ 'GET /auth/profile': { _id: 'u1' } });
    await almacenToken.guardar('tok-1');
    await authService.perfil();
    expect(api.de('GET', '/auth/profile')[0].autorizacion).toBe('Bearer tok-1');
  });

  test('sin sesión, la petición sale sin cabecera', async () => {
    const api = simularApi({ 'POST /auth/login': { token: 'nuevo' } });
    await authService.login('a@b.test', 'secreta');
    expect(api.de('POST', '/auth/login')[0].autorizacion).toBeUndefined();
    expect(api.de('POST', '/auth/login')[0].datos).toEqual({ email: 'a@b.test', password: 'secreta' });
  });

  test('un 401 con sesión borra el token y avisa al contexto', async () => {
    simularApi({ 'GET /auth/profile': respuesta(401, { message: 'Token inválido' }) });
    const alInvalidar = jest.fn();
    alInvalidarSesion(alInvalidar);
    await almacenToken.guardar('tok-1');
    const error = await authService.perfil().catch((e) => e);
    expect(error).toBeInstanceOf(ErrorApi);
    expect(error.sesionInvalida).toBe(true);
    expect(alInvalidar).toHaveBeenCalledTimes(1);
    expect(almacenSeguro().has(CLAVE_TOKEN)).toBe(false);
    expect(almacenToken.actual()).toBeNull();
  });

  test('versiones antiguas de la API: 403 «Token inválido» también cierra la sesión', async () => {
    simularApi({ 'GET /auth/profile': respuesta(403, { message: 'Token inválido' }) });
    const alInvalidar = jest.fn();
    alInvalidarSesion(alInvalidar);
    await almacenToken.guardar('tok-1');
    await expect(authService.perfil()).rejects.toBeInstanceOf(ErrorApi);
    expect(alInvalidar).toHaveBeenCalledTimes(1);
  });

  test('un 401 del login (credenciales malas, sin sesión) no cierra nada', async () => {
    simularApi({ 'POST /auth/login': respuesta(401, { message: 'Credenciales inválidas' }) });
    const alInvalidar = jest.fn();
    alInvalidarSesion(alInvalidar);
    await expect(authService.login('a@b.test', 'mala')).rejects.toMatchObject({ status: 401, message: 'Credenciales inválidas' });
    expect(alInvalidar).not.toHaveBeenCalled();
  });

  test('un 400 con sesión (p. ej. contraseña actual incorrecta) no cierra la sesión', async () => {
    simularApi({ 'POST /auth/change-password': respuesta(400, { message: 'La contraseña actual no es correcta', code: 'CONTRASENA_INCORRECTA' }) });
    const alInvalidar = jest.fn();
    alInvalidarSesion(alInvalidar);
    await almacenToken.guardar('tok-1');
    await expect(authService.cambiarContrasena('mala', 'nueva123')).rejects.toMatchObject({ code: 'CONTRASENA_INCORRECTA' });
    expect(alInvalidar).not.toHaveBeenCalled();
    expect(almacenToken.actual()).toBe('tok-1');
  });

  test('403 EMAIL_NO_VERIFICADO avisa al contexto sin cerrar la sesión', async () => {
    simularApi({ 'POST /chat/send': respuesta(403, { message: 'Confirma tu email', code: 'EMAIL_NO_VERIFICADO' }) });
    const alFaltar = jest.fn();
    const alInvalidar = jest.fn();
    alFaltarEmailVerificado(alFaltar);
    alInvalidarSesion(alInvalidar);
    await almacenToken.guardar('tok-1');
    await expect(cliente.post('/chat/send', {})).rejects.toBeTruthy();
    expect(alFaltar).toHaveBeenCalledTimes(1);
    expect(alInvalidar).not.toHaveBeenCalled();
  });

  test('sin conexión: ErrorApi sinConexion y la sesión sigue', async () => {
    simularApi({ 'GET /auth/profile': SIN_RED });
    await almacenToken.guardar('tok-1');
    const error = await authService.perfil().catch((e) => e);
    expect(error).toBeInstanceOf(ErrorApi);
    expect(error.sinConexion).toBe(true);
    expect(almacenToken.actual()).toBe('tok-1');
  });

  test('los errores que salen de los servicios no llevan la contraseña ni el token', async () => {
    simularApi({ 'POST /auth/login': respuesta(500, {}) });
    const error = await authService.login('a@b.test', 'super-secreta').catch((e) => e);
    expect(error).toBeInstanceOf(ErrorApi);
    expect(JSON.stringify({ ...error, message: error.message })).not.toMatch(/super-secreta/);
    expect(error.message).toBe('Error en el servidor. Inténtalo más tarde.');
  });

  test('anularToken manda el token que se cierra (y el de push) a /auth/logout', async () => {
    const api = simularApi({ 'POST /auth/logout': respuesta(204, null) });
    await authService.anularToken('tok-viejo', 'ExponentPushToken[x]');
    const [peticion] = api.de('POST', '/auth/logout');
    expect(peticion.autorizacion).toBe('Bearer tok-viejo');
    expect(peticion.datos).toEqual({ pushToken: 'ExponentPushToken[x]' });
  });

  test('una subida va como multipart en el campo file', async () => {
    const api = simularApi({ 'POST /users/:id/gallery': { gallery: ['https://x/1.jpg'] } });
    await almacenToken.guardar('tok-1');
    const r = await usuariosService.anadirAGaleria('u1', { uri: 'file:///foto.png' });
    expect(r.gallery).toEqual(['https://x/1.jpg']);
    const [peticion] = api.peticiones;
    expect(peticion.datos).toBeInstanceOf(FormData);
  });
});
