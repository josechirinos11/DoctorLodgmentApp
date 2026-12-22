// Pruebas de las valoraciones (F3.10, `npm test`): mismos criterios y textos que la web (F3.07,
// src/logica/valoraciones.js).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  alojamientoValorado, conRespuesta, datosValoracion, debeRecargarValoracion, estadoValoracion, estrellasLlenas,
  formatoMedia, mediasAlojamiento, mensajeErrorValoracion, publicada, puedeResponder, resumenPerfil, subpuntuacionesDe,
  textoDobleCiego, textoEstrellas, textoMinimo, textoNumValoraciones, textoValoracionMedia, ultimoDiaValoracion,
  validarRespuesta, validarValoracion,
} from '../src/utils/valoraciones.ts';

const AHORA = new Date('2026-12-11T10:00:00Z');
const PLAZO = '2026-12-20T00:00:00.000Z'; // último día: 19 dic
const VENCIDO = '2026-12-01T00:00:00.000Z';

test('medias y textos con coma', () => {
  assert.equal(formatoMedia(4.5), '4,5');
  assert.equal(formatoMedia(4), '4,0');
  assert.equal(formatoMedia(null), '');
  assert.equal(textoNumValoraciones(1), '1 valoración');
  assert.equal(textoNumValoraciones(0), '0 valoraciones');
  assert.equal(textoValoracionMedia(4.25, 3), '4,3 · 3 valoraciones');
  assert.equal(textoValoracionMedia(null, 3), '');
  assert.equal(textoValoracionMedia(4, 0), '');
  assert.equal(textoEstrellas(4), '4 de 5 estrellas');
  assert.equal(textoEstrellas(4.5), '4,5 de 5 estrellas');
  assert.equal(estrellasLlenas(4.4), 4);
  assert.equal(estrellasLlenas(4.5), 5);
  assert.equal(estrellasLlenas(undefined), 0);
  assert.equal(textoMinimo(4), '4 estrellas o más');
  assert.equal(textoMinimo(5), '5 estrellas');
});

test('último día del plazo = deadline − 1 día (UTC)', () => {
  assert.equal(ultimoDiaValoracion(PLAZO), '19 dic 2026');
  assert.equal(ultimoDiaValoracion('2027-01-01T00:00:00.000Z'), '31 dic 2026');
  assert.equal(ultimoDiaValoracion(''), '');
  assert.equal(ultimoDiaValoracion('no'), '');
});

test('publicada: con publishedAt, sin deadline (antigua) o con el plazo vencido', () => {
  assert.equal(publicada(null), false);
  assert.equal(publicada({ publishedAt: '2026-12-10T00:00:00Z', deadline: PLAZO }, AHORA), true);
  assert.equal(publicada({}, AHORA), true);
  assert.equal(publicada({ deadline: PLAZO }, AHORA), false);
  assert.equal(publicada({ deadline: VENCIDO }, AHORA), true);
});

test('estadoValoracion: puede valorar, el otro ya valoró y doble ciego', () => {
  assert.equal(estadoValoracion(null), null);
  const e = estadoValoracion({ deadline: PLAZO, canReview: true, mine: null, otherSubmitted: true, other: null }, AHORA);
  assert.equal(e.puedeValorar, true);
  assert.equal(e.otroHaValorado, true);
  assert.equal(e.plazoAbierto, true);
  assert.match(textoDobleCiego(e, 'Lucía'), /^Tienes hasta el 19 dic 2026 para valorar\. .*Lucía no verá la tuya/);

  const mia = { _id: 'r1', deadline: PLAZO, rating: 5, text: 'Muy bien todo' };
  const e2 = estadoValoracion({ deadline: PLAZO, canReview: false, mine: mia, otherSubmitted: false, other: null }, AHORA);
  assert.equal(e2.puedeValorar, false);
  assert.equal(e2.miaPublicada, false);
  assert.match(textoDobleCiego(e2, 'Lucía'), /se publicará cuando Lucía también valore .*\(el 19 dic 2026\)/);

  const e3 = estadoValoracion(
    { deadline: PLAZO, canReview: false, mine: { ...mia, publishedAt: AHORA.toISOString() }, otherSubmitted: true, other: { _id: 'r2' } },
    AHORA,
  );
  assert.equal(e3.miaPublicada, true);
  assert.equal(e3.otroHaValorado, false);
  assert.equal(textoDobleCiego(e3), '');

  const e4 = estadoValoracion({ deadline: VENCIDO, canReview: false, mine: null, otherSubmitted: false, other: null }, AHORA);
  assert.equal(e4.plazoAbierto, false);
  assert.equal(e4.otroSinValorar, true);
  assert.equal(textoDobleCiego(e4), 'El plazo para valorar esta estancia terminó el 30 nov 2026.');
});

test('validarValoracion y datosValoracion (subpuntuaciones solo del huésped y solo las puestas)', () => {
  assert.match(validarValoracion({ rating: 0, text: 'x'.repeat(20) }), /puntuación/);
  assert.match(validarValoracion({ rating: 6, text: 'x'.repeat(20) }), /puntuación/);
  assert.match(validarValoracion({ rating: 4, text: ' corto ' }), /al menos 10/);
  assert.match(validarValoracion({ rating: 4, text: 'x'.repeat(1001) }), /1000/);
  assert.match(validarValoracion({ rating: 4, subratings: { cleanliness: 7 }, text: 'x'.repeat(20) }), /alojamiento/);
  assert.equal(validarValoracion({ rating: 4, subratings: { cleanliness: 0, accuracy: 5 }, text: 'Todo muy bien, gracias' }), null);

  const form = { rating: 4, subratings: { cleanliness: 5, communication: 0, accuracy: 3 }, text: '  Todo muy bien  ' };
  assert.deepEqual(datosValoracion('s1', form, true), { stay: 's1', rating: 4, text: 'Todo muy bien', subratings: { cleanliness: 5, accuracy: 3 } });
  assert.deepEqual(datosValoracion('s1', form, false), { stay: 's1', rating: 4, text: 'Todo muy bien' });
  assert.deepEqual(datosValoracion('s1', { ...form, subratings: {} }, true), { stay: 's1', rating: 4, text: 'Todo muy bien' });
});

test('respuesta: validar y quién puede responder', () => {
  assert.equal(validarRespuesta(' '), 'Escribe tu respuesta.');
  assert.match(validarRespuesta('x'.repeat(1001)), /1000/);
  assert.equal(validarRespuesta('Gracias'), null);
  const ref = { publishedAt: '2026-12-10T00:00:00Z', deadline: PLAZO };
  assert.equal(puedeResponder(ref, true, AHORA), true);
  assert.equal(puedeResponder(ref, false, AHORA), false);
  assert.equal(puedeResponder({ ...ref, reply: { text: 'Ya' } }, true, AHORA), false);
  assert.equal(puedeResponder({ deadline: PLAZO }, true, AHORA), false);
  const lista = [{ _id: 'a' }, { _id: 'b' }];
  assert.deepEqual(conRespuesta(lista, { _id: 'b', reply: { text: 'Hola' } }), [{ _id: 'a' }, { _id: 'b', reply: { text: 'Hola' } }]);
  assert.equal(conRespuesta(lista, null), lista);
});

test('errores por code', () => {
  assert.match(mensajeErrorValoracion({ code: 'PLAZO_VALORACION_VENCIDO', message: 'x' }), /plazo/);
  assert.match(mensajeErrorValoracion({ code: 'RESPUESTA_REPETIDA' }), /respondido/);
  assert.equal(mensajeErrorValoracion({ message: 'Otra cosa' }), 'Otra cosa');
  assert.equal(mensajeErrorValoracion(null), 'No se pudo guardar.');
  assert.equal(debeRecargarValoracion({ status: 409 }), true);
  assert.equal(debeRecargarValoracion({ status: 400 }), false);
});

test('resumenPerfil y mediasAlojamiento', () => {
  const r = resumenPerfil({
    total: 3, positiva: 2, media: 4.3, puntuadas: 3, comoAnfitrion: { media: 4.5, puntuadas: 2 }, comoHuesped: { media: null, puntuadas: 0 },
  });
  assert.equal(r.media, 4.3);
  assert.equal(r.texto, '4,3 · 3 valoraciones');
  assert.deepEqual(r.papeles, [{ papel: 'Como anfitrión', media: 4.5, puntuadas: 2, texto: '4,5 · 2 valoraciones' }]);
  // Respuesta anterior a F3.04 (sin medias).
  assert.deepEqual(resumenPerfil({ total: 1, positiva: 1 }), { media: null, puntuadas: 0, texto: '', papeles: [] });

  assert.equal(mediasAlojamiento(null), null);
  assert.equal(mediasAlojamiento({ average: null, count: 0 }), null);
  const m = mediasAlojamiento({ average: 4.7, count: 3, cleanliness: 5, communication: null, accuracy: 4.5 });
  assert.equal(m.texto, '4,7 · 3 valoraciones');
  assert.deepEqual(m.subpuntuaciones.map((s) => [s.clave, s.texto, s.media]), [['cleanliness', 'Limpieza', 5], ['accuracy', 'Exactitud del anuncio', 4.5]]);
});

test('subpuntuaciones de una valoración y alojamiento valorado', () => {
  assert.deepEqual(subpuntuacionesDe({ subratings: { communication: 4, accuracy: 9 } }), [{ clave: 'communication', texto: 'Comunicación', valor: 4 }]);
  assert.deepEqual(subpuntuacionesDe({}), []);
  assert.deepEqual(
    alojamientoValorado({ authorRole: 'huesped', listing: { _id: 'l1', title: 'Piso', city: 'Madrid', country: 'España' } }),
    { _id: 'l1', title: 'Piso', lugar: 'Madrid, España' },
  );
  assert.equal(alojamientoValorado({ authorRole: 'anfitrion', listing: { _id: 'l1', title: 'Piso' } }), null);
  assert.equal(alojamientoValorado({ authorRole: 'huesped', listing: 'l1' }), null);
  assert.equal(alojamientoValorado({ authorRole: 'huesped' }), null);
});

test('en inglés (F9.11): media con punto, plurales y estrellas', async (t) => {
  const { fijarIdioma } = await import('../src/i18n/index.ts');
  fijarIdioma('en');
  t.after(() => fijarIdioma('es'));
  assert.equal(formatoMedia(4.5), '4.5');
  assert.equal(textoNumValoraciones(1), '1 review');
  assert.equal(textoValoracionMedia(4.5, 3), '4.5 · 3 reviews');
  assert.equal(textoEstrellas(4.5), '4.5 out of 5 stars');
  assert.equal(textoMinimo(4), '4 stars or more');
  assert.equal(ultimoDiaValoracion('2026-12-06T00:00:00.000Z'), '5 Dec 2026');
});
