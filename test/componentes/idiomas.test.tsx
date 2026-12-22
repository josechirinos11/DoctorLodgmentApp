// Idiomas (F9.11): el idioma se decide al arrancar (guardado → dispositivo → español), el selector
// de Ajustes lo guarda y vuelve a pintar la app, y las pantallas salen en inglés.
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { Alert, Text, TouchableOpacity } from 'react-native';

import PantallaFallo from '../../src/components/PantallaFallo';
import { IdiomaProvider, useIdioma } from '../../src/context/IdiomaContext';
import { fijarIdioma, idiomaActual, t } from '../../src/i18n';
import SettingsScreen from '../../src/modules/settings/screens/SettingsScreen';
import { montar, SIN_RED, usuarioDePrueba } from './entorno';

jest.mock('../../src/context/PushContext', () => ({
  usePush: () => ({ disponible: true, estado: 'concedido', activar: jest.fn(), abrirAjustesSistema: jest.fn() }),
}));

const dispositivo = jest.requireMock('../../src/i18n/dispositivo') as {
  __estado: { guardado: string | null };
  idiomasDelDispositivo: jest.Mock;
  guardarIdioma: jest.Mock;
};

afterEach(() => {
  fijarIdioma('es');
  dispositivo.__estado.guardado = null;
  dispositivo.idiomasDelDispositivo.mockImplementation(() => ['es-ES']);
});

// Cuenta los montajes para comprobar que al cambiar de idioma se vuelve a montar la app.
let montajes = 0;
function Prueba() {
  const { idioma, cambiarIdioma } = useIdioma();
  React.useEffect(() => { montajes++; }, []);
  return (
    <TouchableOpacity onPress={() => { void cambiarIdioma(idioma === 'es' ? 'en' : 'es'); }}>
      <Text>{`${idioma}: ${t('Reintentar')}`}</Text>
    </TouchableOpacity>
  );
}

describe('IdiomaProvider', () => {
  test('sin idioma guardado usa el del dispositivo (inglés) y si no lo conoce, español', async () => {
    dispositivo.idiomasDelDispositivo.mockImplementation(() => ['fr-FR', 'en-GB']);
    const { unmount } = await render(<IdiomaProvider><Prueba /></IdiomaProvider>);
    expect(await screen.findByText('en: Retry')).toBeTruthy();
    await unmount();

    fijarIdioma('es');
    dispositivo.idiomasDelDispositivo.mockImplementation(() => ['de-DE']);
    await render(<IdiomaProvider><Prueba /></IdiomaProvider>);
    expect(await screen.findByText('es: Reintentar')).toBeTruthy();
  });

  test('el guardado manda sobre el del dispositivo; cambiarlo lo guarda y vuelve a montar la app', async () => {
    dispositivo.__estado.guardado = 'en';
    montajes = 0;
    await render(<IdiomaProvider><Prueba /></IdiomaProvider>);
    expect(await screen.findByText('en: Retry')).toBeTruthy();
    expect(montajes).toBe(1);

    await act(async () => { await fireEvent.press(screen.getByText('en: Retry')); });
    expect(await screen.findByText('es: Reintentar')).toBeTruthy();
    expect(dispositivo.guardarIdioma).toHaveBeenCalledWith('es');
    expect(idiomaActual()).toBe('es');
    expect(montajes).toBe(2);
  });
});

describe('en inglés', () => {
  beforeEach(() => { fijarIdioma('en'); });

  test('la pantalla de fallo', async () => {
    await render(<PantallaFallo error={new Error('fallo')} retry={jest.fn()} />);
    await act(async () => {});
    expect(screen.getByText('Something went wrong')).toBeTruthy();
    expect(screen.getByText('Retry')).toBeTruthy();
  });

  test('Ajustes: textos en inglés y selector de idioma', async () => {
    const alerta = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    dispositivo.__estado.guardado = 'en';
    await montar(<IdiomaProvider><SettingsScreen /></IdiomaProvider>, { usuario: usuarioDePrueba(), rutas: { 'GET /legal': SIN_RED } });
    await screen.findByText('Settings');
    expect(screen.getByText('Settings')).toBeTruthy();
    expect(screen.getByText('Account and security')).toBeTruthy();
    expect(screen.getByText('English')).toBeTruthy();

    await fireEvent.press(screen.getAllByText('Language')[1]);
    await waitFor(() => expect(alerta).toHaveBeenCalled());
    const [titulo, , botones] = alerta.mock.calls[0];
    expect(titulo).toBe('Language');
    expect((botones ?? []).map((b) => b.text)).toEqual(['Español', 'English ✓', 'Cancel']);
  });
});
