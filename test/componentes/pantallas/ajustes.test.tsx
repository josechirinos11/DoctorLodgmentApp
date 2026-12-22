// Ajustes (SettingsScreen): fila «Ayuda y soporte» (F10.05) con la API simulada.
import { fireEvent, screen } from '@testing-library/react-native';
import * as WebBrowser from 'expo-web-browser';
import React from 'react';

import { IdiomaProvider } from '../../../src/context/IdiomaContext';
import SettingsScreen from '../../../src/modules/settings/screens/SettingsScreen';
import { montar, SIN_RED, usuarioDePrueba } from '../entorno';

jest.mock('../../../src/context/PushContext', () => ({
  usePush: () => ({ disponible: true, estado: 'concedido', activar: jest.fn(), abrirAjustesSistema: jest.fn() }),
}));

jest.mock('expo-web-browser', () => ({
  openBrowserAsync: jest.fn(async () => ({ type: 'opened' })),
  getCustomTabsSupportingBrowsersAsync: jest.fn(async () => ({
    browserPackages: ['com.android.chrome'], defaultBrowserPackage: 'com.android.chrome',
    servicePackages: [], preferredBrowserPackage: 'com.android.chrome',
  })),
}));

test('«Ayuda y soporte» abre la página de soporte en el navegador integrado', async () => {
  await montar(<IdiomaProvider><SettingsScreen /></IdiomaProvider>, { usuario: usuarioDePrueba(), rutas: { 'GET /legal': SIN_RED } });
  expect(await screen.findByText('Ayuda y soporte')).toBeTruthy();
  expect(screen.getByText('Preguntas frecuentes y contacto')).toBeTruthy();

  await fireEvent.press(screen.getByText('Ayuda y soporte'));
  expect(WebBrowser.openBrowserAsync).toHaveBeenCalledTimes(1);
  expect(jest.mocked(WebBrowser.openBrowserAsync).mock.calls[0][0]).toBe('https://doctorlodgment.com/soporte');
});
