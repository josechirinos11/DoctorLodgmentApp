// Pruebas de «Mis alojamientos» (F2.11, `npm test`): mismos criterios que la página «Anfitrión»
// de la web (F2.07) y los límites de la API (listing.model.js).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { fijarIdioma } from '../src/i18n/index.ts';

import {
  FORM_NUEVO, MAX_FOTOS, mensajeFotosLlenas, PASOS, aFormulario, alternar, avisoLoteFotos, avisoSobranFotos, datosAlojamiento,
  esBorradoBloqueado, esFotosLlenas, esNoVerificado, esOrdenInvalido, fotosValidas, hacerPortada, hayCambios, huecosFotos,
  mensajeErrorFoto, moverFoto, normalizarHora, textoEstado, textoFotos, validarAlojamiento, validarPaso,
  bloqueoParaApi, bloqueosVigentes, elegirDiaBloqueo, estadoDiaAnfitrion, estanciasAceptadas, MAX_DIAS_BLOQUEO, mismoPunto,
  puntoValido, redondearPunto, textoDias, textoNumeroDias, textoPunto, ultimoDia, validarBloqueo, zonaPublica,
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
  assert.deepEqual(f.exactLocation, { lat: 36.5, lng: -6.3 });
  assert.equal(aFormulario({ ...guardado, exactLocation: null }).exactLocation, null);
  assert.equal(aFormulario({ ...guardado, exactLocation: { lat: 95, lng: 0 } }).exactLocation, null);
  assert.equal(f.address, '');
  const conLlegada = aFormulario({ ...guardado, address: 'Calle Ancha 3', arrivalInstructions: 'Llaves en el bar' });
  assert.equal(conLlegada.address, 'Calle Ancha 3');
  assert.equal(conLlegada.arrivalInstructions, 'Llaves en el bar');
});

test('dirección e instrucciones de llegada (F3.03): se recortan, se envían siempre y se validan en «Dónde»', () => {
  const d = datosAlojamiento({ ...valido, address: '  Calle Ancha 3 ', arrivalInstructions: ' Llaves en el bar ' });
  assert.equal(d.address, 'Calle Ancha 3');
  assert.equal(d.arrivalInstructions, 'Llaves en el bar');
  assert.equal(datosAlojamiento(valido).address, '');
  assert.equal(validarPaso({ ...valido, address: 'x'.repeat(301) }, 'lugar'), 'La dirección admite como máximo 300 caracteres.');
  assert.match(validarPaso({ ...valido, arrivalInstructions: 'x'.repeat(2001) }, 'lugar'), /instrucciones de llegada/);
  assert.equal(validarPaso({ ...valido, address: 'x'.repeat(300), arrivalInstructions: 'y'.repeat(2000) }, 'lugar'), null);
  const f = aFormulario({ ...guardado, address: 'A' });
  assert.equal(hayCambios({ ...f, address: 'B' }, { ...guardado, address: 'A' }), true);
  assert.equal(hayCambios(f, { ...guardado, address: 'A' }), false);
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

test('datosAlojamiento: números, textos recortados, fechas vacías a null y exactLocation (null la quita)', () => {
  const d = datosAlojamiento({ ...valido, title: '  Hola  ', maxGuests: '2', minNights: '3', maxNights: '10', availableFrom: '' });
  assert.equal(d.title, 'Hola');
  assert.equal(d.maxGuests, 2);
  assert.equal(d.minNights, 3);
  assert.equal(d.maxNights, 10);
  assert.equal(d.availableFrom, null);
  assert.equal(d.availableTo, null);
  assert.equal(d.exactLocation, null);
  assert.ok(!('isActive' in d));
  assert.deepEqual(datosAlojamiento({ ...valido, exactLocation: { lat: 37.38, lng: -5.99 } }).exactLocation, { lat: 37.38, lng: -5.99 });
});

test('hayCambios compara con lo guardado', () => {
  const f = aFormulario(guardado);
  assert.equal(hayCambios(f, guardado), false);
  assert.equal(hayCambios({ ...f, title: 'Otro' }, guardado), true);
  assert.equal(hayCambios({ ...f, title: 'Piso luminoso  ' }, guardado), false);
  assert.equal(hayCambios({ ...f, exactLocation: { lat: 36.51, lng: -6.3 } }, guardado), true);
  assert.equal(hayCambios({ ...f, exactLocation: null }, guardado), true);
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
  // Primero el code; sin code, el status y el texto (API anterior).
  assert.equal(esFotosLlenas({ status: 409, code: 'FOTOS_LLENAS', message: 'Máximo 10 fotos' }), true);
  assert.equal(esFotosLlenas({ status: 409, code: 'FOTOS_LLENAS', message: 'otro texto' }), true);
  assert.equal(esFotosLlenas({ status: 409, code: 'OTRO', message: 'Máximo 10 fotos' }), false);
  assert.equal(esFotosLlenas({ status: 400, message: 'Máximo 10 fotos' }), true);
  assert.equal(esFotosLlenas({ status: 409, message: 'Máximo 10 fotos' }), true);
  assert.equal(esFotosLlenas({ status: 400, message: 'Falta la imagen' }), false);
  assert.equal(mensajeErrorFoto({ status: 409, code: 'FOTOS_LLENAS', message: 'Máximo 10 fotos' }, 'otro'), mensajeFotosLlenas());
  assert.equal(mensajeErrorFoto({ status: 400, message: 'Máximo 10 fotos' }, 'otro'), mensajeFotosLlenas());
  assert.equal(mensajeErrorFoto({ status: 413 }, 'Muy grande'), 'Muy grande');
  assert.equal(esOrdenInvalido({ status: 400, code: 'ORDEN_INVALIDO' }), true);
  assert.equal(esBorradoBloqueado({ status: 409, code: 'ALOJAMIENTO_CON_ESTANCIAS' }), true);
  assert.equal(esBorradoBloqueado({ status: 409, code: 'OTRO' }), false);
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

// ---- F2.12: ubicación y calendario del anfitrión ----

test('ubicación: redondeo, validez, texto, comparación y zona pública [lng, lat]', () => {
  assert.deepEqual(redondearPunto({ lat: 37.123456789, lng: -5.987654321 }), { lat: 37.123457, lng: -5.987654 });
  // Longitudes de Leaflet tras dar la vuelta al mundo.
  assert.deepEqual(redondearPunto({ lat: 10, lng: 362 }), { lat: 10, lng: 2 });
  assert.equal(redondearPunto({ lat: 91, lng: 0 }), null);
  assert.equal(redondearPunto(null), null);
  assert.equal(redondearPunto({ lat: Number.NaN, lng: 1 }), null);
  assert.equal(puntoValido({ lat: '1', lng: 2 }), false);
  assert.equal(textoPunto({ lat: 37.1, lng: -5.9 }), '37.10000, -5.90000');
  assert.equal(textoPunto(null), '');
  assert.equal(mismoPunto(null, null), true);
  assert.equal(mismoPunto({ lat: 1, lng: 2 }, { lat: 1, lng: 2 }), true);
  assert.equal(mismoPunto({ lat: 1, lng: 2 }, null), false);
  assert.equal(mismoPunto({ lat: 1, lng: 2 }, { lat: 1, lng: 2.000001 }), false);
  assert.deepEqual(zonaPublica({ location: { type: 'Point', coordinates: [-6.3, 36.5] } }), { lat: 36.5, lng: -6.3 });
  assert.equal(zonaPublica({ location: null }), null);
  assert.equal(zonaPublica(null), null);
});

test('bloqueos: elegir días, validar y cuerpo para la API (end = primer día libre)', () => {
  const hoy = '2027-03-10';
  let r = elegirDiaBloqueo({ desde: '', hasta: '' }, '2027-03-15');
  assert.deepEqual(r, { desde: '2027-03-15', hasta: '' });
  assert.deepEqual(elegirDiaBloqueo(r, '2027-03-15'), { desde: '2027-03-15', hasta: '2027-03-15' });
  assert.deepEqual(elegirDiaBloqueo(r, '2027-03-12'), { desde: '2027-03-12', hasta: '' });
  r = elegirDiaBloqueo(r, '2027-03-20');
  assert.deepEqual(r, { desde: '2027-03-15', hasta: '2027-03-20' });
  assert.deepEqual(elegirDiaBloqueo(r, '2027-03-25'), { desde: '2027-03-25', hasta: '' });

  assert.equal(validarBloqueo(r, hoy), null);
  assert.equal(validarBloqueo({ desde: '2027-03-15', hasta: '' }, hoy), null);
  assert.match(validarBloqueo({ desde: '', hasta: '' }, hoy), /primer y el último día/);
  assert.match(validarBloqueo({ desde: '2027-03-01', hasta: '2027-03-12' }, hoy), /pasados/);
  assert.match(validarBloqueo({ desde: '2027-03-15', hasta: '2027-03-14' }, hoy), /anterior/);
  assert.match(validarBloqueo({ desde: '2027-03-15', hasta: '2028-03-15' }, hoy), new RegExp(`${MAX_DIAS_BLOQUEO} días`));
  assert.match(validarBloqueo({ ...r, nota: 'x'.repeat(201) }, hoy), /200 caracteres/);

  assert.deepEqual(bloqueoParaApi({ ...r, nota: '  Vacaciones ' }), { start: '2027-03-15', end: '2027-03-21', note: 'Vacaciones' });
  // Un solo día; fin de mes y de año.
  assert.deepEqual(bloqueoParaApi({ desde: '2027-12-31', hasta: '' }), { start: '2027-12-31', end: '2028-01-01', note: '' });
  assert.equal(ultimoDia('2027-03-01'), '2027-02-28');
});

test('calendario del anfitrión: bloqueos vigentes, estancias aceptadas y estado de cada día', () => {
  const hoy = '2027-03-10';
  const bloqueos = bloqueosVigentes([
    { _id: 'b2', start: '2027-04-01', end: '2027-04-05', note: '' },
    { _id: 'b0', start: '2027-02-01', end: '2027-03-10', note: 'pasado' },
    { _id: 'b1', start: '2027-03-09', end: '2027-03-12', note: '' },
  ], hoy);
  assert.deepEqual(bloqueos.map((b) => b._id), ['b1', 'b2']);
  assert.deepEqual(bloqueosVigentes(undefined, hoy), []);

  const s = (id, listing, status, checkIn, checkOut) => ({
    _id: id, listing: listing && { _id: listing }, status, checkIn: `${checkIn}T00:00:00.000Z`, checkOut: `${checkOut}T00:00:00.000Z`,
    guest: { _id: 'g', name: 'Ana', lastName: 'Ruiz' },
  });
  const estancias = estanciasAceptadas([
    s('e3', 'a1', 'aceptada', '2027-05-01', '2027-05-04'),
    s('e1', 'a1', 'aceptada', '2027-03-20', '2027-03-22'),
    s('e2', 'a1', 'pendiente', '2027-03-25', '2027-03-27'),
    s('e4', 'otro', 'aceptada', '2027-03-25', '2027-03-27'),
    s('e5', 'a1', 'aceptada', '2027-03-01', '2027-03-10'),
    s('e6', null, 'aceptada', '2027-03-25', '2027-03-27'),
    s('e7', 'a1', 'confirmada', '2027-04-01', '2027-04-03'),
    s('e8', 'a1', 'en_curso', '2027-03-16', '2027-03-19'),
    s('e9', 'a1', 'cancelada', '2027-04-10', '2027-04-12'),
    s('e10', 'a1', 'finalizada', '2027-03-11', '2027-03-13'),
  ], 'a1', hoy);
  // Las que ocupan (aceptada, confirmada, en curso) y no han terminado.
  assert.deepEqual(estancias.map((e) => [e._id, e.start, e.end, e.status]), [
    ['e8', '2027-03-16', '2027-03-19', 'en_curso'], ['e1', '2027-03-20', '2027-03-22', 'aceptada'],
    ['e7', '2027-04-01', '2027-04-03', 'confirmada'], ['e3', '2027-05-01', '2027-05-04', 'aceptada'],
  ]);

  const c = { hoy, bloqueos, estancias, noDisponibles: new Set(['2027-03-11', '2027-03-20', '2027-06-01']) };
  assert.equal(estadoDiaAnfitrion('2027-03-09', c), 'pasado');
  assert.equal(estadoDiaAnfitrion('2027-03-11', c), 'bloqueado');
  assert.equal(estadoDiaAnfitrion('2027-03-12', c), 'libre');
  assert.equal(estadoDiaAnfitrion('2027-03-20', c), 'estancia');
  assert.equal(estadoDiaAnfitrion('2027-03-22', c), 'libre');
  assert.equal(estadoDiaAnfitrion('2027-06-01', c), 'no_disponible');
  assert.equal(estadoDiaAnfitrion('2027-06-02', { hoy }), 'libre');
});

test('textos de días del calendario del anfitrión', () => {
  assert.equal(textoDias('2027-03-15', '2027-03-20'), 'del 15 mar 2027 al 20 mar 2027');
  assert.equal(textoDias('2027-03-15', '2027-03-15'), 'el 15 mar 2027');
  assert.equal(textoDias('', '2027-03-15'), '');
  assert.equal(textoNumeroDias('2027-03-15', '2027-03-15'), '1 día');
  assert.equal(textoNumeroDias('2027-02-27', '2027-03-02'), '4 días');
});

test('en inglés: pasos, días, plurales y validación (F9.11)', (t) => {
  fijarIdioma('en');
  t.after(() => fijarIdioma('es'));
  assert.equal(PASOS[0].titulo, 'The basics');
  assert.equal(textoDias('2027-03-15', '2027-03-20'), 'from 15 Mar 2027 to 20 Mar 2027');
  assert.equal(textoNumeroDias('2027-02-27', '2027-03-02'), '4 days');
  assert.equal(textoNumeroDias('2027-03-15', '2027-03-15'), '1 day');
  assert.equal(mensajeFotosLlenas(), 'The place to stay already has 10 photos: delete some to add others.');
  assert.equal(validarBloqueo({ desde: '2027-03-01', hasta: '' }, '2027-03-05'), 'Past days cannot be blocked.');
});
