// Pruebas de la galería «Mis fotos» (F1.16, `npm test`): mismos criterios que la web (F1.11).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  GALERIA_LLENA, MAX_GALERIA, MENSAJE_GALERIA_LLENA, avisoLote, avisoSobran, esGaleriaLlena, fotosGaleria, huecosGaleria,
  mensajeErrorGaleria, miniatura, repartirSubida, textoLote,
} from '../src/utils/galeria.ts';

const url = (n) => `https://res.cloudinary.com/demo/image/upload/v1/dl/${n}.jpg`;

test('máximo de 10, como la API', () => {
  assert.equal(MAX_GALERIA, 10);
});

test('fotosGaleria y huecosGaleria solo cuentan URLs', () => {
  assert.deepEqual(fotosGaleria(null), []);
  assert.deepEqual(fotosGaleria({ gallery: 'x' }), []);
  assert.deepEqual(fotosGaleria({ gallery: [url(1), '', 'Sin imagen', null, url(2)] }), [url(1), url(2)]);
  assert.equal(huecosGaleria({ gallery: [url(1), url(2)] }), 8);
  assert.equal(huecosGaleria({ gallery: Array.from({ length: 12 }, (_, i) => url(i)) }), 0);
  assert.equal(huecosGaleria(undefined), 10);
});

test('repartirSubida sube las que caben y cuenta las que sobran', () => {
  assert.deepEqual(repartirSubida(['a', 'b', 'c'], 2), { aSubir: ['a', 'b'], sobran: 1 });
  assert.deepEqual(repartirSubida(['a'], 5), { aSubir: ['a'], sobran: 0 });
  assert.deepEqual(repartirSubida(['a', 'b'], 0), { aSubir: [], sobran: 2 });
  assert.deepEqual(repartirSubida(null, 3), { aSubir: [], sobran: 0 });
});

test('avisos del lote', () => {
  assert.equal(avisoSobran(0), '');
  assert.match(avisoSobran(1), /^Una foto no se ha añadido/);
  assert.match(avisoSobran(3), /^3 fotos no se han añadido/);
  assert.equal(avisoLote(3, 3, 0), '');
  assert.equal(avisoLote(0, 1, 0), '');
  assert.equal(avisoLote(1, 3, 0), 'Se han añadido 1 de 3 fotos.');
  assert.equal(avisoLote(2, 2, 1), avisoSobran(1));
  assert.equal(avisoLote(1, 2, 2), `Se han añadido 1 de 2 fotos. ${avisoSobran(2)}`);
  assert.equal(textoLote(1, 1), 'foto');
  assert.equal(textoLote(2, 3), 'foto 2 de 3');
});

test('galería llena: por el code GALERIA_LLENA (409), con respaldo para la API antigua', () => {
  assert.equal(esGaleriaLlena({ status: 409, code: GALERIA_LLENA }), true);
  assert.equal(esGaleriaLlena({ status: 409, code: 'OTRO' }), false);
  assert.equal(esGaleriaLlena({ status: 409 }), true);
  assert.equal(esGaleriaLlena({ status: 400, message: 'Máximo 10 imágenes en galería' }), true);
  assert.equal(esGaleriaLlena({ status: 400, message: 'Formato' }), false);
  assert.equal(esGaleriaLlena(null), false);
  assert.equal(mensajeErrorGaleria({ status: 409, code: GALERIA_LLENA }, 'x'), MENSAJE_GALERIA_LLENA);
  assert.equal(mensajeErrorGaleria({ status: 413 }, 'Muy grande'), 'Muy grande');
});

test('miniatura: solo transforma URLs de Cloudinary (como la web)', () => {
  assert.equal(miniatura(url(1), 300, 300), 'https://res.cloudinary.com/demo/image/upload/c_fill,g_auto,w_300,h_300,f_auto,q_auto/v1/dl/1.jpg');
  assert.equal(miniatura(url(1), 800), 'https://res.cloudinary.com/demo/image/upload/c_limit,w_800,f_auto,q_auto/v1/dl/1.jpg');
  assert.equal(miniatura('http://127.0.0.1:3005/nube/a.jpg', 300, 300), 'http://127.0.0.1:3005/nube/a.jpg');
  assert.equal(miniatura(url(1), 0), url(1));
});
