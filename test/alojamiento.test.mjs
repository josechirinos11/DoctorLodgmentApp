// Pruebas del detalle del alojamiento (F2.10) y de la solicitud de estancia (F3.08, `npm test`): mismos criterios que la web
// (DoctorLodgmentFrontend: logica/alojamiento.js tras F2.03 y F2.08).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { fijarIdioma } from '../src/i18n/index.ts';

import {
  ayudaCalendario, datosSolicitud, DIAS_CALENDARIO, diaElegible, elegirEstancia, esAlojamientoNoDisponible, estadoDia,
  FORM_SOLICITUD_INICIAL, fotosDe, mensajeErrorSolicitud, mesVisible, MOTIVOS, nochesEntre, nochesOcupadas, normasDelAnuncio,
  rangoCalendario, recargasTrasError, resumenFechas, SIN_FECHAS, TEXTO_MOTIVO, TEXTO_NORMA, textoFechasOfrecidas, textoNoches,
  validarFechas, validarSolicitud,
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

// ---- Solicitar una estancia (F3.08), como la web tras F2.08 ----

const HOY = '2027-03-10';
const OCUPADOS = new Set(['2027-03-15', '2027-03-16']);

test('nochesOcupadas: solo las noches [llegada, salida)', () => {
  assert.deepEqual(nochesOcupadas('2027-03-12', '2027-03-15', OCUPADOS), []);
  assert.deepEqual(nochesOcupadas('2027-03-14', '2027-03-17', OCUPADOS), ['2027-03-15', '2027-03-16']);
  assert.deepEqual(nochesOcupadas('2027-03-15', '2027-03-15', OCUPADOS), []);
  assert.equal(nochesEntre('2027-02-27', '2027-03-02'), 3);
});

test('diaElegible: ocupado solo como salida con la noche anterior libre', () => {
  const ctx = { hoy: HOY, checkIn: '', checkOut: '', noDisponibles: OCUPADOS };
  assert.equal(diaElegible('2027-03-09', ctx), false); // pasado
  assert.equal(diaElegible('2027-03-12', ctx), true);
  assert.equal(diaElegible('2027-03-15', ctx), false); // ocupado como llegada
  assert.equal(diaElegible('2027-03-15', { ...ctx, checkIn: '2027-03-12' }), true); // salida
  assert.equal(diaElegible('2027-03-16', { ...ctx, checkIn: '2027-03-12' }), false); // noche del 15 ocupada
  assert.equal(diaElegible('2027-03-15', { ...ctx, checkIn: '2027-03-12', checkOut: '2027-03-14' }), false);
});

test('elegirEstancia: llegada, salida y vuelta a empezar', () => {
  let f = elegirEstancia(SIN_FECHAS, '2027-03-12');
  assert.deepEqual(f, { checkIn: '2027-03-12', checkOut: '' });
  assert.deepEqual(elegirEstancia(f, '2027-03-11'), { checkIn: '2027-03-11', checkOut: '' });
  f = elegirEstancia(f, '2027-03-14');
  assert.deepEqual(f, { checkIn: '2027-03-12', checkOut: '2027-03-14' });
  assert.deepEqual(elegirEstancia(f, '2027-03-20'), { checkIn: '2027-03-20', checkOut: '' });
});

test('validarFechas: mismos casos que la web', () => {
  const ctx = { hoy: HOY, minNights: 2, maxNights: 5, noDisponibles: OCUPADOS };
  assert.equal(validarFechas(SIN_FECHAS, ctx), 'Elige las fechas de llegada y salida.');
  assert.equal(validarFechas({ checkIn: '2027-03-09', checkOut: '2027-03-12' }, ctx), 'La llegada no puede ser en el pasado.');
  assert.equal(validarFechas({ checkIn: '2027-03-12', checkOut: '2027-03-12' }, ctx), 'La salida debe ser posterior a la llegada.');
  assert.equal(validarFechas({ checkIn: '2027-03-12', checkOut: '2027-03-13' }, ctx), 'Este alojamiento pide como mínimo 2 noches.');
  assert.equal(validarFechas({ checkIn: '2027-03-01', checkOut: '2027-03-09' }, { ...ctx, hoy: '2027-03-01' }), 'Este alojamiento admite como máximo 5 noches.');
  assert.equal(validarFechas({ checkIn: '2027-03-12', checkOut: '2027-04-12' }, { hoy: HOY }), 'Como máximo 30 noches por estancia.');
  assert.equal(validarFechas({ checkIn: '2027-03-12', checkOut: '2027-03-15' }, ctx), null); // sale en un día ocupado
  assert.equal(validarFechas({ checkIn: '2027-03-14', checkOut: '2027-03-17' }, ctx), 'Las fechas incluyen días ocupados: 2 noches (desde el 15 mar 2027). Elige otras.');
  assert.equal(validarFechas({ checkIn: '2027-03-13', checkOut: '2027-03-16' }, ctx), 'Las fechas incluyen días ocupados: la noche del 15 mar 2027. Elige otras.');
  const ofrecidas = { ...ctx, availableFrom: '2027-03-12T00:00:00.000Z', availableTo: '2027-03-20T00:00:00.000Z' };
  assert.equal(validarFechas({ checkIn: '2027-03-11', checkOut: '2027-03-13' }, ofrecidas), 'Fuera de las fechas disponibles.');
  assert.equal(validarFechas({ checkIn: '2027-03-18', checkOut: '2027-03-21' }, ofrecidas), 'Fuera de las fechas disponibles.');
  assert.equal(validarFechas({ checkIn: '2027-03-18', checkOut: '2027-03-20' }, ofrecidas), null);
  assert.equal(validarFechas({ checkIn: '2027-03-12', checkOut: '2027-03-20' }, { hoy: HOY, maxNights: 1 }), 'Este alojamiento admite como máximo 1 noche.');
});

test('validarSolicitud y datosSolicitud', () => {
  const fechas = { checkIn: '2027-03-12', checkOut: '2027-03-14' };
  const ctx = { hoy: HOY, maxGuests: 2 };
  assert.equal(validarSolicitud(fechas, FORM_SOLICITUD_INICIAL, ctx), null);
  assert.equal(validarSolicitud(fechas, { guests: 0, message: '' }, ctx), 'Indica cuántos huéspedes sois.');
  assert.equal(validarSolicitud(fechas, { guests: 3, message: '' }, ctx), 'Este alojamiento admite hasta 2 huéspedes.');
  assert.equal(validarSolicitud(fechas, { guests: 1, message: 'x'.repeat(1001) }, ctx), 'El mensaje admite como máximo 1000 caracteres.');
  assert.equal(validarSolicitud(SIN_FECHAS, FORM_SOLICITUD_INICIAL, ctx), 'Elige las fechas de llegada y salida.');
  assert.deepEqual(datosSolicitud('L1', fechas, { guests: 2, reason: 'rotacion', message: '  Hola  ' }),
    { listing: 'L1', checkIn: '2027-03-12', checkOut: '2027-03-14', guests: 2, reason: 'rotacion', message: 'Hola' });
  assert.equal('message' in datosSolicitud('L1', fechas, { guests: 1, reason: 'otro', message: '   ' }), false);
  // F4.10: con evento se envía `event`; sin él, no va.
  assert.equal(datosSolicitud('L1', fechas, FORM_SOLICITUD_INICIAL, 'E1').event, 'E1');
  assert.equal('event' in datosSolicitud('L1', fechas, FORM_SOLICITUD_INICIAL, null), false);
  assert.deepEqual(MOTIVOS, ['congreso', 'rotacion', 'guardia', 'curso', 'otro']);
  assert.equal(TEXTO_MOTIVO.rotacion, 'Rotación');
});

test('textos del calendario y del pie', () => {
  assert.match(ayudaCalendario(SIN_FECHAS, false), /no se pueden reservar/);
  assert.equal(ayudaCalendario(SIN_FECHAS, true), 'Toca el día de llegada y después el de salida.');
  assert.match(ayudaCalendario({ checkIn: '2027-03-12', checkOut: '' }, true), /^Llegada el 12 mar 2027\. Ahora toca/);
  assert.equal(ayudaCalendario({ checkIn: '2027-03-12', checkOut: '2027-03-13' }, true), 'Llegada el 12 mar 2027 y salida el 13 mar 2027: 1 noche.');
  assert.equal(resumenFechas({ checkIn: '2027-03-12', checkOut: '2027-03-15' }), '12 mar 2027 → 15 mar 2027 · 3 noches');
  assert.equal(resumenFechas({ checkIn: '2027-03-12', checkOut: '' }), '');
});

test('errores de POST /stays: qué recargar y qué texto', () => {
  assert.deepEqual(recargasTrasError({ status: 409, code: 'FECHAS_NO_DISPONIBLES' }), { calendario: true, perfil: false, alojamiento: false });
  assert.deepEqual(recargasTrasError({ status: 403, code: 'NO_VERIFICADO' }), { calendario: false, perfil: true, alojamiento: false });
  assert.deepEqual(recargasTrasError({ status: 403, code: 'EMAIL_NO_VERIFICADO' }), { calendario: false, perfil: true, alojamiento: false });
  assert.deepEqual(recargasTrasError({ status: 400, code: 'ESTANCIA_CORTA' }), { calendario: false, perfil: false, alojamiento: true });
  assert.deepEqual(recargasTrasError({ status: 404 }), { calendario: false, perfil: false, alojamiento: true });
  assert.deepEqual(recargasTrasError(null), { calendario: false, perfil: false, alojamiento: false });
  // F4.10: el 404 del evento vinculado no es del anuncio.
  assert.deepEqual(recargasTrasError({ status: 404, code: 'EVENTO_NO_ENCONTRADO' }), { calendario: false, perfil: false, alojamiento: false });
  assert.equal(mensajeErrorSolicitud({ status: 404, code: 'EVENTO_NO_ENCONTRADO' }), null);
  assert.match(mensajeErrorSolicitud({ status: 409, code: 'FECHAS_NO_DISPONIBLES' }), /actualizado el calendario/);
  assert.equal(mensajeErrorSolicitud({ status: 400, code: 'ESTANCIA_LARGA', message: 'Este alojamiento admite como máximo 3 noches' }),
    'Este alojamiento admite como máximo 3 noches. El anfitrión ha cambiado las normas: revisa las fechas.');
  assert.equal(mensajeErrorSolicitud({ status: 409, message: 'Ya tienes una solicitud pendiente para este alojamiento' }), null);
  assert.equal(mensajeErrorSolicitud({ status: 403, code: 'NO_VERIFICADO', message: 'x' }), null);
});

test('en inglés: normas, noches, fechas y validación (F9.11)', (t) => {
  fijarIdioma('en');
  t.after(() => fijarIdioma('es'));
  assert.equal(TEXTO_NORMA.no_fumar, 'No smoking');
  assert.equal(TEXTO_MOTIVO.rotacion, 'Rotation');
  assert.equal(textoNoches({ minNights: 1, maxNights: 1 }), 'Stays of 1 night');
  assert.equal(textoNoches({ minNights: 2, maxNights: 7 }), '2 to 7 nights per stay');
  assert.equal(textoFechasOfrecidas({ availableFrom: '2027-01-01T00:00:00.000Z', availableTo: '2027-06-30T00:00:00.000Z' }), 'From 1 Jan 2027 to 30 Jun 2027');
  assert.equal(resumenFechas({ checkIn: '2026-12-12', checkOut: '2026-12-15' }), '12 Dec 2026 → 15 Dec 2026 · 3 nights');
  assert.equal(validarFechas(SIN_FECHAS, { hoy: '2026-12-01' }), 'Choose your arrival and departure dates.');
});
