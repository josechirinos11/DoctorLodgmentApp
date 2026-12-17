// Pruebas de las notificaciones push en la app (F6.10), `npm test`: `data` que manda la API (F6.05
// para las notificaciones de F6.04, F6.06 para el chat) → pantalla que se abre, primer plano,
// projectId, token y permiso.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  debeMostrarAvisoPush, DIAS_POSPONER_AVISO_PUSH, emisorChatDePush, esTokenExpo, estadoPermisoDe, mostrarEnPrimerPlano, notificacionDePush,
  pospuestoHastaDesde, projectIdDe, rutaDePush, textoEstadoPush,
} from '../src/utils/push.ts';

const ID = '64b7f0c2a1b2c3d4e5f60718';
const NOTI = '64b7f0c2a1b2c3d4e5f60719';
const aviso = (tipo, kind, extra = {}) => ({ notificacion: NOTI, tipo, entidad: { kind, id: ID }, datos: {}, ...extra });

test('rutaDePush: chat → hilo con el emisor', () => {
  assert.equal(rutaDePush({ tipo: 'chat', usuario: ID }), `/mensajes/${ID}`);
  assert.equal(rutaDePush({ tipo: 'chat', usuario: 'nada' }), null);
  assert.equal(rutaDePush({ tipo: 'chat' }), null);
});

test('rutaDePush: estancias → «Mis estancias» en la pestaña que toca', () => {
  assert.equal(rutaDePush(aviso('estancia_solicitada', 'stay')), '/estancias?rol=host');
  assert.equal(rutaDePush(aviso('estancia_confirmada', 'stay')), '/estancias?rol=host');
  assert.equal(rutaDePush(aviso('estancia_aceptada', 'stay')), '/estancias?rol=guest');
  assert.equal(rutaDePush(aviso('estancia_rechazada', 'stay')), '/estancias?rol=guest');
  assert.equal(rutaDePush(aviso('estancia_no_presentado', 'stay')), '/estancias?rol=guest');
  assert.equal(rutaDePush(aviso('estancia_cancelada', 'stay')), '/estancias');
  assert.equal(rutaDePush(aviso('estancia_finalizada', 'stay')), '/estancias');
});

test('rutaDePush: publicación, seguidor, evento y verificación', () => {
  assert.equal(rutaDePush(aviso('me_gusta', 'post')), `/publicacion/${ID}`);
  assert.equal(rutaDePush(aviso('comentario', 'post', { datos: { comment: 'x' } })), `/publicacion/${ID}`);
  assert.equal(rutaDePush(aviso('nuevo_seguidor', 'user')), `/medico/${ID}`);
  for (const t of ['evento_aprobado', 'evento_rechazado', 'evento_cancelado']) assert.equal(rutaDePush(aviso(t, 'event')), `/evento/${ID}`);
  assert.equal(rutaDePush(aviso('verificacion_aprobada', 'verification')), '/verification');
  assert.equal(rutaDePush({ tipo: 'verificacion_rechazada' }), '/verification');
});

test('rutaDePush: datos raros o desconocidos → null (se abre la app sin más)', () => {
  for (const d of [null, undefined, 'x', 3, [], {}, { tipo: 'otro', entidad: { id: ID } }, aviso('me_gusta', 'post', { entidad: { id: '../x' } })]) {
    assert.equal(rutaDePush(d), null);
  }
});

test('notificacionDePush y emisorChatDePush', () => {
  assert.equal(notificacionDePush(aviso('me_gusta', 'post')), NOTI);
  assert.equal(notificacionDePush({ tipo: 'chat', usuario: ID }), null);
  assert.equal(notificacionDePush({ notificacion: 'x' }), null);
  assert.equal(emisorChatDePush({ tipo: 'chat', usuario: ID }), ID);
  assert.equal(emisorChatDePush(aviso('me_gusta', 'post')), null);
});

test('mostrarEnPrimerPlano: todo salvo el chat del hilo abierto', () => {
  const viendo = (id) => id === ID;
  assert.equal(mostrarEnPrimerPlano({ tipo: 'chat', usuario: ID }, viendo), false);
  assert.equal(mostrarEnPrimerPlano({ tipo: 'chat', usuario: NOTI }, viendo), true);
  assert.equal(mostrarEnPrimerPlano(aviso('me_gusta', 'post'), viendo), true);
  assert.equal(mostrarEnPrimerPlano(null, viendo), true);
});

test('projectIdDe: de app.json (extra.eas) o de la build de EAS; sin él, null', () => {
  assert.equal(projectIdDe({ expoConfig: { extra: { eas: { projectId: ' abc ' } } } }), 'abc');
  assert.equal(projectIdDe({ expoConfig: { extra: {} }, easConfig: { projectId: 'def' } }), 'def');
  assert.equal(projectIdDe({ expoConfig: { extra: { eas: { projectId: '' } } } }), null);
  assert.equal(projectIdDe({}), null);
  assert.equal(projectIdDe(null), null);
});

test('esTokenExpo: mismo formato que valida la API', () => {
  assert.equal(esTokenExpo('ExponentPushToken[abc-123_XYZ]'), true);
  assert.equal(esTokenExpo('ExpoPushToken[abc]'), true);
  assert.equal(esTokenExpo('ExponentPushToken[]'), false);
  assert.equal(esTokenExpo('abc'), false);
  assert.equal(esTokenExpo(null), false);
});

test('estadoPermisoDe: concedido, preguntar o denegado', () => {
  assert.equal(estadoPermisoDe({ granted: true, status: 'granted', canAskAgain: true }), 'concedido');
  assert.equal(estadoPermisoDe({ granted: false, status: 'undetermined', canAskAgain: true }), 'preguntar');
  assert.equal(estadoPermisoDe({ granted: false, status: 'denied', canAskAgain: true }), 'preguntar');
  assert.equal(estadoPermisoDe({ granted: false, status: 'denied', canAskAgain: false }), 'denegado');
  assert.equal(estadoPermisoDe({ granted: false, status: 'undetermined', ios: { status: 3 } }), 'concedido'); // provisional
  assert.equal(estadoPermisoDe(null), 'preguntar');
});

test('debeMostrarAvisoPush: solo si se puede preguntar y no se pospuso', () => {
  const ahora = Date.UTC(2026, 11, 17);
  assert.equal(debeMostrarAvisoPush('preguntar', null, ahora), true);
  assert.equal(debeMostrarAvisoPush('concedido', null, ahora), false);
  assert.equal(debeMostrarAvisoPush('denegado', null, ahora), false);
  assert.equal(debeMostrarAvisoPush(null, null, ahora), false);
  const hasta = pospuestoHastaDesde(ahora);
  assert.equal(hasta - ahora, DIAS_POSPONER_AVISO_PUSH * 86400000);
  assert.equal(debeMostrarAvisoPush('preguntar', hasta, ahora), false);
  assert.equal(debeMostrarAvisoPush('preguntar', hasta, hasta), true);
});

test('textoEstadoPush', () => {
  assert.match(textoEstadoPush('concedido', true), /Activadas/);
  assert.match(textoEstadoPush('preguntar', true), /toca para activarlas/);
  assert.match(textoEstadoPush('denegado', true), /ajustes del teléfono/);
  assert.match(textoEstadoPush('concedido', false), /No disponibles/);
});
