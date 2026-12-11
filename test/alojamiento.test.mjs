// Pruebas del detalle del alojamiento (F2.10, `npm test`): mismos criterios que la web
// (DoctorLodgmentFrontend: logica/alojamiento.js tras F2.03 y F2.08).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  DIAS_CALENDARIO, esAlojamientoNoDisponible, estadoDia, fotosDe, mesVisible, normasDelAnuncio, rangoCalendario,
  TEXTO_NORMA, textoFechasOfrecidas, textoNoches,
} from '../src/utils/alojamiento.ts';

test('normasDelAnuncio: solo lo rellenado y noches por defecto 1..30', () => {
  assert.deepEqual(normasDelAnuncio({}), {
    normas: [], reglas: '', llegada: '', salida: '', idiomas: [], minNights: 1, maxNights: 30,
  });
  assert.deepEqual(normasDelAnuncio(null).maxNights, 30);
  const n = normasDelAnuncio({
    quickRules: ['no_fumar', 'inventada', 'silencio_nocturno'],
    houseRules: '  Sin zapatos en casa  ',
    checkInTime: '15:00',
    checkOutTime: '25:00',
    languages: ['es', '', 'en'],
    minNights: 2,
    maxNights: 7,
  });
  assert.deepEqual(n.normas, ['no_fumar', 'silencio_nocturno']);
  assert.equal(n.reglas, 'Sin zapatos en casa');
  assert.equal(n.llegada, '15:00');
  assert.equal(n.salida, '');
  assert.deepEqual(n.idiomas, ['es', 'en']);
  assert.equal(n.minNights, 2);
  assert.equal(n.maxNights, 7);
  assert.equal(TEXTO_NORMA.no_fumar, 'No fumar');
});

test('textoNoches como la web', () => {
  assert.equal(textoNoches({ minNights: 1, maxNights: 30 }), 'Hasta 30 noches por estancia');
  assert.equal(textoNoches({ minNights: 1, maxNights: 1 }), 'Estancias de 1 noche');
  assert.equal(textoNoches({ minNights: 3, maxNights: 3 }), 'Estancias de 3 noches');
  assert.equal(textoNoches({ minNights: 2, maxNights: 7 }), 'De 2 a 7 noches por estancia');
});

test('fotosDe: solo URLs http(s) sin repetir, en orden (la primera es la portada)', () => {
  assert.deepEqual(fotosDe({ photos: ['https://a/1.jpg', 'x', null, 'https://a/1.jpg', 'http://b/2.jpg'] }), ['https://a/1.jpg', 'http://b/2.jpg']);
  assert.deepEqual(fotosDe({}), []);
  assert.deepEqual(fotosDe(null), []);
});

test('textoFechasOfrecidas', () => {
  assert.equal(textoFechasOfrecidas({}), '');
  assert.equal(textoFechasOfrecidas({ availableFrom: '2027-01-01T00:00:00.000Z' }), 'Desde el 1 ene 2027');
  assert.equal(textoFechasOfrecidas({ availableTo: '2027-06-30T00:00:00.000Z' }), 'Hasta el 30 jun 2027');
  assert.equal(
    textoFechasOfrecidas({ availableFrom: '2027-01-01T00:00:00.000Z', availableTo: '2027-06-30T00:00:00.000Z' }),
    'Desde el 1 ene 2027 hasta el 30 jun 2027',
  );
  assert.equal(textoFechasOfrecidas({ availableFrom: 'no es fecha' }), '');
});

test('calendario: rango de 366 días, estado de cada día y meses visibles', () => {
  assert.equal(DIAS_CALENDARIO, 366);
  assert.deepEqual(rangoCalendario('2026-12-11'), { from: '2026-12-11', to: '2027-12-12' });
  const ocupados = new Set(['2026-12-20']);
  assert.equal(estadoDia('2026-12-10', '2026-12-11', ocupados), 'pasado');
  assert.equal(estadoDia('2026-12-11', '2026-12-11', ocupados), 'libre');
  assert.equal(estadoDia('2026-12-20', '2026-12-11', ocupados), 'no_disponible');
  assert.deepEqual(mesVisible('2026-12-11', 0), { anio: 2026, mes: 11 });
  assert.deepEqual(mesVisible('2026-12-11', 1), { anio: 2027, mes: 0 });
  assert.deepEqual(mesVisible('2026-12-11', 11), { anio: 2027, mes: 10 });
});

test('esAlojamientoNoDisponible: 404 y 400', () => {
  assert.equal(esAlojamientoNoDisponible({ status: 404 }), true);
  assert.equal(esAlojamientoNoDisponible({ status: 400 }), true);
  assert.equal(esAlojamientoNoDisponible({ status: 500 }), false);
  assert.equal(esAlojamientoNoDisponible(null), false);
});
