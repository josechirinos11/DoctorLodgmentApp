// Captura de errores (F9.10): sin DSN no se inicia nada; con DSN, Sentry con las opciones sin datos
// personales, X-Request-Id en las peticiones y la pantalla «Algo ha fallado» con su referencia.
// La captura se inicia una vez por ejecución de la app: las pruebas «sin DSN» van antes que las «con DSN».
import * as Sentry from '@sentry/react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';

import PantallaFallo from '../../src/components/PantallaFallo';
import { capturaActiva, iniciarCaptura } from '../../src/services/capturaErrores';
import { api as cliente } from '../../src/services/sesion';
import { simularApi } from './entorno';

const DSN = 'https://clave123@o1.ingest.de.sentry.io/4500000000000001';
const init = Sentry.init as jest.Mock;
const captureException = Sentry.captureException as jest.Mock;

describe('sin DSN', () => {
  test('no inicia Sentry, no envía nada y las peticiones van sin X-Request-Id', async () => {
    expect(iniciarCaptura(undefined)).toBe(false);
    expect(iniciarCaptura('no-es-un-dsn')).toBe(false);
    expect(capturaActiva()).toBe(false);
    expect(init).not.toHaveBeenCalled();

    const retry = jest.fn();
    await render(<PantallaFallo error={new Error('fallo')} retry={retry} />);
    await act(async () => {}); // carga de la fuente del icono
    expect(screen.getByText('Algo ha fallado')).toBeTruthy();
    expect(screen.queryByText(/Referencia del error/)).toBeNull();
    expect(captureException).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText('Reintentar'));
    expect(retry).toHaveBeenCalled();

    const api = simularApi({ 'GET /specialties': [] });
    await cliente.get('/specialties');
    expect(api.de('GET', '/specialties')[0].idPeticion).toBeUndefined();
  });
});

describe('con DSN', () => {
  test('inicia Sentry sin datos personales, sesiones, capturas ni jerarquía de vistas', () => {
    expect(iniciarCaptura(DSN)).toBe(true);
    expect(capturaActiva()).toBe(true);
    expect(init).toHaveBeenCalledTimes(1);
    const opciones = init.mock.calls[0][0];
    expect(opciones).toMatchObject({
      dsn: DSN,
      environment: 'desarrollo',
      sendDefaultPii: false,
      enableAutoSessionTracking: false,
      attachScreenshot: false,
      attachViewHierarchy: false,
    });
    expect(opciones.tracesSampleRate).toBeUndefined();
    // Los filtros están conectados: un ErrorApi no se envía, el evento sale sin usuario y sin consola.
    expect(opciones.beforeSend({}, { originalException: Object.assign(new Error('x'), { name: 'ErrorApi' }) })).toBeNull();
    expect(opciones.beforeSend({ user: { email: 'a@b.es' } }, {})).not.toHaveProperty('user');
    expect(opciones.beforeBreadcrumb({ category: 'console', message: 'x' })).toBeNull();
    // Una segunda llamada no vuelve a iniciar.
    expect(iniciarCaptura(DSN)).toBe(true);
    expect(init).toHaveBeenCalledTimes(1);
  });

  test('cada petición a la API lleva su X-Request-Id «app-…»', async () => {
    const api = simularApi({ 'GET /specialties': [] });
    await cliente.get('/specialties');
    await cliente.get('/specialties');
    const [a, b] = api.de('GET', '/specialties').map((p) => p.idPeticion);
    expect(a).toMatch(/^app-[0-9a-f]{24}$/);
    expect(b).toMatch(/^app-[0-9a-f]{24}$/);
    expect(a).not.toBe(b);
  });

  test('la pantalla de fallo envía el error y muestra su referencia', async () => {
    const error = new Error('No se pudo pintar');
    await render(<PantallaFallo error={error} retry={jest.fn()} />);
    await act(async () => {});
    expect(captureException).toHaveBeenCalledWith(error, { tags: { origen: 'react' } });
    expect(screen.getByText('Referencia del error: 01234567')).toBeTruthy();
    expect(screen.getByText(/nos ha llegado el aviso/)).toBeTruthy();
  });
});
