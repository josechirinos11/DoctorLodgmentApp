// Perfil público de un médico (PublicProfileScreen, F1.17 + F5.12) con la API simulada.
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import React from 'react';

import PublicProfileScreen from '../../../src/modules/profile/screens/PublicProfileScreen';
import type { PerfilPublico } from '../../../src/types';
import { montar, respuesta, router, usuarioDePrueba } from '../entorno';

const yo = usuarioDePrueba();
const ID = '64b0000000000000000000aa';

function perfil(cambios: Partial<PerfilPublico> = {}): PerfilPublico {
  return {
    usuario: {
      _id: ID, name: 'Marta', lastName: 'Ruiz', city: 'Sevilla', country: 'España', profileImage: '', gallery: [],
      isActive: true, createdAt: '2026-02-10T00:00:00.000Z', specialties: ['cardiology'], bio: 'Cardióloga en Sevilla.',
      languages: ['es', 'en'], workplace: 'Hospital Virgen del Rocío',
    },
    referencias: { total: 0, positiva: 0, neutral: 0, negativa: 0 },
    alojamientos: [],
    seguimiento: { following: false, followsYou: true, followersCount: 4, followingCount: 2 },
    ...cambios,
  };
}

const rutasBase = {
  'GET /profiles/:id': perfil(),
  'GET /references/user/:id': { resumen: { total: 0, positiva: 0, neutral: 0, negativa: 0 }, referencias: [] },
  'GET /specialties': [{ code: 'cardiology', name: { es: 'Cardiología', en: 'Cardiology' }, order: 1 }],
};

test('muestra los datos públicos, la especialidad por su nombre y los contadores', async () => {
  const { api } = await montar(<PublicProfileScreen />, { usuario: yo, parametros: { id: ID }, rutas: rutasBase });
  expect(await screen.findAllByText('Marta Ruiz')).not.toHaveLength(0);
  expect(screen.getByText('Título verificado')).toBeTruthy();
  expect(await screen.findByText('Cardiología')).toBeTruthy();
  expect(screen.getByText('Hospital Virgen del Rocío')).toBeTruthy();
  expect(screen.getByText('Cardióloga en Sevilla.')).toBeTruthy();
  expect(screen.getByText('4 seguidores')).toBeTruthy();
  expect(screen.getByText('Te sigue')).toBeTruthy();
  expect(screen.getByText('Todavía no ha recibido valoraciones.')).toBeTruthy();
  expect(api.de('GET', `/profiles/${ID}`)).toHaveLength(1);
  expect(api.noSimuladas).toEqual([]);
});

test('seguir: llama a la API y actualiza el botón y el contador', async () => {
  const { api } = await montar(<PublicProfileScreen />, {
    usuario: yo,
    parametros: { id: ID },
    rutas: { ...rutasBase, 'POST /profiles/:id/follow': { following: true, followsYou: true, followersCount: 5, followingCount: 2 } },
  });
  await act(async () => { await fireEvent.press(await screen.findByText('Seguir')); });
  expect(api.de('POST', `/profiles/${ID}/follow`)).toHaveLength(1);
  expect(await screen.findByText('Dejar de seguir')).toBeTruthy();
  expect(screen.getByText('5 seguidores')).toBeTruthy();
});

test('«Escribir» abre la conversación con ese médico', async () => {
  await montar(<PublicProfileScreen />, { usuario: yo, parametros: { id: ID }, rutas: rutasBase });
  await fireEvent.press(await screen.findByText('Escribir'));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/mensajes/[id]', params: { id: ID } });
});

test('mi propio perfil: sin seguir ni escribir', async () => {
  const propio = perfil({ usuario: { ...perfil().usuario, _id: yo._id } });
  await montar(<PublicProfileScreen />, {
    usuario: yo,
    parametros: { id: yo._id },
    rutas: { ...rutasBase, 'GET /profiles/:id': propio },
  });
  expect(await screen.findByText('Así ven tu perfil los demás médicos.')).toBeTruthy();
  expect(screen.queryByText('Seguir')).toBeNull();
  expect(screen.queryByText('Escribir')).toBeNull();
});

test('perfil que no existe (404): «Perfil no disponible»', async () => {
  await montar(<PublicProfileScreen />, {
    usuario: yo,
    parametros: { id: ID },
    rutas: { ...rutasBase, 'GET /profiles/:id': respuesta(404, { message: 'Perfil no encontrado' }) },
  });
  expect(await screen.findByText('Este perfil no existe o no está disponible para ti.')).toBeTruthy();
});

test('id de ruta no válido: no llama a la API', async () => {
  const { api } = await montar(<PublicProfileScreen />, { usuario: yo, parametros: { id: 'no-es-un-id' }, rutas: rutasBase });
  expect(await screen.findByText('Este perfil no existe o no está disponible para ti.')).toBeTruthy();
  expect(api.de('GET', '/profiles/no-es-un-id')).toHaveLength(0);
});

test('error de red: mensaje y reintentar', async () => {
  const { SIN_RED } = require('../entorno');
  let vez = 0;
  await montar(<PublicProfileScreen />, {
    usuario: yo,
    parametros: { id: ID },
    rutas: { ...rutasBase, 'GET /profiles/:id': () => (vez++ === 0 ? SIN_RED : perfil()) },
  });
  expect(await screen.findByText('No se pudo cargar el perfil')).toBeTruthy();
  await act(async () => { await fireEvent.press(screen.getByText('Reintentar')); });
  await waitFor(() => expect(screen.getAllByText('Marta Ruiz').length).toBeGreaterThan(0));
});
