// Pantallas de acceso: iniciar sesión (LoginScreen) y cambiar la contraseña (ChangePasswordScreen),
// con la sesión real y la API simulada.
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { Alert } from 'react-native';

import LoginScreen from '../../../src/modules/auth/screens/LoginScreen';
import { fijarIdioma } from '../../../src/i18n';
import ChangePasswordScreen from '../../../src/modules/settings/screens/ChangePasswordScreen';
import { almacenSeguro, CLAVE_TOKEN, montar, respuesta, router, SIN_RED, usuarioDePrueba } from '../entorno';

const usuario = usuarioDePrueba();

describe('LoginScreen', () => {
  beforeEach(() => {
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  });

  test('entra con email y contraseña: guarda el token y va a /home', async () => {
    const { api } = await montar(<LoginScreen />, {
      rutas: { 'POST /auth/login': { token: 'tok-nuevo' }, 'GET /auth/profile': usuario },
    });
    await fireEvent.changeText(screen.getByPlaceholderText('Email'), 'lucia@ejemplo.test');
    await fireEvent.changeText(screen.getByPlaceholderText('Contraseña'), 'secreta1');
    await act(async () => { await fireEvent.press(screen.getByText('Iniciar Sesión')); });

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/home'));
    expect(api.de('POST', '/auth/login')[0].datos).toEqual({ email: 'lucia@ejemplo.test', password: 'secreta1' });
    expect(almacenSeguro().get(CLAVE_TOKEN)).toBe('tok-nuevo');
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  test('sin rellenar los campos avisa y no llama a la API', async () => {
    const { api } = await montar(<LoginScreen />);
    await act(async () => { await fireEvent.press(screen.getByText('Iniciar Sesión')); });
    expect(Alert.alert).toHaveBeenCalledWith('Error', 'Por favor ingresa tu email y contraseña');
    expect(api.peticiones).toHaveLength(0);
  });

  test('credenciales incorrectas: muestra el mensaje de la API y no entra', async () => {
    await montar(<LoginScreen />, {
      rutas: { 'POST /auth/login': respuesta(401, { message: 'Credenciales inválidas' }) },
    });
    await fireEvent.changeText(screen.getByPlaceholderText('Email'), 'lucia@ejemplo.test');
    await fireEvent.changeText(screen.getByPlaceholderText('Contraseña'), 'mala');
    await act(async () => { await fireEvent.press(screen.getByText('Iniciar Sesión')); });

    await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith('Error de inicio de sesión', 'Credenciales inválidas'));
    expect(router.replace).not.toHaveBeenCalled();
    expect(almacenSeguro().has(CLAVE_TOKEN)).toBe(false);
  });

  test('sin conexión: mensaje de conexión', async () => {
    await montar(<LoginScreen />, { rutas: { 'POST /auth/login': SIN_RED } });
    await fireEvent.changeText(screen.getByPlaceholderText('Email'), 'lucia@ejemplo.test');
    await fireEvent.changeText(screen.getByPlaceholderText('Contraseña'), 'secreta1');
    await act(async () => { await fireEvent.press(screen.getByText('Iniciar Sesión')); });
    await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith(
      'Error de inicio de sesión',
      'No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.',
    ));
  });
});

describe('ChangePasswordScreen', () => {
  const rellenar = async (actual: string, nueva: string, repetida = nueva) => {
    await fireEvent.changeText(screen.getByLabelText('Contraseña actual'), actual);
    await fireEvent.changeText(screen.getByLabelText('Contraseña nueva'), nueva);
    await fireEvent.changeText(screen.getByLabelText('Repite la contraseña nueva'), repetida);
  };
  const pulsarCambiar = () => act(async () => {
    await fireEvent.press(screen.getByRole('button', { name: 'Cambiar contraseña' }));
  });

  test('cambia la contraseña, guarda el token nuevo y vacía el formulario', async () => {
    const { api } = await montar(<ChangePasswordScreen />, {
      usuario,
      rutas: { 'POST /auth/change-password': { message: 'ok', token: 'tok-2' } },
    });
    await rellenar('vieja12', 'nueva123');
    await pulsarCambiar();

    await screen.findByText('Contraseña cambiada. Se ha cerrado la sesión en tus otros dispositivos.');
    expect(api.de('POST', '/auth/change-password')[0].datos).toEqual({ currentPassword: 'vieja12', newPassword: 'nueva123' });
    expect(almacenSeguro().get(CLAVE_TOKEN)).toBe('tok-2');
    expect(screen.getByLabelText('Contraseña actual').props.value).toBe('');
  });

  test('valida antes de enviar: contraseñas que no coinciden', async () => {
    const { api } = await montar(<ChangePasswordScreen />, { usuario });
    await rellenar('vieja12', 'nueva123', 'otra1234');
    await pulsarCambiar();
    expect(screen.getByText('Las contraseñas no coinciden.')).toBeTruthy();
    expect(api.de('POST', '/auth/change-password')).toHaveLength(0);
  });

  test('contraseña actual incorrecta (400): avisa y NO cierra la sesión', async () => {
    await montar(<ChangePasswordScreen />, {
      usuario,
      rutas: { 'POST /auth/change-password': respuesta(400, { message: 'Contraseña actual incorrecta', code: 'CONTRASENA_INCORRECTA' }) },
    });
    await rellenar('mala123', 'nueva123');
    await pulsarCambiar();
    await screen.findByText('La contraseña actual no es correcta.');
    expect(almacenSeguro().get(CLAVE_TOKEN)).toBe('token-de-prueba');
    expect(router.replace).not.toHaveBeenCalledWith('/login');
  });

  test('cambio simultáneo (409): ofrece volver a entrar, que cierra la sesión', async () => {
    await montar(<ChangePasswordScreen />, {
      usuario,
      rutas: {
        'POST /auth/change-password': respuesta(409, { message: 'La contraseña cambió a la vez en otra sesión', code: 'CAMBIO_SIMULTANEO' }),
        'POST /auth/logout': respuesta(204, null),
      },
    });
    await rellenar('vieja12', 'nueva123');
    await pulsarCambiar();
    await act(async () => { await fireEvent.press(await screen.findByText('Volver a entrar')); });
    expect(router.replace).toHaveBeenCalledWith('/login');
    expect(almacenSeguro().has(CLAVE_TOKEN)).toBe(false);
  });

  test('cuenta de demostración: no muestra el formulario', async () => {
    await montar(<ChangePasswordScreen />, { usuario: usuarioDePrueba({ esDemo: true }) });
    expect(screen.getByText('La contraseña de la cuenta de demostración no se puede cambiar.')).toBeTruthy();
    expect(screen.queryByLabelText('Contraseña actual')).toBeNull();
  });
});

// Idiomas (F9.11): la misma pantalla en inglés, también los errores de la API (por su code).
describe('LoginScreen en inglés', () => {
  beforeEach(() => {
    fijarIdioma('en');
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  });
  afterEach(() => fijarIdioma('es'));

  test('textos en inglés y error de la API traducido por code', async () => {
    await montar(<LoginScreen />, {
      rutas: { 'POST /auth/login': respuesta(403, { message: 'Tu cuenta está suspendida.', code: 'CUENTA_SUSPENDIDA' }) },
    });
    expect(screen.getByText('Forgot your password?')).toBeTruthy();
    await act(async () => { await fireEvent.press(screen.getByText('Log in')); });
    expect(Alert.alert).toHaveBeenCalledWith('Error', 'Please enter your email and password');

    await fireEvent.changeText(screen.getByPlaceholderText('Email'), 'lucia@ejemplo.test');
    await fireEvent.changeText(screen.getByPlaceholderText('Password'), 'secreta1');
    await act(async () => { await fireEvent.press(screen.getByText('Log in')); });
    await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith(
      'Login error',
      'Your account is suspended. If you think this is a mistake, contact us.',
    ));
  });
});
