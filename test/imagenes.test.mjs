// Pruebas del criterio de reducción de imágenes y de los mensajes de subida (`npm test`).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ERROR_GENERICO, ErrorApi, aErrorApi } from '../src/services/errores.ts';
import {
  LADOS, MENSAJE_FORMATO, MENSAJE_SUBIDA, MENSAJE_TAMANO, SIN_MENSAJE_API, medidasReducidas, mensajeSubida, nombreJpg,
  redimensionado, tipoDeFoto,
} from '../src/utils/imagenes.ts';

test('mismos lados que la web (DoctorLodgmentFrontend, src/logica/imagenes.js)', () => {
  assert.deepEqual({ ...LADOS }, { avatar: 1024, documento: 2600, alojamiento: 1920, galeria: 1600, chat: 1280, evento: 1600, publicacion: 1600 });
});

test('reduce solo el lado mayor y nunca amplía', () => {
  assert.deepEqual(redimensionado(4032, 3024, 'galeria'), { width: 1600 });
  assert.deepEqual(redimensionado(3024, 4032, 'galeria'), { height: 1600 });
  assert.deepEqual(redimensionado(3000, 3000, 'avatar'), { width: 1024 });
  assert.equal(redimensionado(1600, 900, 'galeria'), null);
  assert.equal(redimensionado(2600, 1950, 'documento'), null);
  assert.deepEqual(redimensionado(4032, 3024, 'documento'), { width: 2600 });
  // Uso desconocido: como la galería.
  assert.deepEqual(redimensionado(4000, 1000, 'otro'), { width: 1600 });
});

test('medidas reducidas mantienen la proporción', () => {
  assert.deepEqual(medidasReducidas(4032, 3024, 1600), { ancho: 1600, alto: 1200 });
  assert.deepEqual(medidasReducidas(500, 400, 1600), { ancho: 500, alto: 400 });
  assert.deepEqual(medidasReducidas(10000, 1, 1280), { ancho: 1280, alto: 1 });
});

test('tipo de la foto: el del sistema o el de la extensión', () => {
  assert.equal(tipoDeFoto({ uri: 'file:///a/b.jpg', mimeType: 'image/PNG' }), 'image/png');
  assert.equal(tipoDeFoto({ uri: 'file:///a/IMG_1.HEIC' }), 'image/heic');
  assert.equal(tipoDeFoto({ uri: 'content://media/123', fileName: 'foto.webp' }), 'image/webp');
  assert.equal(tipoDeFoto({ uri: 'content://media/123' }), '');
});

test('nombre JPEG sin ruta ni extensión original', () => {
  assert.equal(nombreJpg('IMG_0001.HEIC'), 'IMG_0001.jpg');
  assert.equal(nombreJpg('/carpeta/foto.png'), 'foto.jpg');
  assert.equal(nombreJpg(null), 'imagen.jpg');
});

test('SIN_MENSAJE_API coincide con ERROR_GENERICO de services/errores.ts', () => {
  assert.equal(SIN_MENSAJE_API, ERROR_GENERICO);
});

test('mensajes de subida: 413, 400 y otros', () => {
  const error = (status, data) => aErrorApi({ response: { status, data } });
  // 413 del proxy sin mensaje o de la API.
  assert.equal(mensajeSubida(error(413, '<html>413</html>')), MENSAJE_TAMANO);
  assert.equal(mensajeSubida(error(413, { message: 'La imagen supera 10 MB' })), MENSAJE_TAMANO);
  // 400 con mensaje de la API (formato o galería llena) o sin él.
  assert.equal(mensajeSubida(error(400, { message: 'Formato de imagen no admitido: usa JPEG, PNG, WebP o HEIC' })),
    'Formato de imagen no admitido: usa JPEG, PNG, WebP o HEIC');
  assert.equal(mensajeSubida(error(400, { message: 'Máximo 10 imágenes en la galería' })), 'Máximo 10 imágenes en la galería');
  assert.equal(mensajeSubida(error(400, {})), MENSAJE_FORMATO);
  // Otros errores de la API: su mensaje; sin conexión: el de ErrorApi.
  assert.equal(mensajeSubida(error(403, { message: 'No autorizado' })), 'No autorizado');
  assert.equal(mensajeSubida(aErrorApi({ code: 'ECONNABORTED' })), aErrorApi({}).message);
  // Errores que no son de la API (p. ej. del manipulador): genérico.
  assert.equal(mensajeSubida(new Error('native crash')), MENSAJE_SUBIDA);
  assert.equal(mensajeSubida(undefined), MENSAJE_SUBIDA);
  assert.ok(new ErrorApi('x', { status: 413 }).name === 'ErrorApi');
});
