// Enlaces de la web abiertos en la app (F10.03): restablecer la contraseña, confirmar el email,
// redirectSystemPath (app/+native-intent.tsx) y volver al destino del enlace tras iniciar sesión.
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as WebBrowser from 'expo-web-browser';
import React from 'react';
import { Platform } from 'react-native';

import { redirectSystemPath } from '../../../app/+native-intent';
import LoginScreen from '../../../src/modules/auth/screens/LoginScreen';
import ResetPasswordScreen from '../../../src/modules/auth/screens/ResetPasswordScreen';
import VerifyEmailScreen from '../../../src/modules/auth/screens/VerifyEmailScreen';
import { destinoPendiente } from '../../../src/services/enlaces';
import { almacenToken } from '../../../src/services/sesion';
import { montar, respuesta, router, usuarioDePrueba } from '../entorno';

jest.mock('expo-web-browser', () => ({
  openBrowserAsync: jest.fn(async () => ({ type: 'opened' })),
  getCustomTabsSupportingBrowsersAsync: jest.fn(async () => ({
    browserPackages: ['com.android.chrome'], defaultBrowserPackage: 'com.android.chrome', preferredBrowserPackage: 'com.android.chrome', servicePackages: [],
  })),
}));

const ID = '64b0000000000000000000aa';
const WEB = 'https://app.doctorlodgment.com';
const abrirNavegador = WebBrowser.openBrowserAsync as jest.Mock;

afterEach(() => destinoPendiente.olvidar());

describe('redirectSystemPath', () => {
  test('traduce el enlace de la web a la pantalla y, sin sesión, la recuerda para después del login', () => {
    expect(redirectSystemPath({ path: `${WEB}/eventos/${ID}`, initial: true })).toBe(`/evento/${ID}`);
    expect(destinoPendiente.tomar()).toBe(`/evento/${ID}`);
  });

  test('con sesión no recuerda nada; restablecer no pide sesión', async () => {
    await almacenToken.guardar('token-de-prueba');
    expect(redirectSystemPath({ path: `${WEB}/publicaciones/${ID}`, initial: false })).toBe(`/publicacion/${ID}`);
    expect(destinoPendiente.tomar()).toBeNull();
    await almacenToken.borrar();
    expect(redirectSystemPath({ path: `${WEB}/restablecer?token=abc`, initial: true })).toBe('/restablecer?token=abc');
    expect(destinoPendiente.tomar()).toBeNull();
  });

  test('una ruta de la web sin pantalla se abre en el navegador (sin volver a la app)', () => {
    expect(redirectSystemPath({ path: `${WEB}/medicos/${ID}/otra`, initial: false })).toBe('');
    expect(abrirNavegador).toHaveBeenCalledWith(`${WEB}/medicos/${ID}/otra`);
    expect(redirectSystemPath({ path: `${WEB}/admin`, initial: true })).toBe('/');
  });

  test('Android: el navegador se nombra por paquete (si no, el App Link volvería a la app)', async () => {
    const original = Platform.OS;
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    try {
      expect(redirectSystemPath({ path: `${WEB}/grupos/${ID}/otra`, initial: false })).toBe('');
      await waitFor(() => expect(abrirNavegador).toHaveBeenCalledWith(`${WEB}/grupos/${ID}/otra`, { browserPackage: 'com.android.chrome' }));
      // El mismo enlace otra vez enseguida no se vuelve a abrir.
      redirectSystemPath({ path: `${WEB}/grupos/${ID}/otra`, initial: false });
      await new Promise((r) => setTimeout(r, 0));
      expect(abrirNavegador).toHaveBeenCalledTimes(1);
    } finally {
      Object.defineProperty(Platform, 'OS', { value: original, configurable: true });
    }
  });

  test('el esquema propio sigue igual', () => {
    expect(redirectSystemPath({ path: 'doctorlodgment://estancias?rol=host', initial: false })).toBe('doctorlodgment://estancias?rol=host');
    expect(abrirNavegador).not.toHaveBeenCalled();
  });
});

describe('volver al destino tras iniciar sesión', () => {
  test('entra y abre el enlace pendiente encima de Inicio', async () => {
    const usuario = usuarioDePrueba();
    await montar(<LoginScreen />, { rutas: { 'POST /auth/login': { token: 'tok-nuevo' }, 'GET /auth/profile': usuario } });
    destinoPendiente.recordar(`/alojamiento/${ID}`);
    await fireEvent.changeText(screen.getByPlaceholderText('Email'), 'lucia@ejemplo.test');
    await fireEvent.changeText(screen.getByPlaceholderText('Contraseña'), 'secreta1');
    await act(async () => { await fireEvent.press(screen.getByText('Iniciar Sesión')); });

    await waitFor(() => expect(router.push).toHaveBeenCalledWith(`/alojamiento/${ID}`));
    expect(router.replace).toHaveBeenCalledWith('/home');
    expect(destinoPendiente.tomar()).toBeNull();
  });

  test('si la sesión se restaura al arrancar, el destino se olvida (la pantalla ya está abierta)', async () => {
    destinoPendiente.recordar(`/evento/${ID}`);
    await montar(<VerifyEmailScreen />, { usuario: usuarioDePrueba() });
    expect(destinoPendiente.tomar()).toBeNull();
  });
});

describe('ResetPasswordScreen', () => {
  const rellenar = async (password: string, repassword = password) => {
    await fireEvent.changeText(screen.getByLabelText('Contraseña nueva'), password);
    await fireEvent.changeText(screen.getByLabelText('Repite la contraseña nueva'), repassword);
  };

  test('guarda la contraseña nueva con el token del enlace y lleva al login', async () => {
    const { api } = await montar(<ResetPasswordScreen />, {
      parametros: { token: 'tok123' },
      rutas: { 'POST /auth/reset-password': { message: 'Contraseña actualizada. Ya puedes iniciar sesión.' } },
    });
    await rellenar('nueva123');
    await act(async () => { await fireEvent.press(screen.getByText('Guardar contraseña')); });

    expect(await screen.findByText('Contraseña actualizada. Ya puedes iniciar sesión.')).toBeTruthy();
    expect(api.de('POST', '/auth/reset-password')[0].datos).toEqual({ token: 'tok123', password: 'nueva123' });
    await act(async () => { await fireEvent.press(screen.getByText('Entra con tu contraseña nueva')); });
    expect(router.replace).toHaveBeenCalledWith('/login');
  });

  test('valida como la web antes de llamar a la API', async () => {
    const { api } = await montar(<ResetPasswordScreen />, { parametros: { token: 'tok123' } });
    await rellenar('123');
    await act(async () => { await fireEvent.press(screen.getByText('Guardar contraseña')); });
    expect(screen.getByText('La contraseña debe tener al menos 6 caracteres.')).toBeTruthy();
    await rellenar('nueva123', 'otra1234');
    await act(async () => { await fireEvent.press(screen.getByText('Guardar contraseña')); });
    expect(screen.getByText('Las contraseñas no coinciden.')).toBeTruthy();
    expect(api.peticiones).toHaveLength(0);
  });

  test('enlace caducado: lo dice y ofrece pedir otro en la web', async () => {
    await montar(<ResetPasswordScreen />, {
      parametros: { token: 'tok123' },
      rutas: { 'POST /auth/reset-password': respuesta(400, { message: 'El enlace no es válido o ha caducado. Pide uno nuevo.' }) },
    });
    await rellenar('nueva123');
    await act(async () => { await fireEvent.press(screen.getByText('Guardar contraseña')); });

    expect(await screen.findByText('El enlace no es válido o ha caducado. Pide uno nuevo.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Pedir un enlace nuevo'));
    expect(abrirNavegador).toHaveBeenCalledWith(`${WEB}/recuperar`);
  });

  test('sin token: explica que falta el código', async () => {
    await montar(<ResetPasswordScreen />);
    expect(screen.getByText('Falta el código del enlace.')).toBeTruthy();
    expect(screen.queryByText('Guardar contraseña')).toBeNull();
  });
});

describe('VerifyEmailScreen', () => {
  test('con sesión: confirma el email y recarga el perfil (desaparece el aviso)', async () => {
    const pendiente = usuarioDePrueba({ emailVerifiedAt: null });
    const confirmado = usuarioDePrueba();
    let perfiles = 0;
    const { api } = await montar(<VerifyEmailScreen />, {
      usuario: pendiente,
      parametros: { token: 'tok-email-1' },
      rutas: {
        'GET /auth/profile': () => (perfiles++ === 0 ? pendiente : confirmado),
        'POST /auth/verify-email': { message: 'Email verificado.', emailVerifiedAt: '2026-12-22T10:00:00.000Z' },
      },
    });

    expect(await screen.findByText('Email verificado.')).toBeTruthy();
    expect(api.de('POST', '/auth/verify-email')[0].datos).toEqual({ token: 'tok-email-1' });
    await waitFor(() => expect(api.de('GET', '/auth/profile')).toHaveLength(2));
    await fireEvent.press(screen.getByText('Ir a DoctorLodgment'));
    expect(router.replace).toHaveBeenCalledWith('/home');
  });

  test('sin sesión y enlace no válido: lo explica y ofrece iniciar sesión', async () => {
    await montar(<VerifyEmailScreen />, {
      parametros: { token: 'tok-email-2' },
      rutas: {
        'POST /auth/verify-email': respuesta(400, {
          message: 'El enlace no es válido o ha caducado. Pide uno nuevo desde tu perfil.', code: 'ENLACE_INVALIDO',
        }),
      },
    });

    expect(await screen.findByText('El enlace no es válido o ha caducado. Pide uno nuevo desde tu perfil.')).toBeTruthy();
    expect(screen.queryByText('Enviarme un enlace nuevo')).toBeNull();
    await fireEvent.press(screen.getByText('Iniciar sesión'));
    expect(router.replace).toHaveBeenCalledWith('/login');
  });

  test('con sesión y email pendiente: si el enlace no vale, deja pedir otro', async () => {
    const { api } = await montar(<VerifyEmailScreen />, {
      usuario: usuarioDePrueba({ emailVerifiedAt: null }),
      parametros: { token: 'tok-email-3' },
      rutas: {
        'POST /auth/verify-email': respuesta(400, { message: 'El enlace no es válido o ha caducado.', code: 'ENLACE_INVALIDO' }),
        'POST /auth/resend-verification': respuesta(202, { message: 'Te hemos enviado un nuevo enlace.' }),
      },
    });

    await act(async () => { await fireEvent.press(await screen.findByText('Enviarme un enlace nuevo')); });
    expect(await screen.findByText('Te hemos enviado un nuevo enlace. Revisa también el correo no deseado.')).toBeTruthy();
    expect(api.de('POST', '/auth/resend-verification')).toHaveLength(1);
  });
});
