// Pruebas del chat (F6.09), `npm test`: mismos criterios que la web (src/logica/chat.js y
// src/api/tiempoReal.js, F6.07) sobre /chat (F6.01) y Socket.IO (F6.02).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  AVISO_LONGITUD, conLeido, conLeidoEnConversaciones, conMensajeEnConversaciones, esDelHilo, esIdUsuario, etiquetaNoLeidos, globoPestana,
  hayMasAnteriores, horaConversacion, horaMensaje, idDe, MAX_MENSAJE, mensajeErrorChat, rutaConversacion, rutaPushChat, sinLeerDe,
  textoContador, textoGlobo, textoUltimoMensaje, ultimoDe, unirMensajes, validarMensaje,
} from '../src/utils/chat.ts';
import { crearTiempoReal, EVENTOS_TIEMPO_REAL } from '../src/utils/tiempoReal.ts';

const YO = 'yo';
const OTRO = 'otro';
const msg = (id, sender, receiver, minuto, extra = {}) => ({
  _id: id, sender, receiver, content: `m${id}`, image: '', readAt: null, createdAt: new Date(Date.UTC(2026, 11, 17, 10, minuto)).toISOString(), ...extra,
});

test('idDe: id de un objeto, de un texto o vacío', () => {
  assert.equal(idDe({ _id: 'a' }), 'a');
  assert.equal(idDe('b'), 'b');
  assert.equal(idDe(null), '');
});

test('unirMensajes: sin repetir por _id, en orden cronológico y con la versión nueva', () => {
  const a = msg('1', OTRO, YO, 1);
  const b = msg('2', YO, OTRO, 2);
  const c = msg('3', OTRO, YO, 3);
  const unidos = unirMensajes([b, c], [a, { ...b, readAt: '2026-12-17T10:05:00Z' }, c]);
  assert.deepEqual(unidos.map((m) => m._id), ['1', '2', '3']);
  assert.equal(unidos[1].readAt, '2026-12-17T10:05:00Z', 'gana la versión nueva (p. ej. leída)');
  assert.deepEqual(unirMensajes(null, [a]).map((m) => m._id), ['1']);
  // La respuesta del envío (readAt null) llega después del chat:leido: sigue leído.
  assert.equal(unirMensajes(unidos, [{ ...b, readAt: null }])[1].readAt, '2026-12-17T10:05:00Z');
  // Mismo instante: desempata el _id (orden estable)
  assert.deepEqual(unirMensajes([msg('b', YO, OTRO, 1)], [msg('a', YO, OTRO, 1)]).map((m) => m._id), ['a', 'b']);
});

test('hayMasAnteriores: menos de `limit` = no hay más', () => {
  assert.equal(hayMasAnteriores(new Array(30).fill(0)), true);
  assert.equal(hayMasAnteriores(new Array(29).fill(0)), false);
  assert.equal(hayMasAnteriores([], 30), false);
  assert.equal(hayMasAnteriores(new Array(5).fill(0), 5), true);
});

test('esDelHilo y sinLeerDe', () => {
  assert.equal(esDelHilo(msg('1', OTRO, YO, 1), YO, OTRO), true);
  assert.equal(esDelHilo(msg('1', YO, OTRO, 1), YO, OTRO), true);
  assert.equal(esDelHilo(msg('1', 'tercero', YO, 1), YO, OTRO), false);
  assert.equal(sinLeerDe([msg('1', YO, OTRO, 1)], OTRO), false, 'los míos sin leer no cuentan');
  assert.equal(sinLeerDe([msg('1', OTRO, YO, 1)], OTRO), true);
  assert.equal(sinLeerDe([msg('1', OTRO, YO, 1, { readAt: 'x' })], OTRO), false);
});

test('conLeido: marca lo que `otro` envió a `lector` hasta readAt; lo posterior sigue sin leer', () => {
  const lista = [msg('1', YO, OTRO, 1), msg('2', OTRO, YO, 2), msg('3', YO, OTRO, 3), msg('4', YO, OTRO, 9)];
  const readAt = new Date(Date.UTC(2026, 11, 17, 10, 5)).toISOString();
  const r = conLeido(lista, { lector: OTRO, otro: YO, readAt });
  assert.deepEqual(r.map((m) => Boolean(m.readAt)), [true, false, true, false]);
  assert.equal(r[0].readAt, readAt);
  // Sin cambios → misma lista (no provoca renders)
  assert.equal(conLeido(r, { lector: 'nadie', otro: YO, readAt }), r);
  assert.equal(conLeido(null, { lector: OTRO, otro: YO }), null);
});

const conv = (otro, ultimo, noLeidos = 0) => ({ usuario: { _id: otro, name: otro }, ultimoMensaje: ultimo, noLeidos });

test('conMensajeEnConversaciones: sube la conversación, actualiza el último y suma no leídos', () => {
  const convs = [conv('a', ultimoDe(msg('1', 'a', YO, 1), YO)), conv(OTRO, ultimoDe(msg('2', YO, OTRO, 0), YO))];
  const nuevo = msg('3', OTRO, YO, 5);
  const r = conMensajeEnConversaciones(convs, nuevo, YO);
  assert.deepEqual(r.map((c) => c.usuario._id), [OTRO, 'a']);
  assert.deepEqual(r[0].ultimoMensaje, { _id: '3', content: 'm3', image: false, createdAt: nuevo.createdAt, mio: false, leido: false });
  assert.equal(r[0].noLeidos, 1);
  assert.equal(conMensajeEnConversaciones(r, nuevo, YO), r, 'el mismo mensaje otra vez (socket + REST) no suma');
  assert.equal(conMensajeEnConversaciones(convs, nuevo, YO, { viendo: true })[0].noLeidos, 0, 'viendo la conversación no suma');
  const mio = conMensajeEnConversaciones(convs, msg('4', YO, 'a', 6, { image: 'https://x/y.jpg' }), YO);
  assert.equal(mio[0].noLeidos, 0);
  assert.deepEqual([mio[0].ultimoMensaje.mio, mio[0].ultimoMensaje.image], [true, true]);
  assert.equal(conMensajeEnConversaciones(convs, msg('5', 'nuevo', YO, 7), YO), null, 'conversación desconocida → pedir la lista');
  assert.equal(conMensajeEnConversaciones(convs, msg('0', 'a', YO, 0), YO), convs, 'uno más antiguo que el último no lo sustituye');
  assert.equal(conMensajeEnConversaciones(null, nuevo, YO), null);
});

test('conLeidoEnConversaciones: mis no leídos a 0 o mi último mensaje «leído»', () => {
  const convs = [conv(OTRO, ultimoDe(msg('1', OTRO, YO, 1), YO), 3), conv('a', ultimoDe(msg('2', YO, 'a', 2), YO))];
  const leiYo = conLeidoEnConversaciones(convs, { lector: YO, otro: OTRO }, YO);
  assert.equal(leiYo[0].noLeidos, 0);
  assert.equal(leiYo[1], convs[1]);
  const leyoA = conLeidoEnConversaciones(convs, { lector: 'a', otro: YO }, YO);
  assert.equal(leyoA[1].ultimoMensaje.leido, true);
  assert.equal(leyoA[0], convs[0]);
  assert.equal(conLeidoEnConversaciones(convs, { lector: 'nadie', otro: 'x' }, YO), convs, 'sin cambios, la misma lista');
  assert.equal(conLeidoEnConversaciones(null, { lector: YO, otro: OTRO }, YO), null);
});

test('globo, contador y validación', () => {
  assert.equal(textoGlobo(3), '3');
  assert.equal(textoGlobo(100), '99+');
  assert.equal(globoPestana(0), undefined, 'la pestaña sin globo con 0');
  assert.equal(globoPestana(null), undefined);
  assert.equal(globoPestana(150), '99+');
  assert.equal(etiquetaNoLeidos(1), '1 mensaje sin leer');
  assert.equal(etiquetaNoLeidos(4), '4 mensajes sin leer');
  assert.equal(textoContador('hola'), '', 'el contador solo sale cerca del límite');
  assert.equal(textoContador('a'.repeat(AVISO_LONGITUD)), `${AVISO_LONGITUD} / ${MAX_MENSAJE}`);
  assert.match(validarMensaje('   ', false), /Escribe un mensaje/);
  assert.equal(validarMensaje('', true), null, 'solo imagen vale');
  assert.equal(validarMensaje(`  ${'a'.repeat(MAX_MENSAJE)}  `, false), null, 'se cuenta sin los espacios de los extremos (la API recorta)');
  assert.match(validarMensaje('a'.repeat(MAX_MENSAJE + 1), false), /2000 caracteres/);
});

test('textoUltimoMensaje: «Tú:», una línea y «Foto» si solo hay imagen', () => {
  assert.equal(textoUltimoMensaje({ content: 'Hola\n¿qué tal?', image: false, mio: true, createdAt: '' }), 'Tú: Hola ¿qué tal?');
  assert.equal(textoUltimoMensaje({ content: '', image: true, mio: false, createdAt: '' }), 'Foto');
  assert.equal(textoUltimoMensaje({ content: 'Mira', image: true, mio: false, createdAt: '' }), 'Mira');
  assert.equal(textoUltimoMensaje(null), '');
});

test('horaConversacion y horaMensaje: hora hoy, «ayer», día de la semana y fecha', () => {
  const ahora = new Date(2026, 11, 17, 18, 30); // jueves, hora local
  assert.equal(horaConversacion(new Date(2026, 11, 17, 9, 5).toISOString(), ahora), '09:05');
  assert.equal(horaConversacion(new Date(2026, 11, 16, 23, 0).toISOString(), ahora), 'ayer');
  assert.equal(horaConversacion(new Date(2026, 11, 14, 12, 0).toISOString(), ahora), 'lun');
  assert.equal(horaConversacion(new Date(2026, 10, 3, 12, 0).toISOString(), ahora), '3 nov');
  assert.equal(horaConversacion(new Date(2025, 10, 3, 12, 0).toISOString(), ahora), '3 nov 2025');
  assert.equal(horaConversacion('no es fecha', ahora), '');
  assert.equal(horaMensaje(new Date(2026, 11, 17, 9, 5).toISOString(), ahora), '09:05');
  assert.equal(horaMensaje(new Date(2026, 11, 16, 7, 40).toISOString(), ahora), 'ayer 07:40');
  assert.equal(horaMensaje(new Date(2026, 11, 3, 16, 0).toISOString(), ahora), '3 dic 16:00');
});

test('mensajeErrorChat: por code, 404 y mensaje de la API', () => {
  assert.match(mensajeErrorChat({ status: 400, code: 'MENSAJE_LARGO', message: 'x' }), /2000/);
  assert.match(mensajeErrorChat({ status: 400, code: 'MENSAJE_VACIO' }), /Escribe un mensaje/);
  assert.match(mensajeErrorChat({ status: 400, code: 'CHAT_CONSIGO_MISMO' }), /ti mismo/);
  assert.match(mensajeErrorChat({ status: 400, code: 'CURSOR_INVALIDO' }), /anteriores/);
  assert.match(mensajeErrorChat({ status: 403, code: 'EMAIL_NO_VERIFICADO' }), /Confirma tu email/);
  assert.match(mensajeErrorChat({ status: 404, message: 'Usuario no encontrado' }), /no existe o ya no está disponible/);
  assert.match(mensajeErrorChat({ status: 429 }), /Espera un momento/);
  assert.equal(mensajeErrorChat({ name: 'ErrorApi', status: 500, message: 'Error en el servidor.' }), 'Error en el servidor.');
  assert.equal(mensajeErrorChat(new Error('interno')), 'No se pudo completar la acción.', 'nunca el texto de un error que no es de la API');
});

test('rutas: hilo y destino del push de chat (F6.10)', () => {
  const id = '64b7f0c2a1b2c3d4e5f60718';
  assert.equal(esIdUsuario(id), true);
  assert.equal(esIdUsuario('../x'), false);
  assert.equal(rutaConversacion(id), `/mensajes/${id}`);
  assert.equal(rutaPushChat({ tipo: 'chat', usuario: id }), `/mensajes/${id}`);
  assert.equal(rutaPushChat({ tipo: 'me_gusta', usuario: id }), null);
  assert.equal(rutaPushChat({ tipo: 'chat', usuario: 'no-es-un-id' }), null);
  assert.equal(rutaPushChat(null), null);
});

// ── Conexión en tiempo real con un socket falso ─────────────────────────────────────────────
function socketFalso(token) {
  const manejadores = new Map();
  return {
    token,
    desconectado: false,
    on(evento, fn) { manejadores.set(evento, [...(manejadores.get(evento) ?? []), fn]); return this; },
    off() { manejadores.clear(); return this; },
    disconnect() { this.desconectado = true; return this; },
    emitir(evento, datos) { for (const fn of manejadores.get(evento) ?? []) fn(datos); },
  };
}

function preparar(tokenInicial = 't1') {
  let guardado = tokenInicial;
  const sockets = [];
  const tr = crearTiempoReal({
    leerToken: () => guardado,
    crearSocket: (token) => { const s = socketFalso(token); sockets.push(s); return s; },
  });
  return { tr, sockets, guardar: (t) => { guardado = t; } };
}

test('tiempoReal: conecta con el token, avisa en cada (re)conexión y reparte los eventos', () => {
  const { tr, sockets } = preparar();
  const estados = [];
  const recibidos = [];
  tr.alEstado((v) => estados.push(v));
  const quitar = tr.escuchar(EVENTOS_TIEMPO_REAL.mensaje, (m) => recibidos.push(m._id));
  tr.conectar();
  tr.conectar(); // idempotente con el mismo token
  assert.equal(sockets.length, 1);
  assert.equal(sockets[0].token, 't1');
  sockets[0].emitir('connect');
  assert.equal(tr.conectado, true);
  sockets[0].emitir('disconnect', 'transport close');
  sockets[0].emitir('connect'); // reconexión automática de socket.io
  assert.deepEqual(estados, [true, false, true]);
  sockets[0].emitir(EVENTOS_TIEMPO_REAL.mensaje, { _id: 'm1' });
  quitar();
  sockets[0].emitir(EVENTOS_TIEMPO_REAL.mensaje, { _id: 'm2' });
  assert.deepEqual(recibidos, ['m1']);
  tr.desconectar();
  assert.equal(sockets[0].desconectado, true);
  assert.deepEqual(estados, [true, false, true, false]);
  assert.equal(tr.conectado, false);
});

test('tiempoReal: segundo plano y vuelta (desconectar + conectar) abre un socket nuevo', () => {
  const { tr, sockets } = preparar();
  const estados = [];
  tr.alEstado((v) => estados.push(v));
  tr.conectar();
  sockets[0].emitir('connect');
  tr.desconectar(); // la app pasa a segundo plano
  tr.conectar(); // vuelve a primer plano
  assert.equal(sockets.length, 2);
  sockets[1].emitir('connect');
  assert.deepEqual(estados, [true, false, true], 'cada conexión avisa: las pantallas vuelven a pedir por REST');
  sockets[0].emitir('connect'); // el socket viejo ya no avisa
  assert.deepEqual(estados, [true, false, true]);
});

test('tiempoReal: sin token no conecta', () => {
  const { tr, sockets } = preparar(null);
  tr.conectar();
  assert.equal(sockets.length, 0);
});

test('tiempoReal: con sesion:cerrada no reconecta con el mismo token; con uno nuevo, sí', () => {
  const { tr, sockets, guardar } = preparar();
  tr.conectar();
  sockets[0].emitir('connect');
  sockets[0].emitir(EVENTOS_TIEMPO_REAL.sesionCerrada, { code: 'SESION_INVALIDA' });
  assert.equal(sockets[0].desconectado, true);
  assert.equal(tr.conectado, false);
  tr.tokenCambiado(); // mismo token: nada
  assert.equal(sockets.length, 1);
  guardar('t2'); // cambio de contraseña: token nuevo
  tr.tokenCambiado();
  assert.equal(sockets.length, 2);
  assert.equal(sockets[1].token, 't2');
});

test('tiempoReal: connect_error SESION_INVALIDA corta; si ya hay otro token, conecta con él', () => {
  const { tr, sockets, guardar } = preparar();
  tr.conectar();
  sockets[0].emitir('connect_error', new Error('websocket error'));
  assert.equal(sockets[0].desconectado, false, 'un fallo de red deja reintentar a socket.io');
  guardar('t2');
  sockets[0].emitir('connect_error', Object.assign(new Error('Token inválido'), { data: { code: 'SESION_INVALIDA' } }));
  assert.equal(sockets[0].desconectado, true);
  assert.equal(sockets.length, 2);
  assert.equal(sockets[1].token, 't2');
});

test('tiempoReal: cerrar sesión (token borrado) corta; tras desconectar no hace nada', () => {
  const { tr, sockets, guardar } = preparar();
  tr.conectar();
  guardar(null);
  tr.tokenCambiado();
  assert.deepEqual(sockets.map((s) => s.desconectado), [true]);
  tr.desconectar();
  guardar('t3');
  tr.tokenCambiado();
  assert.equal(sockets.length, 1, 'sin sesión activa no se conecta');
});

test('tiempoReal: reparte también las notificaciones nuevas y leídas (para F6.11)', () => {
  const { tr, sockets } = preparar();
  const recibidos = [];
  tr.escuchar(EVENTOS_TIEMPO_REAL.notificacionNueva, (n) => recibidos.push(['nueva', n._id]));
  tr.escuchar(EVENTOS_TIEMPO_REAL.notificacionLeida, (e) => recibidos.push(['leida', e.noLeidas]));
  tr.conectar();
  sockets[0].emitir('notificacion:nueva', { _id: 'n1' });
  sockets[0].emitir('notificacion:leida', { ids: null, readAt: 'x', noLeidas: 0 });
  assert.deepEqual(recibidos, [['nueva', 'n1'], ['leida', 0]]);
});

test('en inglés (F9.11): textos, días y validación del chat', async (t) => {
  const { fijarIdioma } = await import('../src/i18n/index.ts');
  const chat = await import('../src/utils/chat.ts');
  fijarIdioma('en');
  t.after(() => fijarIdioma('es'));
  const ahora = new Date(2026, 11, 22, 12, 0);
  assert.equal(chat.etiquetaNoLeidos(1), '1 unread message');
  assert.equal(chat.etiquetaNoLeidos(3), '3 unread messages');
  assert.equal(chat.textoUltimoMensaje({ content: '', image: true, mio: true }), 'You: Photo');
  assert.equal(chat.horaConversacion(new Date(2026, 11, 21, 9, 0).toISOString(), ahora), 'yesterday');
  assert.equal(chat.horaConversacion(new Date(2026, 11, 19, 9, 0).toISOString(), ahora), 'Sat');
  assert.equal(chat.horaMensaje(new Date(2026, 10, 3, 9, 5).toISOString(), ahora), '3 Nov 09:05');
  assert.equal(chat.validarMensaje('', false), 'Write a message or attach an image.');
});
