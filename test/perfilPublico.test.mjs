// Pruebas del perfil público de otro médico (F1.17, `npm test`): mismos textos que la web (Medico.jsx).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  esPerfilNoDisponible, fechaCorta, galeriaPublica, idDeRuta, lugarDe, textoHuespedes, textoReferencias,
  textoRolAutor, textoTipoAlojamiento,
} from '../src/utils/perfilPublico.ts';

const ID = '64b7f0c2a1b2c3d4e5f60718';

test('idDeRuta solo acepta ObjectId', () => {
  assert.equal(idDeRuta(ID), ID);
  assert.equal(idDeRuta(` ${ID} `), ID);
  assert.equal(idDeRuta([ID, 'otro']), ID);
  assert.equal(idDeRuta('123'), null);
  assert.equal(idDeRuta(`${ID}0`), null);
  assert.equal(idDeRuta('zzzzzzzzzzzzzzzzzzzzzzzz'), null);
  assert.equal(idDeRuta(undefined), null);
  assert.equal(idDeRuta(null), null);
});

test('esPerfilNoDisponible: 404 (ámbito demo o no existe) y 400', () => {
  assert.equal(esPerfilNoDisponible({ status: 404 }), true);
  assert.equal(esPerfilNoDisponible({ status: 400 }), true);
  assert.equal(esPerfilNoDisponible({ status: 500 }), false);
  assert.equal(esPerfilNoDisponible({ status: 0 }), false);
  assert.equal(esPerfilNoDisponible(null), false);
});

test('textoReferencias como la web', () => {
  assert.equal(textoReferencias(null), 'Sin referencias todavía');
  assert.equal(textoReferencias({ total: 0, positiva: 0, neutral: 0, negativa: 0 }), 'Sin referencias todavía');
  assert.equal(textoReferencias({ total: 1, positiva: 1, neutral: 0, negativa: 0 }), '1 referencia · 1 positiva');
  assert.equal(textoReferencias({ total: 3, positiva: 0, neutral: 2, negativa: 1 }), '3 referencias · 0 positivas');
});

test('lugarDe une lo que haya', () => {
  assert.equal(lugarDe({ city: 'Madrid', country: 'España' }), 'Madrid, España');
  assert.equal(lugarDe({ zone: ' Centro ', city: '', country: 'España' }), 'Centro, España');
  assert.equal(lugarDe(null), '');
});

test('galeriaPublica solo URLs y sin repetir', () => {
  const u = 'https://res.cloudinary.com/demo/image/upload/v1/a.jpg';
  assert.deepEqual(galeriaPublica({ gallery: [u, '', 'Sin imagen', null, u] }), [u]);
  assert.deepEqual(galeriaPublica({ gallery: 'x' }), []);
  assert.deepEqual(galeriaPublica(undefined), []);
});

test('fechaCorta en UTC y sin Intl', () => {
  assert.equal(fechaCorta('2026-12-05T00:00:00.000Z'), '5 dic 2026');
  assert.equal(fechaCorta('2025-09-30T23:59:00.000Z'), '30 sept 2025');
  assert.equal(fechaCorta(''), '');
  assert.equal(fechaCorta('no es fecha'), '');
});

test('textos de alojamientos y referencias', () => {
  assert.equal(textoTipoAlojamiento('sofa'), 'Sofá');
  assert.equal(textoTipoAlojamiento('desconocido'), '');
  assert.equal(textoHuespedes(1), '1 huésped');
  assert.equal(textoHuespedes(3), '3 huéspedes');
  assert.equal(textoHuespedes(0), '');
  assert.equal(textoRolAutor('anfitrion'), 'como anfitrión');
  assert.equal(textoRolAutor('huesped'), 'como huésped');
});

test('en inglés (F9.11): fechas, plurales y textos', async (t) => {
  const { fijarIdioma } = await import('../src/i18n/index.ts');
  fijarIdioma('en');
  t.after(() => fijarIdioma('es'));
  assert.equal(fechaCorta('2026-12-05T00:00:00.000Z'), '5 Dec 2026');
  assert.equal(textoReferencias({ total: 1, positiva: 1, neutral: 0, negativa: 0 }), '1 reference · 1 positive');
  assert.equal(textoReferencias({ total: 3, positiva: 0, neutral: 2, negativa: 1 }), '3 references · 0 positive');
  assert.equal(textoHuespedes(1), '1 guest');
  assert.equal(textoHuespedes(3), '3 guests');
  assert.equal(textoRolAutor('anfitrion'), 'as host');
});
