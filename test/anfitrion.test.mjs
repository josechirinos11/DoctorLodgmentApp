// Pruebas de «Mis alojamientos» (F2.11, `npm test`): mismos criterios que la página «Anfitrión»
// de la web (F2.07) y los límites de la API (listing.model.js).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  FORM_NUEVO, MAX_FOTOS, MENSAJE_FOTOS_LLENAS, PASOS, aFormulario, alternar, avisoLoteFotos, avisoSobranFotos, datosAlojamiento,
  esBorradoBloqueado, esFotosLlenas, esNoVerificado, esOrdenInvalido, fotosValidas, hacerPortada, hayCambios, huecosFotos,
  mensajeErrorFoto, moverFoto, normalizarHora, textoEstado, textoFotos, validarAlojamiento, validarPaso,
} from '../src/utils/anfitrion.ts';

const valido = { ...FORM_NUEVO, title: 'Habitación cerca del hospital', city: 'Sevilla', country: 'España' };

const guardado = {
  _id: 'a1', host: 'u1', title: 'Piso luminoso', description: 'Tranquilo', type: 'alojamiento_entero', city: 'Cádiz',
  country: 'España', zone: 'Centro', nearby: 'Hospital Puerta del Mar', maxGuests: 3, amenities: ['wifi', 'cocina'],
  photos: ['https://x/1.jpg', 'https://x/2.jpg'], houseRules: 'Sin ruido', quickRules: ['no_fumar'], checkInTime: '15:00',
  checkOutTime: '11:00', languages: ['es', 'en'], minNights: 2, maxNights: 14, availableFrom: '2027-01-01T00:00:00.000Z',
  availableTo: '2027-06-30T00:00:00.000Z', isActive: true, exactLocation: { lat: 36.5, lng: -6.3 }, blockedPeriods: [],
};

test('pasos del formulario: el último son las fotos', () => {
  assert.deepEqual(PASOS.map((p) => p.id), ['basico', 'lugar', 'normas', 'estancias', 'fotos']);
});

test('aFormulario pasa la respuesta de la API al formulario', () => {
  const f = aFormulario(guardado);
  assert.equal(f.title, 'Piso luminoso');
  assert.equal(f.maxGuests, '3');
  assert.equal(f.minNights, '2');
  assert.equal(f.maxNights, '14');
  assert.equal(f.availableFrom, '2027-01-01');
  assert.equal(f.availableTo, '2027-06-30');
  assert.deepEqual(f.languages, ['es', 'en']);
  assert.ok(!('exactLocation' in f));
});

test('aFormulario de un anuncio antiguo (sin campos de F2.03) usa los valores por defecto', () => {
  const f = aFormulario({ title: 'Viejo', type: 'sofa', city: 'A', country: 'B', maxGuests: 1 });
  assert.equal(f.minNights, '1');
  assert.equal(f.maxNights, '30');
  assert.deepEqual(f.quickRules, []);
  assert.equal(f.houseRules, '');
  assert.equal(f.availableFrom, '');
  assert.deepEqual(aFormulario(null), FORM_NUEVO);
  assert.equal(aFormulario({ type: 'castillo' }).type, 'habitacion_privada');
});

test('datosAlojamiento: números, textos recortados, fechas vacías a null y sin exactLocation', () => {
  const d = datosAlojamiento({ ...valido, title: '  Hola  ', maxGuests: '2', minNights: '3', maxNights: '10', availableFrom: '' });
  assert.equal(d.title, 'Hola');
  assert.equal(d.maxGuests, 2);
  assert.equal(d.minNights, 3);
  assert.equal(d.maxNights, 10);
  assert.equal(d.availableFrom, null);
  assert.equal(d.availableTo, null);
  assert.ok(!('exactLocation' in d));
  assert.ok(!('isActive' in d));
});

test('hayCambios compara con lo guardado', () => {
  const f = aFormulario(guardado);
  assert.equal(hayCambios(f, guardado), false);
  assert.equal(hayCambios({ ...f, title: 'Otro' }, guardado), true);
  assert.equal(hayCambios({ ...f, title: 'Piso luminoso  ' }, guardado), false);
  assert.equal(hayCambios(FORM_NUEVO, null), false);
  assert.equal(hayCambios({ ...FORM_NUEVO, city: 'Lugo' }, null), true);
});

test('alternar añade o quita de la lista', () => {
  assert.deepEqual(alternar(['wifi'], 'cocina'), ['wifi', 'cocina']);
  assert.deepEqual(alternar(['wifi', 'cocina'], 'wifi'), ['cocina']);
});

test('normalizarHora entiende lo que se escribe a mano', () => {
  assert.equal(normalizarHora('9'), '09:00');
  assert.equal(normalizarHora('15'), '15:00');
  assert.equal(normalizarHora('930'), '09:30');
  assert.equal(normalizarHora('1500'), '15:00');
  assert.equal(normalizarHora('9:30'), '09:30');
  assert.equal(normalizarHora('9.30'), '09:30');
  assert.equal(normalizarHora('9h30'), '09:30');
  assert.equal(normalizarHora(' 11:00 '), '11:00');
  assert.equal(normalizarHora(''), '');
  assert.equal(normalizarHora('25'), '25');
  assert.equal(normalizarHora('10:75'), '10:75');
  assert.equal(normalizarHora('tarde'), 'tarde');
});

test('validarPaso: lo básico', () => {
  assert.equal(validarPaso(valido, 'basico'), null);
  assert.match(validarPaso({ ...valido, title: '  ' }, 'basico'), /título/);
  assert.match(validarPaso({ ...valido, title: 'x'.repeat(81) }, 'basico'), /80/);
  assert.match(validarPaso({ ...valido, maxGuests: '0' }, 'basico'), /entre 1 y 10/);
  assert.match(validarPaso({ ...valido, maxGuests: '11' }, 'basico'), /entre 1 y 10/);
  assert.match(validarPaso({ ...valido, maxGuests: '2.5' }, 'basico'), /entre 1 y 10/);
  assert.match(validarPaso({ ...valido, description: 'x'.repeat(2001) }, 'basico'), /2000/);
});

test('validarPaso: dónde', () => {
  assert.match(validarPaso({ ...valido, city: '' }, 'lugar'), /ciudad y el país/);
  assert.match(validarPaso({ ...valido, nearby: 'x'.repeat(201) }, 'lugar'), /200/);
  assert.equal(validarPaso(valido, 'lugar'), null);
});

test('validarPaso: servicios y normas (mascotas, horas, idiomas)', () => {
  assert.match(validarPaso({ ...valido, quickRules: ['no_mascotas'], amenities: ['admite_mascotas'] }, 'normas'), /mascotas/);
  assert.match(validarPaso({ ...valido, quickRules: ['no_cantar'] }, 'normas'), /norma no válida/);
  assert.match(validarPaso({ ...valido, checkInTime: '9:3' }, 'normas'), /llegada/);
  assert.match(validarPaso({ ...valido, checkOutTime: '24:00' }, 'normas'), /salida/);
  assert.match(validarPaso({ ...valido, houseRules: 'x'.repeat(1001) }, 'normas'), /1000/);
  assert.match(validarPaso({ ...valido, languages: Array.from({ length: 11 }, (_, i) => `a${String.fromCharCode(97 + i)}`) }, 'normas'), /10 idiomas/);
  assert.match(validarPaso({ ...valido, languages: ['ES'] }, 'normas'), /idioma no válido/);
  assert.equal(validarPaso({ ...valido, checkInTime: '15:00', checkOutTime: '', languages: ['es'] }, 'normas'), null);
});

test('validarPaso: estancias', () => {
  assert.match(validarPaso({ ...valido, minNights: '0' }, 'estancias'), /mínimas/);
  assert.match(validarPaso({ ...valido, maxNights: '31' }, 'estancias'), /máximas/);
  assert.match(validarPaso({ ...valido, minNights: '5', maxNights: '3' }, 'estancias'), /menos que las mínimas/);
  assert.match(validarPaso({ ...valido, availableFrom: '2027-02-01', availableTo: '2027-01-01' }, 'estancias'), /antes de empezar/);
  assert.equal(validarPaso({ ...valido, availableFrom: '2027-01-01' }, 'estancias'), null);
  assert.equal(validarPaso(valido, 'fotos'), null);
});

test('validarAlojamiento devuelve el primer error con su paso', () => {
  assert.equal(validarAlojamiento(valido), null);
  assert.deepEqual(validarAlojamiento({ ...valido, city: '', minNights: '0' }), { paso: 'lugar', mensaje: 'Indica la ciudad y el país.' });
  assert.equal(validarAlojamiento({ ...valido, maxNights: '40' }).paso, 'estancias');
});

test('fotos: portada, mover y huecos', () => {
  const f = ['a', 'b', 'c'];
  assert.deepEqual(moverFoto(f, 1, -1), ['b', 'a', 'c']);
  assert.deepEqual(moverFoto(f, 1, 1), ['a', 'c', 'b']);
  assert.equal(moverFoto(f, 0, -1), f);
  assert.equal(moverFoto(f, 2, 1), f);
  assert.deepEqual(hacerPortada(f, 2), ['c', 'a', 'b']);
  assert.equal(hacerPortada(f, 0), f);
  assert.deepEqual(fotosValidas({ photos: ['https://x/1.jpg', '', null, 'http://y/2.png'] }), ['https://x/1.jpg', 'http://y/2.png']);
  assert.equal(huecosFotos({ photos: ['a', 'b'] }), 8);
  assert.equal(huecosFotos(null), MAX_FOTOS);
  assert.equal(huecosFotos({ photos: Array(12).fill('a') }), 0);
});

test('avisos del lote de fotos', () => {
  assert.equal(avisoSobranFotos(0), '');
  assert.match(avisoSobranFotos(1), /Una foto/);
  assert.match(avisoSobranFotos(3), /3 fotos no/);
  assert.equal(avisoLoteFotos(2, 2, 0), '');
  assert.match(avisoLoteFotos(1, 3, 0), /1 de 3/);
  assert.match(avisoLoteFotos(2, 2, 1), /Una foto/);
});

test('errores de la API', () => {
  assert.equal(esFotosLlenas({ status: 400, message: 'Máximo 10 fotos' }), true);
  assert.equal(esFotosLlenas({ status: 400, message: 'Falta la imagen' }), false);
  assert.equal(mensajeErrorFoto({ status: 400, message: 'Máximo 10 fotos' }, 'otro'), MENSAJE_FOTOS_LLENAS);
  assert.equal(mensajeErrorFoto({ status: 413 }, 'Muy grande'), 'Muy grande');
  assert.equal(esOrdenInvalido({ status: 400, code: 'ORDEN_INVALIDO' }), true);
  assert.equal(esBorradoBloqueado({ status: 409 }), true);
  assert.equal(esBorradoBloqueado({ status: 404 }), false);
  assert.equal(esNoVerificado({ status: 403, code: 'NO_VERIFICADO' }), true);
  assert.equal(esNoVerificado({ status: 403, code: 'EMAIL_NO_VERIFICADO' }), false);
});

test('textos de la lista', () => {
  assert.equal(textoEstado({ isActive: true }), 'Publicado');
  assert.equal(textoEstado({ isActive: false }), 'Desactivado');
  assert.equal(textoFotos(0), 'Sin fotos');
  assert.equal(textoFotos(1), '1 foto');
  assert.equal(textoFotos(4), '4 fotos');
});
