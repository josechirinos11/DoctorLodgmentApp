// Arreglos de la auditoría previa al APK de pruebas (2026-12-22): pantallas que piden sesión abiertas
// por un enlace sin sesión, arranque sin conexión, el email con espacios en el login, el token viejo
// que no viaja al login y el aviso de «Mis estancias» solo por clave conocida.
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { Text } from 'react-native';

import Index from '../../../app/index';
import RequiereSesion from '../../../src/components/RequiereSesion';
import LoginScreen from '../../../src/modules/auth/screens/LoginScreen';
import { textoAvisoMisEstancias } from '../../../src/modules/stays/navegacion';
import { almacenToken } from '../../../src/services/sesion';
import { almacenSeguro, CLAVE_TOKEN, montar, respuesta, router, SIN_RED, usuarioDePrueba } from '../entorno';

const Protegida = () => (
  <RequiereSesion>
    <Text>Contenido privado</Text>
  </RequiereSesion>
);

describe('RequiereSesion', () => {
  test('sin sesión no pinta la pantalla ni llama a la API: va al login', async () => {
    const { api } = await montar(<Protegida />);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/login'));
    expect(screen.queryByText('Contenido privado')).toBeNull();
    expect(api.peticiones).toHaveLength(0);
  });

  test('con sesión pinta la pantalla', async () => {
    await montar(<Protegida />, { usuario: usuarioDePrueba() });
    expect(await screen.findByText('Contenido privado')).toBeTruthy();
    expect(router.replace).not.toHaveBeenCalledWith('/login');
  });

  test('sesión guardada sin conexión: ofrece reintentar, no manda al login', async () => {
    await montar(<Protegida />, { usuario: usuarioDePrueba(), rutas: { 'GET /auth/profile': SIN_RED } });
    expect(await screen.findByText('No se pudo conectar con DoctorLodgment')).toBeTruthy();
    expect(router.replace).not.toHaveBeenCalledWith('/login');
  });
});

describe('arranque', () => {
  test('sin conexión: conserva el token, no va al login y «Reintentar» entra al volver la red', async () => {
    let red = false;
    const usuario = usuarioDePrueba();
    await montar(<Index />, { usuario, rutas: { 'GET /auth/profile': () => (red ? usuario : SIN_RED) } });

    expect(await screen.findByText('Reintentar')).toBeTruthy();
    expect(router.replace).not.toHaveBeenCalled();
    expect(almacenSeguro().get(CLAVE_TOKEN)).toBe('token-de-prueba');

    red = true;
    await act(async () => { await fireEvent.press(screen.getByText('Reintentar')); });
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/home'));
  });

  test('API caída (500): también ofrece reintentar', async () => {
    await montar(<Index />, { usuario: usuarioDePrueba(), rutas: { 'GET /auth/profile': respuesta(500) } });
    expect(await screen.findByText('Usar otra cuenta')).toBeTruthy();
    await fireEvent.press(screen.getByText('Usar otra cuenta'));
    expect(router.replace).toHaveBeenCalledWith('/login');
  });

  test('token caducado (401): se borra y va al login', async () => {
    await montar(<Index />, { usuario: usuarioDePrueba(), rutas: { 'GET /auth/profile': respuesta(401, { message: 'Token inválido' }) } });
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/login'));
    expect(await almacenToken.leer()).toBeNull();
  });
});

describe('login', () => {
  test('quita los espacios del email y no manda el token viejo guardado', async () => {
    almacenSeguro().set(CLAVE_TOKEN, 'token-viejo');
    const { api } = await montar(<LoginScreen />, {
      rutas: { 'GET /auth/profile': SIN_RED, 'POST /auth/login': respuesta(401, { message: 'Credenciales inválidas' }) },
    });
    await fireEvent.changeText(screen.getByPlaceholderText('Email'), '  lucia@ejemplo.test ');
    await fireEvent.changeText(screen.getByPlaceholderText('Contraseña'), 'mala');
    await act(async () => { await fireEvent.press(screen.getByText('Iniciar Sesión')); });

    const [login] = api.de('POST', '/auth/login');
    expect(login.datos).toEqual({ email: 'lucia@ejemplo.test', password: 'mala' });
    expect(login.autorizacion).toBeUndefined();
    // El perfil del arranque sí salió con el token guardado (el interceptor sigue igual para lo demás).
    expect(api.de('GET', '/auth/profile')[0].autorizacion).toBe('Bearer token-viejo');
    // La contraseña mala no se toma como sesión caducada: el token guardado sigue ahí.
    expect(almacenSeguro().get(CLAVE_TOKEN)).toBe('token-viejo');
  });
});

describe('aviso de «Mis estancias» por la ruta', () => {
  test('solo claves conocidas; el texto libre de un enlace externo se ignora', () => {
    expect(textoAvisoMisEstancias('solicitud-enviada')).toBe('Solicitud enviada. Te avisaremos cuando el anfitrión responda.');
    expect(textoAvisoMisEstancias(['solicitud-enviada', 'x'])).toBe('Solicitud enviada. Te avisaremos cuando el anfitrión responda.');
    expect(textoAvisoMisEstancias('Tu cuenta está bloqueada, entra en http://malo.test')).toBeNull();
    expect(textoAvisoMisEstancias('toString')).toBeNull();
    expect(textoAvisoMisEstancias(undefined)).toBeNull();
  });
});
