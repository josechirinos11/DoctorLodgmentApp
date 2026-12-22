// «Mis estancias» (MyStaysScreen, F3.09) con la API simulada: listas por rol, botones desde
// `acciones`, confirmación de las irreversibles y recarga ante un 409.
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { Alert, type AlertButton } from 'react-native';

import MyStaysScreen from '../../../src/modules/stays/screens/MyStaysScreen';
import type { EstanciaConDatos } from '../../../src/types';
import { montar, respuesta, router, usuarioDePrueba } from '../entorno';

const yo = usuarioDePrueba();
const anfitrion = { ...usuarioDePrueba({ _id: '64b000000000000000000002', name: 'Andrés', lastName: 'Anfitrión' }) };

function estancia(cambios: Partial<EstanciaConDatos> = {}): EstanciaConDatos {
  return {
    _id: '65a000000000000000000001',
    listing: { _id: '66c000000000000000000001', title: 'Piso junto al hospital', city: 'Valencia', country: 'España', zone: '', photos: [], type: 'apartment' },
    host: anfitrion,
    guest: yo,
    checkIn: '2027-03-01T00:00:00.000Z',
    checkOut: '2027-03-05T00:00:00.000Z',
    guests: 1,
    reason: 'congreso',
    message: '',
    status: 'pendiente',
    createdAt: '2027-01-01T00:00:00.000Z',
    updatedAt: '2027-01-01T00:00:00.000Z',
    acciones: [],
    arrival: null,
    review: null,
    ...cambios,
  } as EstanciaConDatos;
}

let alerta: jest.SpyInstance;
beforeEach(() => {
  alerta = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

// Pulsa el botón de confirmación del último Alert (p. ej. «Cancelar estancia»).
const confirmarAlerta = async (texto: string) => {
  const botones = alerta.mock.calls.at(-1)?.[2] as AlertButton[];
  await act(async () => { botones.find((b) => b.text === texto)?.onPress?.(); });
};

test('sin estancias: mensaje vacío y botón para buscar alojamiento', async () => {
  const { api } = await montar(<MyStaysScreen />, { usuario: yo, rutas: { 'GET /stays': [] } });
  expect(await screen.findByText('Aún no has solicitado ninguna estancia.')).toBeTruthy();
  expect(api.de('GET', '/stays')[0].params).toEqual({ role: 'guest' });
  await fireEvent.press(screen.getByText('Buscar alojamiento'));
  expect(router.push).toHaveBeenCalledWith('/search');
});

test('muestra las estancias separadas y el estado de cada una', async () => {
  await montar(<MyStaysScreen />, {
    usuario: yo,
    rutas: {
      'GET /stays': [
        estancia({ _id: 'e1', status: 'pendiente', acciones: ['cancelar'] }),
        estancia({ _id: 'e2', status: 'finalizada', listing: { ...estancia().listing!, title: 'Estudio en Ruzafa' } }),
      ],
    },
  });
  expect(await screen.findByText('Próximas y en curso')).toBeTruthy();
  expect(screen.getByText('Anteriores')).toBeTruthy();
  expect(screen.getByText('Piso junto al hospital')).toBeTruthy();
  expect(screen.getByText('Estudio en Ruzafa')).toBeTruthy();
  expect(screen.getByText('Pendiente')).toBeTruthy();
  expect(screen.getByText('Finalizada')).toBeTruthy();
  // Solo los botones que la API permite (`acciones`).
  expect(screen.getByText('Cancelar estancia')).toBeTruthy();
  expect(screen.queryByText('Confirmar estancia')).toBeNull();
});

test('cancelar pide confirmación y manda la acción; la tarjeta se actualiza', async () => {
  const { api } = await montar(<MyStaysScreen />, {
    usuario: yo,
    rutas: {
      'GET /stays': [estancia({ acciones: ['cancelar'] })],
      'PATCH /stays/:id': estancia({ status: 'cancelada', acciones: [] }),
    },
  });
  await fireEvent.press(await screen.findByText('Cancelar estancia'));
  expect(alerta).toHaveBeenCalledWith('Cancelar estancia', '¿Cancelar esta estancia? No se puede deshacer.', expect.any(Array));
  expect(api.de('PATCH', '/stays/65a000000000000000000001')).toHaveLength(0);

  await confirmarAlerta('Cancelar estancia');
  expect(api.de('PATCH', '/stays/65a000000000000000000001')[0].datos).toEqual({ action: 'cancelar' });
  expect(await screen.findByText('Cancelada')).toBeTruthy();
  expect(screen.queryByText('Cancelar estancia')).toBeNull();
});

test('un 409 muestra el aviso y vuelve a pedir la lista', async () => {
  let vez = 0;
  const { api } = await montar(<MyStaysScreen />, {
    usuario: yo,
    rutas: {
      'GET /stays': () => (vez++ === 0 ? [estancia({ status: 'aceptada', acciones: ['confirmar'] })] : [estancia({ status: 'cancelada' })]),
      'PATCH /stays/:id': respuesta(409, { message: 'Estado incompatible', code: 'ESTADO_INCOMPATIBLE' }),
    },
  });
  await act(async () => { await fireEvent.press(await screen.findByText('Confirmar estancia')); });
  expect(await screen.findByText('La estancia ya no está en ese estado. Te mostramos su estado actual.')).toBeTruthy();
  await waitFor(() => expect(api.de('GET', '/stays')).toHaveLength(2));
  expect(await screen.findByText('Cancelada')).toBeTruthy();
});

test('la pestaña de anfitrión pide role=host', async () => {
  const { api } = await montar(<MyStaysScreen />, { usuario: yo, rutas: { 'GET /stays': [] } });
  await screen.findByText('Aún no has solicitado ninguna estancia.');
  await act(async () => { await fireEvent.press(screen.getByText('Solicitudes recibidas')); });
  expect(await screen.findByText('Cuando alguien solicite uno de tus alojamientos aparecerá aquí.')).toBeTruthy();
  expect(api.de('GET', '/stays').map((p) => p.params)).toEqual([{ role: 'guest' }, { role: 'host' }]);
});

test('error al cargar: mensaje y reintentar', async () => {
  let vez = 0;
  await montar(<MyStaysScreen />, {
    usuario: yo,
    rutas: { 'GET /stays': () => (vez++ === 0 ? respuesta(500, {}) : []) },
  });
  expect(await screen.findByText('Error en el servidor. Inténtalo más tarde.')).toBeTruthy();
  await act(async () => { await fireEvent.press(screen.getByText('Reintentar')); });
  expect(await screen.findByText('Aún no has solicitado ninguna estancia.')).toBeTruthy();
});

test('sin sesión manda al login', async () => {
  await montar(<MyStaysScreen />);
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/login'));
});
