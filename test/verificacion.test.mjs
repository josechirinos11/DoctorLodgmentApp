// Pruebas de la verificación de la colegiación (F1.14, `npm test`): mismos criterios que la web
// (F1.09, src/logica/verificacion.js) y la API (F1.03).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ErrorApi } from '../src/services/errores.ts';
import {
  DOCUMENTOS, DOCUMENTOS_OBLIGATORIOS, MAX_BYTES_DOCUMENTO, MENSAJE_FORMATO_DOCUMENTO, MENSAJE_SOLO_PDF,
  MENSAJE_SUBIDA_DOCUMENTO, MENSAJE_TAMANO_DOCUMENTO, colegiacion, describirDocumento, documentoDe, documentosVigentes,
  faltaParaEnviar, fechaHora, mensajeEnlace, mensajeSubidaDocumento, nombreDocumento, nombrePdf, puedeEditarSolicitud,
  tamano, textoNoVerificado, validarPdf,
} from '../src/utils/verificacion.ts';

const doc = (kind, extra = {}) => ({ _id: `id-${kind}`, kind, format: 'imagen', bytes: 1000, deleted: false, publico: false, ...extra });

test('mismos tipos de documento que la API', () => {
  assert.deepEqual(DOCUMENTOS.map((d) => d.kind), ['degree', 'license_certificate', 'id_document']);
  assert.deepEqual(DOCUMENTOS_OBLIGATORIOS, ['degree', 'license_certificate']);
  assert.equal(nombreDocumento('license_certificate'), 'Certificado de colegiación');
  assert.equal(nombreDocumento('otro'), 'Documento');
  assert.equal(MAX_BYTES_DOCUMENTO, 10 * 1024 * 1024);
});

test('faltaParaEnviar: título o certificado, más número y organismo', () => {
  const datos = { licenseNumber: '123', licenseBody: 'Colegio' };
  assert.match(faltaParaEnviar(null, datos), /título de Medicina o tu certificado/);
  assert.match(faltaParaEnviar({ documents: [doc('id_document')] }, datos), /título de Medicina/);
  // Un documento borrado no cuenta.
  assert.match(faltaParaEnviar({ documents: [doc('degree', { deleted: true })] }, datos), /título de Medicina/);
  assert.match(faltaParaEnviar({ documents: [doc('degree')] }, { licenseNumber: ' ', licenseBody: 'C' }), /número de colegiado/);
  assert.match(faltaParaEnviar({ documents: [doc('degree')] }, { licenseNumber: '1' }), /colegio u organismo/);
  assert.equal(faltaParaEnviar({ documents: [doc('degree')] }, datos), null);
  assert.equal(faltaParaEnviar({ documents: [doc('license_certificate')] }, datos), null);
});

test('documentos vigentes y por tipo', () => {
  const s = { documents: [doc('degree', { deleted: true }), doc('license_certificate')] };
  assert.deepEqual(documentosVigentes(s).map((d) => d.kind), ['license_certificate']);
  assert.equal(documentoDe(s, 'degree'), null);
  assert.equal(documentoDe(s, 'license_certificate')?._id, 'id-license_certificate');
  assert.deepEqual(documentosVigentes(undefined), []);
});

test('colegiación recortada y sin nulos', () => {
  assert.deepEqual(colegiacion({ licenseNumber: ' 28/1234 ', licenseBody: ' Colegio ', licenseCountry: null }), {
    licenseCountry: '', licenseBody: 'Colegio', licenseNumber: '28/1234',
  });
  assert.deepEqual(colegiacion(null), { licenseCountry: '', licenseBody: '', licenseNumber: '' });
});

test('solo se edita sin verificar y sin solicitud en revisión', () => {
  assert.equal(puedeEditarSolicitud(null), false);
  assert.equal(puedeEditarSolicitud({ isActive: true, actual: null }), false);
  assert.equal(puedeEditarSolicitud({ isActive: false, actual: { status: 'pendiente' } }), false);
  assert.equal(puedeEditarSolicitud({ isActive: false, actual: { status: 'borrador' } }), true);
  assert.equal(puedeEditarSolicitud({ isActive: false, actual: null }), true);
});

test('validarPdf: solo PDF de hasta 10 MB', () => {
  assert.equal(validarPdf({ mimeType: 'application/pdf', name: 'titulo.pdf', size: 2000 }), null);
  // Sin tipo o genérico: vale la extensión.
  assert.equal(validarPdf({ mimeType: null, name: 'TITULO.PDF' }), null);
  assert.equal(validarPdf({ mimeType: 'application/octet-stream', name: 'a.pdf' }), null);
  assert.equal(validarPdf({ mimeType: 'image/jpeg', name: 'foto.jpg' }), MENSAJE_SOLO_PDF);
  assert.equal(validarPdf({ mimeType: 'application/msword', name: 'a.pdf' }), MENSAJE_SOLO_PDF);
  assert.equal(validarPdf({ mimeType: 'application/pdf', name: 'a.pdf', size: MAX_BYTES_DOCUMENTO + 1 }), MENSAJE_TAMANO_DOCUMENTO);
  assert.equal(validarPdf(null), 'Elige un documento.');
});

test('nombre del PDF', () => {
  assert.equal(nombrePdf('Título colegio.PDF'), 'Título colegio.pdf');
  assert.equal(nombrePdf('/ruta/a/doc'), 'doc.pdf');
  assert.equal(nombrePdf(''), 'documento.pdf');
});

test('tamaño y descripción', () => {
  assert.equal(tamano(0), '');
  assert.equal(tamano(undefined), '');
  assert.equal(tamano(300), '1 KB');
  assert.equal(tamano(512 * 1024), '512 KB');
  assert.equal(tamano(1.45 * 1024 * 1024), '1,4 MB');
  assert.equal(describirDocumento({ format: 'pdf', bytes: 2 * 1024 * 1024 }), 'PDF · 2,0 MB');
  assert.equal(describirDocumento({ format: 'imagen' }), 'Imagen');
});

test('fecha y hora en español', () => {
  const iso = new Date(2026, 11, 3, 9, 5).toISOString();
  assert.equal(fechaHora(iso), '3 dic 2026, 09:05');
  assert.equal(fechaHora(''), '');
  assert.equal(fechaHora('no es fecha'), '');
});

test('mensajes de error de subida y de enlace', () => {
  assert.equal(mensajeSubidaDocumento(new ErrorApi('x', { status: 413 })), MENSAJE_TAMANO_DOCUMENTO);
  assert.equal(mensajeSubidaDocumento(new ErrorApi('No se pudo completar la acción.', { status: 400 })), MENSAJE_FORMATO_DOCUMENTO);
  assert.equal(mensajeSubidaDocumento(new ErrorApi('Formato no admitido: usa PDF', { status: 400 })), 'Formato no admitido: usa PDF');
  assert.equal(mensajeSubidaDocumento(new ErrorApi('Ya está en revisión', { status: 409 })), 'Ya está en revisión');
  assert.equal(mensajeSubidaDocumento(new Error('interno')), MENSAJE_SUBIDA_DOCUMENTO);
  assert.match(mensajeEnlace(new ErrorApi('Gone', { status: 410 })), /ya se borró/);
  assert.equal(mensajeEnlace(new ErrorApi('No encontrado', { status: 404 })), 'No encontrado');
  assert.match(mensajeEnlace(new Error('x')), /No se pudo abrir/);
});

test('las acciones restringidas explican por qué', () => {
  assert.equal(textoNoVerificado('verificado'), null);
  assert.match(textoNoVerificado('sin_titulo', 'publicar un alojamiento'), /^Para publicar un alojamiento necesitas.*Envía tu título/);
  assert.match(textoNoVerificado('pendiente'), /en revisión/);
  assert.match(textoNoVerificado('rechazado'), /rechazada/);
});

test('en inglés (F9.11): tamaños con punto, fecha y avisos traducidos', async (t) => {
  const { fijarIdioma } = await import('../src/i18n/index.ts');
  fijarIdioma('en');
  t.after(() => fijarIdioma('es'));
  assert.equal(tamano(1.45 * 1024 * 1024), '1.4 MB');
  assert.equal(describirDocumento({ format: 'imagen' }), 'Image');
  assert.equal(nombreDocumento('degree'), DOCUMENTOS[0].nombre);
  assert.notEqual(DOCUMENTOS[0].nombre, 'Título de Medicina');
  assert.match(textoNoVerificado('pendiente', 'publish a place to stay'), /^To publish a place to stay you need a verified medical licence\. Your request is under review/);
  // El genérico de ErrorApi en inglés tampoco cuenta como mensaje propio de la API.
  const { aErrorApi } = await import('../src/services/errores.ts');
  const generico = aErrorApi({ response: { status: 400, data: {} } });
  assert.equal(mensajeSubidaDocumento(generico), 'Format not supported: use PDF, JPEG, PNG, WebP or HEIC.');
});
