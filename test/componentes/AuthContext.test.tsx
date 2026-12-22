// Contexto de sesión (src/context/AuthContext.tsx) con la API simulada: restaurar al arrancar,
// entrar, salir, cambio de contraseña y cierre ante un 401.
import { act, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { Text } from 'react-native';

import { AuthProvider, useAuth } from '../../src/context/AuthContext';
import { almacenToken } from '../../src/services/sesion';
import { usuariosService } from '../../src/services/usuarios';
import { almacenSeguro, CLAVE_TOKEN, respuesta, router, simularApi, SIN_RED, usuarioDePrueba } from './entorno';

// Expone el contexto a la prueba y pinta su estado.
let sesion: ReturnType<typeof useAuth>;
function Espia() {
  sesion = useAuth();
  const estado = sesion.isLoading ? 'cargando' : sesion.isAuthenticated ? `dentro:${sesion.user?.name}` : 'fuera';
  return <Text testID="estado">{estado}</Text>;
}
const montar = () => render(<AuthProvider><Espia /></AuthProvider>);
const estado = () => screen.getByTestId('estado').props.children;

const usuario = usuarioDePrueba();

test('sin token guardado arranca fuera sin llamar a la API', async () => {
  const api = simularApi({});
  await montar();
  await waitFor(() => expect(estado()).toBe('fuera'));
  expect(api.peticiones).toHaveLength(0);
});

test('con token guardado comprueba la sesión con /auth/profile y entra', async () => {
  almacenSeguro().set(CLAVE_TOKEN, 'tok-1');
  const api = simularApi({ 'GET /auth/profile': usuario });
  await montar();
  await waitFor(() => expect(estado()).toBe('dentro:Lucía'));
  expect(api.de('GET', '/auth/profile')[0].autorizacion).toBe('Bearer tok-1');
});

test('con un token caducado (401) lo borra y queda fuera', async () => {
  almacenSeguro().set(CLAVE_TOKEN, 'tok-caducado');
  simularApi({ 'GET /auth/profile': respuesta(401, { message: 'Token inválido' }) });
  await montar();
  await waitFor(() => expect(estado()).toBe('fuera'));
  expect(almacenSeguro().has(CLAVE_TOKEN)).toBe(false);
});

test('sin conexión al arrancar conserva el token pero no entra', async () => {
  almacenSeguro().set(CLAVE_TOKEN, 'tok-1');
  simularApi({ 'GET /auth/profile': SIN_RED });
  await montar();
  await waitFor(() => expect(estado()).toBe('fuera'));
  expect(almacenSeguro().get(CLAVE_TOKEN)).toBe('tok-1');
});

test('login guarda el token, carga el perfil y va a /home', async () => {
  const api = simularApi({ 'POST /auth/login': { token: 'tok-nuevo' }, 'GET /auth/profile': usuario });
  await montar();
  await waitFor(() => expect(estado()).toBe('fuera'));
  await act(() => sesion.login('lucia@ejemplo.test', 'secreta1'));
  expect(estado()).toBe('dentro:Lucía');
  expect(almacenSeguro().get(CLAVE_TOKEN)).toBe('tok-nuevo');
  expect(api.de('GET', '/auth/profile')[0].autorizacion).toBe('Bearer tok-nuevo');
  expect(router.replace).toHaveBeenCalledWith('/home');
});

test('login fallido relanza el ErrorApi y no guarda nada', async () => {
  simularApi({ 'POST /auth/login': respuesta(401, { message: 'Credenciales inválidas' }) });
  await montar();
  await waitFor(() => expect(estado()).toBe('fuera'));
  await act(async () => {
    await expect(sesion.login('lucia@ejemplo.test', 'mala')).rejects.toMatchObject({ message: 'Credenciales inválidas' });
  });
  expect(estado()).toBe('fuera');
  expect(almacenSeguro().has(CLAVE_TOKEN)).toBe(false);
  expect(router.replace).not.toHaveBeenCalled();
});

test('logout borra el token aunque no haya conexión y lo anula en el servidor', async () => {
  almacenSeguro().set(CLAVE_TOKEN, 'tok-1');
  const api = simularApi({ 'GET /auth/profile': usuario, 'POST /auth/logout': SIN_RED });
  await montar();
  await waitFor(() => expect(estado()).toBe('dentro:Lucía'));
  await act(() => sesion.logout());
  expect(estado()).toBe('fuera');
  expect(almacenSeguro().has(CLAVE_TOKEN)).toBe(false);
  await waitFor(() => expect(api.de('POST', '/auth/logout')).toHaveLength(1));
  expect(api.de('POST', '/auth/logout')[0].autorizacion).toBe('Bearer tok-1');
});

test('un 401 en cualquier petición con sesión cierra la sesión y vuelve al login', async () => {
  almacenSeguro().set(CLAVE_TOKEN, 'tok-1');
  simularApi({
    'GET /auth/profile': usuario,
    'PUT /users/:id': respuesta(401, { message: 'Token inválido' }),
  });
  await montar();
  await waitFor(() => expect(estado()).toBe('dentro:Lucía'));
  await act(async () => {
    await expect(usuariosService.editarPerfil(usuario._id, { name: 'X' } as never)).rejects.toMatchObject({ status: 401 });
  });
  expect(estado()).toBe('fuera');
  expect(router.replace).toHaveBeenCalledWith('/login');
  expect(almacenToken.actual()).toBeNull();
});

test('403 EMAIL_NO_VERIFICADO marca el email como pendiente en el usuario', async () => {
  almacenSeguro().set(CLAVE_TOKEN, 'tok-1');
  simularApi({
    'GET /auth/profile': usuario,
    'POST /listings': respuesta(403, { message: 'Confirma tu email', code: 'EMAIL_NO_VERIFICADO' }),
  });
  await montar();
  await waitFor(() => expect(estado()).toBe('dentro:Lucía'));
  const { alojamientosService } = require('../../src/services/alojamientos');
  await act(async () => {
    await expect(alojamientosService.crear({})).rejects.toMatchObject({ code: 'EMAIL_NO_VERIFICADO' });
  });
  expect(sesion.user?.emailVerifiedAt).toBeNull();
  expect(estado()).toBe('dentro:Lucía');
});

test('changePassword guarda el token nuevo y sigue dentro', async () => {
  almacenSeguro().set(CLAVE_TOKEN, 'tok-1');
  const api = simularApi({ 'GET /auth/profile': usuario, 'POST /auth/change-password': { message: 'ok', token: 'tok-2' } });
  await montar();
  await waitFor(() => expect(estado()).toBe('dentro:Lucía'));
  await act(() => sesion.changePassword('vieja12', 'nueva123'));
  expect(almacenSeguro().get(CLAVE_TOKEN)).toBe('tok-2');
  expect(api.de('POST', '/auth/change-password')[0].autorizacion).toBe('Bearer tok-1');
  expect(estado()).toBe('dentro:Lucía');
});

test('borrarCuenta olvida la sesión sin llamar a /auth/logout', async () => {
  almacenSeguro().set(CLAVE_TOKEN, 'tok-1');
  const api = simularApi({ 'GET /auth/profile': usuario, 'DELETE /users/me': { deleted: true } });
  await montar();
  await waitFor(() => expect(estado()).toBe('dentro:Lucía'));
  let despedida = '';
  await act(async () => { despedida = await sesion.borrarCuenta('secreta1'); });
  expect(typeof despedida).toBe('string');
  expect(estado()).toBe('fuera');
  expect(almacenSeguro().has(CLAVE_TOKEN)).toBe(false);
  expect(api.de('POST', '/auth/logout')).toHaveLength(0);
});
