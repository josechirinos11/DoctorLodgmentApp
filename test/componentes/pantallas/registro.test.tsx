// Registro (SignUpScreen, F1.12 + F8.07) con la API simulada: validación, aceptación obligatoria de
// los textos legales con sus versiones y entrada directa tras crear la cuenta.
// Ojo: el catálogo de especialidades y GET /legal se cachean a nivel de módulo (una petición por
// fichero de pruebas), como en la app; por eso las rutas simuladas son las mismas en todo el fichero.
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { Alert } from 'react-native';

import SignUpScreen from '../../../src/modules/auth/screens/SignUpScreen';
import { almacenSeguro, CLAVE_TOKEN, montar, respuesta, router, usuarioDePrueba } from '../entorno';

const LEGAL = {
  documents: {
    terms: { title: 'Términos de uso', version: '2026-12-01', url: 'https://doctorlodgment.com/terminos' },
    privacy: { title: 'Política de privacidad', version: '2026-12-02', url: 'https://doctorlodgment.com/privacidad' },
  },
  links: { legalNotice: 'https://doctorlodgment.com/aviso-legal', cookies: 'https://doctorlodgment.com/cookies', communityRules: 'https://doctorlodgment.com/normas' },
};

let registro: () => unknown;
const rutas = {
  'GET /legal': LEGAL,
  'GET /specialties': [{ code: 'cardiology', name: { es: 'Cardiología', en: 'Cardiology' }, order: 1 }],
  'POST /auth/register': () => registro(),
};

beforeEach(() => {
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  registro = () => respuesta(201, { token: 'tok-nuevo', user: usuarioDePrueba({ emailVerifiedAt: null }) });
});

const rellenar = async () => {
  await fireEvent.changeText(screen.getByPlaceholderText('Nombre'), ' Lucía ');
  await fireEvent.changeText(screen.getByPlaceholderText('Apellidos'), 'Prueba');
  await fireEvent.changeText(screen.getByPlaceholderText('Email'), 'lucia@ejemplo.test');
  await fireEvent.changeText(screen.getByPlaceholderText('Contraseña (mínimo 6 caracteres)'), 'secreta1');
  await fireEvent.changeText(screen.getByPlaceholderText('Repite la contraseña'), 'secreta1');
};
const casilla = () => screen.getByRole('checkbox');
const registrarse = () => act(async () => { await fireEvent.press(screen.getByText('Registrarse')); });

test('crea la cuenta con las versiones legales mostradas y entra', async () => {
  const { api } = await montar(<SignUpScreen />, { rutas });
  await rellenar();
  await waitFor(() => expect(api.de('GET', '/legal')).toHaveLength(1));
  await fireEvent.press(casilla());
  await registrarse();

  await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/home'));
  expect(api.de('POST', '/auth/register')[0].datos).toEqual({
    email: 'lucia@ejemplo.test',
    password: 'secreta1',
    name: 'Lucía',
    lastName: 'Prueba',
    legal: { terms: '2026-12-01', privacy: '2026-12-02' },
  });
  expect(almacenSeguro().get(CLAVE_TOKEN)).toBe('tok-nuevo');
  expect(Alert.alert).toHaveBeenCalledWith('Cuenta creada', expect.stringContaining('lucia@ejemplo.test'));
});

test('sin marcar la casilla legal no se envía', async () => {
  const { api } = await montar(<SignUpScreen />, { rutas });
  await rellenar();
  await registrarse();
  expect(Alert.alert).toHaveBeenCalledWith('Revisa el formulario', 'Para crear tu cuenta debes aceptar los términos de uso y la política de privacidad.');
  expect(api.de('POST', '/auth/register')).toHaveLength(0);
});

test('valida el formulario antes que nada', async () => {
  const { api } = await montar(<SignUpScreen />, { rutas });
  await fireEvent.changeText(screen.getByPlaceholderText('Nombre'), 'Lucía');
  await registrarse();
  expect(Alert.alert).toHaveBeenCalledWith('Revisa el formulario', 'Escribe tu nombre y tus apellidos.');
  expect(api.de('POST', '/auth/register')).toHaveLength(0);
});

test('email ya registrado (409): muestra el mensaje de la API y no entra', async () => {
  registro = () => respuesta(409, { message: 'El email ya está registrado' });
  await montar(<SignUpScreen />, { rutas });
  await rellenar();
  await fireEvent.press(casilla());
  await registrarse();
  await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith('Error de registro', 'El email ya está registrado'));
  expect(router.replace).not.toHaveBeenCalled();
  expect(almacenSeguro().has(CLAVE_TOKEN)).toBe(false);
});

test('textos legales cambiados (409 VERSION_LEGAL_DESACTUALIZADA): recarga y pide aceptar otra vez', async () => {
  registro = () => respuesta(409, { message: 'Versión desactualizada', code: 'VERSION_LEGAL_DESACTUALIZADA' });
  const { api } = await montar(<SignUpScreen />, { rutas });
  await rellenar();
  await fireEvent.press(casilla());
  expect(casilla().props.accessibilityState.checked).toBe(true);
  const antes = api.de('GET', '/legal').length;
  await registrarse();
  await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith('Error de registro', expect.any(String)));
  expect(api.de('GET', '/legal').length).toBe(antes + 1);
  expect(casilla().props.accessibilityState.checked).toBe(false);
});
