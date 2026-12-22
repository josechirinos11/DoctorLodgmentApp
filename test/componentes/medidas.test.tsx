// Medidas de los controles (F9.13): en un mismo formulario, todos los campos de una línea y el botón
// principal miden lo mismo (Medidas.altoControl) y los campos empiezan en el mismo borde izquierdo.
// Se mide el estilo que se renderiza (Jest no calcula el layout): para cada campo se sube desde el
// TextInput hasta la caja que fija su alto; para cada botón, desde su texto hasta el pulsable.
// La revisión estática de todas las pantallas está en scripts/auditar-medidas.mjs (test/medidas.test.mjs).
import { screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { StyleSheet } from 'react-native';

import { Medidas } from '../../src/constants/Medidas';
import { fijarIdioma } from '../../src/i18n';
import LoginScreen from '../../src/modules/auth/screens/LoginScreen';
import SignUpScreen from '../../src/modules/auth/screens/SignUpScreen';
import ChangePasswordScreen from '../../src/modules/settings/screens/ChangePasswordScreen';
import { montar, usuarioDePrueba } from './entorno';

type ReactTestInstance = ReturnType<typeof screen.getByText>;
type Estilo = Record<string, unknown>;
const estiloDe = (n: ReactTestInstance): Estilo => (StyleSheet.flatten(n.props.style) ?? {}) as Estilo;

/** Primer antecesor (o el propio nodo) cuyo estilo fija el alto: la caja del control. */
function caja(nodo: ReactTestInstance): { alto: number; estilo: Estilo } {
  for (let n: ReactTestInstance | null = nodo; n; n = n.parent) {
    const e = estiloDe(n);
    const alto = (e.height ?? e.minHeight) as number | undefined;
    if (typeof alto === 'number') return { alto, estilo: e };
  }
  throw new Error('control sin alto fijo');
}
const izquierda = (e: Estilo) => (e.marginLeft ?? e.marginHorizontal ?? e.margin ?? 0) as number;

/** Comprueba que los campos y botones dados miden lo mismo y empiezan en el mismo borde. */
function comprobarFormulario(campos: ReactTestInstance[], botones: ReactTestInstance[]) {
  const cajasCampos = campos.map(caja);
  const cajasBotones = botones.map(caja);
  expect(cajasCampos.map((c) => c.alto)).toEqual(campos.map(() => Medidas.altoControl));
  expect(cajasBotones.map((c) => c.alto)).toEqual(botones.map(() => Medidas.altoControl));
  const bordes = new Set([...cajasCampos, ...cajasBotones].map((c) => izquierda(c.estilo)));
  expect(bordes.size).toBe(1);
}

describe.each(['es', 'en'] as const)('formularios en %s', (idioma) => {
  beforeEach(() => fijarIdioma(idioma));
  afterEach(() => fijarIdioma('es'));
  const es = idioma === 'es';

  test('Iniciar sesión: email, contraseña y botón a la misma altura', async () => {
    await montar(<LoginScreen />);
    comprobarFormulario(
      [screen.getByPlaceholderText('Email'), screen.getByPlaceholderText(es ? 'Contraseña' : 'Password')],
      [screen.getByText(es ? 'Iniciar Sesión' : 'Log in')],
    );
  });

  test('Registro: todos los campos de texto y «Registrarse» a la misma altura', async () => {
    await montar(<SignUpScreen />, {
      rutas: { 'GET /legal': { documents: {}, links: {} }, 'GET /specialties': [] },
    });
    const campos = (es
      ? ['Nombre', 'Apellidos', 'Email', 'Contraseña (mínimo 6 caracteres)', 'Repite la contraseña', 'Ciudad (opcional)', 'País (opcional)']
      : ['Name', 'Surname', 'Email', 'Password (at least 6 characters)', 'Repeat the password', 'City (optional)', 'Country (optional)']
    ).map((p) => screen.getByPlaceholderText(p));
    comprobarFormulario(campos, [screen.getByText(es ? 'Registrarse' : 'Sign up')]);
  });

  test('Cambiar contraseña: los tres campos y el botón a la misma altura', async () => {
    await montar(<ChangePasswordScreen />, { usuario: usuarioDePrueba() });
    await waitFor(() => expect(screen.getByLabelText(es ? 'Contraseña actual' : 'Current password')).toBeTruthy());
    comprobarFormulario(
      (es ? ['Contraseña actual', 'Contraseña nueva', 'Repite la contraseña nueva'] : ['Current password', 'New password', 'Repeat the new password'])
        .map((e) => screen.getByLabelText(e)),
      [screen.getByRole('button', { name: es ? 'Cambiar contraseña' : 'Change password' })],
    );
  });
});
