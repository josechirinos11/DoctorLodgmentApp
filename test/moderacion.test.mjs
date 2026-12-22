// Pruebas de bloquear y denunciar (F7.09), `npm test`: mismos textos y criterios que la web
// (src/logica/moderacion.js, F7.06) sobre /blocks (F7.01) y /reports (F7.02).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  confirmacionDenuncia, datosDenuncia, EFECTOS_BLOQUEO, hayMasBloqueados, mensajeErrorBloqueo, mensajeErrorDenuncia,
  MOTIVOS_DENUNCIA, opcionesDenuncia, puedeBloquear, puedeDenunciar, queSeDenuncia, sinAutor, sinUsuario, textoBloqueado,
  textoBloqueados, unirBloqueados, validarDenuncia,
} from '../src/utils/moderacion.ts';

const yo = { _id: 'a1', role: 'user' };
const admin = { _id: 'ad', role: 'admin' };

test('opcionesDenuncia: sin respuesta, los motivos y límites por defecto', () => {
  const o = opcionesDenuncia(null);
  assert.deepEqual(o.motivos.map((m) => m.code), MOTIVOS_DENUNCIA.map((m) => m.code));
  assert.equal(o.maxComentario, 1000);
  assert.equal(o.minComentarioOtro, 10);
});

test('opcionesDenuncia: manda la API (motivo nuevo legible, límites válidos)', () => {
  const o = opcionesDenuncia({ motivos: ['spam', 'datos_falsos'], maxComentario: 500, minComentarioOtro: 0 });
  assert.deepEqual(o.motivos.map((m) => m.texto), ['Spam o publicidad', 'Datos falsos']);
  assert.equal(o.maxComentario, 500);
  assert.equal(o.minComentarioOtro, 10);
});

test('validarDenuncia: motivo obligatorio, «otro» con comentario y máximo', () => {
  assert.match(validarDenuncia({}), /Elige un motivo/);
  assert.match(validarDenuncia({ reason: 'nada' }), /de la lista/);
  assert.match(validarDenuncia({ reason: 'otro', comment: ' corto ' }), /al menos 10/);
  assert.equal(validarDenuncia({ reason: 'otro', comment: 'Me pide dinero por fuera' }), null);
  assert.match(validarDenuncia({ reason: 'spam', comment: 'x'.repeat(1001) }), /como mucho 1000/);
  assert.equal(validarDenuncia({ reason: 'spam' }), null);
});

test('datosDenuncia: sin comentario vacío y block solo si se marca', () => {
  assert.deepEqual(datosDenuncia('post', { _id: 'p1' }, { reason: 'spam', comment: '   ' }), { targetKind: 'post', targetId: 'p1', reason: 'spam' });
  assert.deepEqual(
    datosDenuncia('message', 'm1', { reason: 'acoso', comment: ' insultos ', block: true }),
    { targetKind: 'message', targetId: 'm1', reason: 'acoso', comment: 'insultos', block: true },
  );
});

test('puedeDenunciar: nunca lo propio ni siendo administrador; eventos sin autor sí', () => {
  assert.equal(puedeDenunciar(yo, { _id: 'b2' }), true);
  assert.equal(puedeDenunciar(yo, 'a1'), false);
  assert.equal(puedeDenunciar(yo, null), true);
  assert.equal(puedeDenunciar(admin, 'b2'), false);
  assert.equal(puedeDenunciar(null, 'b2'), false);
});

test('puedeBloquear: a otro usuario que no sea administrador', () => {
  assert.equal(puedeBloquear(yo, { _id: 'b2' }), true);
  assert.equal(puedeBloquear(yo, 'b2'), true);
  assert.equal(puedeBloquear(yo, { _id: 'a1' }), false);
  assert.equal(puedeBloquear(yo, null), false);
  assert.equal(puedeBloquear(yo, { _id: 'ad', role: 'admin' }), false);
  assert.equal(puedeBloquear(admin, 'b2'), false);
});

test('textos: qué se denuncia, efectos, confirmación neutra y dónde desbloquear', () => {
  assert.equal(queSeDenuncia('reference'), 'esta valoración');
  assert.equal(queSeDenuncia('raro'), 'este contenido');
  assert.equal(EFECTOS_BLOQUEO.length, 5);
  assert.match(EFECTOS_BLOQUEO.at(-1), /Ajustes › Usuarios bloqueados/);
  assert.doesNotMatch(confirmacionDenuncia({ blocked: false }, 'Ana'), /bloqueado/);
  assert.match(confirmacionDenuncia({ blocked: true }, 'Ana López'), /has bloqueado a Ana López/);
  assert.match(textoBloqueado(''), /Has bloqueado a esta persona\. Puedes desbloquearlo/);
});

test('mensajes de error por código', () => {
  assert.match(mensajeErrorDenuncia({ code: 'DENUNCIA_DUPLICADA' }), /Ya lo denunciaste/);
  assert.match(mensajeErrorDenuncia({ code: 'DEMASIADAS_DENUNCIAS', status: 429 }), /24 horas/);
  assert.match(mensajeErrorDenuncia({ status: 429 }), /seguidas/);
  assert.equal(mensajeErrorDenuncia({ status: 500, message: 'Error en el servidor.' }), 'Error en el servidor.');
  assert.match(mensajeErrorBloqueo({ code: 'USUARIO_NO_BLOQUEABLE' }), /administración/);
  assert.match(mensajeErrorBloqueo({ status: 404 }), /ya no existe/);
  assert.equal(mensajeErrorBloqueo(null), 'No se pudo completar la acción.');
});

test('bloqueados: unir páginas sin repetir, hay más y total', () => {
  assert.deepEqual(unirBloqueados([{ _id: '1' }], [{ _id: '1' }, { _id: '2' }]).map((u) => u._id), ['1', '2']);
  assert.equal(hayMasBloqueados({ pagina: 1, paginas: 2 }), true);
  assert.equal(hayMasBloqueados({ pagina: 2, paginas: 2 }), false);
  assert.equal(hayMasBloqueados(null), false);
  assert.equal(textoBloqueados(1), '1 usuario bloqueado');
  assert.equal(textoBloqueados(3), '3 usuarios bloqueados');
});

test('sinAutor / sinUsuario: quitan lo del bloqueado y conservan la lista si no hay nada', () => {
  const posts = [{ _id: 'p1', author: { _id: 'b2' } }, { _id: 'p2', author: 'c3' }];
  assert.deepEqual(sinAutor(posts, 'b2').map((p) => p._id), ['p2']);
  assert.equal(sinAutor(posts, 'zz'), posts);
  const conversaciones = [{ usuario: { _id: 'b2' } }, { usuario: { _id: 'c3' } }];
  assert.deepEqual(sinUsuario(conversaciones, 'c3'), [{ usuario: { _id: 'b2' } }]);
  assert.equal(sinUsuario(conversaciones, 'zz'), conversaciones);
});

test('en inglés (F9.11): motivos y textos de bloqueo', async (t) => {
  const { fijarIdioma } = await import('../src/i18n/index.ts');
  fijarIdioma('en');
  t.after(() => fijarIdioma('es'));
  assert.equal(MOTIVOS_DENUNCIA.find((m) => m.code === 'spam').texto, 'Spam or advertising');
  assert.equal(queSeDenuncia('post'), 'this post');
  assert.match(textoBloqueado('Ana'), /^You have blocked Ana\./);
  assert.equal(textoBloqueados(2), '2 blocked users');
  assert.equal(EFECTOS_BLOQUEO.length, 5);
});
