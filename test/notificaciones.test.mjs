// Pruebas del centro de notificaciones y las preferencias de aviso en la app (F6.11), `npm test`:
// textos e iconos por tipo, destino de cada notificación, listas al día con el socket y secciones de
// preferencias a partir de GET /notifications/preferences (F6.06).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  cambioPreferencia, conLeidas, conPreferencia, etiquetaNotificaciones, iconoNotificacion, mensajeErrorNotificaciones,
  momentoNotificacion, noLeidasDeEvento, rangoDias, seccionesPreferencias, sinLeer, textoNotificacion, unirNotificaciones,
} from '../src/utils/notificaciones.ts';
import { rutaDeNotificacion } from '../src/utils/push.ts';

const ID = '64b7f0c2a1b2c3d4e5f60718';
const actor = { _id: '64b7f0c2a1b2c3d4e5f60700', name: 'Lucía', lastName: 'Martín', profileImage: '' };
const noti = (type, extra = {}) => ({
  _id: extra._id ?? '64b7f0c2a1b2c3d4e5f60720',
  type,
  actor: null,
  entity: { kind: 'stay', id: ID },
  data: {},
  readAt: null,
  read: false,
  createdAt: '2026-12-17T10:00:00.000Z',
  ...extra,
});

test('textos de cada tipo, con y sin actor', () => {
  const s = textoNotificacion(noti('estancia_solicitada', {
    actor, data: { title: 'Piso en Sol', checkIn: '2027-01-03T00:00:00.000Z', checkOut: '2027-01-07T00:00:00.000Z' },
  }));
  assert.equal(s.texto, 'Lucía Martín ha solicitado una estancia en «Piso en Sol»');
  assert.equal(s.detalle, '3 ene 2027 – 7 ene 2027');
  assert.equal(textoNotificacion(noti('estancia_cancelada')).texto, 'Se ha cancelado la estancia en tu alojamiento');
  assert.equal(textoNotificacion(noti('estancia_cancelada', { actor })).texto, 'Lucía Martín ha cancelado la estancia en tu alojamiento');
  assert.equal(textoNotificacion(noti('nuevo_seguidor', { actor })).texto, 'Lucía Martín ha empezado a seguirte');
  assert.equal(textoNotificacion(noti('nuevo_seguidor')).texto, 'Alguien ha empezado a seguirte');
  assert.deepEqual(textoNotificacion(noti('me_gusta', { actor, data: { extracto: 'Caso raro' } })), {
    texto: 'A Lucía Martín le gusta tu publicación', detalle: 'Caso raro',
  });
  assert.equal(textoNotificacion(noti('verificacion_rechazada', { data: { motivo: 'Ilegible' } })).detalle, 'Motivo: Ilegible');
  assert.equal(textoNotificacion(noti('evento_rechazado')).texto, 'Tu propuesta de evento ha sido rechazada');
  assert.equal(textoNotificacion(noti('evento_rechazado', { data: { title: 'Congreso' } })).texto, 'Tu propuesta de evento «Congreso» ha sido rechazada');
  assert.equal(textoNotificacion(noti('evento_cancelado')).texto, 'Se ha cancelado el evento al que ibas');
  assert.equal(textoNotificacion(noti('tipo_futuro')).texto, 'Tienes una notificación nueva');
  assert.equal(textoNotificacion(null).texto, 'Tienes una notificación nueva');
});

test('iconos por tipo', () => {
  assert.equal(iconoNotificacion('estancia_finalizada'), 'star-outline');
  assert.equal(iconoNotificacion('estancia_aceptada'), 'calendar-outline');
  assert.equal(iconoNotificacion('verificacion_aprobada'), 'shield-checkmark-outline');
  assert.equal(iconoNotificacion('evento_cancelado'), 'megaphone-outline');
  assert.equal(iconoNotificacion('me_gusta'), 'heart-outline');
  assert.equal(iconoNotificacion('comentario'), 'chatbubble-outline');
  assert.equal(iconoNotificacion('nuevo_seguidor'), 'person-add-outline');
  assert.equal(iconoNotificacion('otro'), 'notifications-outline');
  assert.equal(iconoNotificacion(), 'notifications-outline');
});

test('destino de cada notificación: el mismo que su push', () => {
  assert.equal(rutaDeNotificacion(noti('estancia_solicitada')), '/estancias?rol=host');
  assert.equal(rutaDeNotificacion(noti('estancia_aceptada')), '/estancias?rol=guest');
  assert.equal(rutaDeNotificacion(noti('estancia_cancelada')), '/estancias');
  assert.equal(rutaDeNotificacion(noti('nuevo_seguidor', { entity: { kind: 'user', id: ID } })), `/medico/${ID}`);
  assert.equal(rutaDeNotificacion(noti('comentario', { entity: { kind: 'post', id: ID } })), `/publicacion/${ID}`);
  assert.equal(rutaDeNotificacion(noti('evento_aprobado', { entity: { kind: 'event', id: ID } })), `/evento/${ID}`);
  assert.equal(rutaDeNotificacion(noti('verificacion_aprobada', { entity: { kind: 'verification', id: ID } })), '/verification');
  assert.equal(rutaDeNotificacion(noti('me_gusta', { entity: { kind: 'post', id: 'malo' } })), null);
  assert.equal(rutaDeNotificacion(noti('desconocido')), null);
  assert.equal(rutaDeNotificacion(null), null);
});

test('unirNotificaciones: sin repetir, últimas primero y sin volver a «sin leer»', () => {
  const a = noti('me_gusta', { _id: 'a'.repeat(24), createdAt: '2026-12-17T10:00:00.000Z' });
  const b = noti('comentario', { _id: 'b'.repeat(24), createdAt: '2026-12-17T11:00:00.000Z', readAt: '2026-12-17T12:00:00.000Z', read: true });
  const lista = unirNotificaciones([a], [b]);
  assert.deepEqual(lista.map((n) => n._id), [b._id, a._id]);
  const otraVez = unirNotificaciones(lista, [{ ...b, readAt: null, read: false }]);
  assert.equal(otraVez.length, 2);
  assert.equal(otraVez[0].readAt, b.readAt);
  assert.equal(otraVez[0].read, true);
  assert.deepEqual(unirNotificaciones(undefined, [a]).map((n) => n._id), [a._id]);
});

test('conLeidas: algunas, todas y sin cambios', () => {
  const a = noti('me_gusta', { _id: 'a'.repeat(24) });
  const b = noti('comentario', { _id: 'b'.repeat(24) });
  const lista = [a, b];
  const una = conLeidas(lista, { ids: [a._id], readAt: '2026-12-17T12:00:00.000Z' });
  assert.equal(una[0].readAt, '2026-12-17T12:00:00.000Z');
  assert.equal(una[0].read, true);
  assert.equal(sinLeer(una[1]), true);
  const todas = conLeidas(una, { ids: null, readAt: '2026-12-17T13:00:00.000Z' });
  assert.equal(todas[0].readAt, '2026-12-17T12:00:00.000Z'); // conserva la primera fecha
  assert.equal(todas[1].readAt, '2026-12-17T13:00:00.000Z');
  assert.equal(conLeidas(todas, { ids: null }), todas);
  assert.equal(conLeidas(null, { ids: null }), null);
  assert.equal(sinLeer(null), false);
});

test('total sin leer del evento notificacion:leida', () => {
  assert.equal(noLeidasDeEvento({ ids: null, readAt: null, noLeidas: 0 }), 0);
  assert.equal(noLeidasDeEvento({ ids: ['x'], readAt: null, noLeidas: 3 }), 3);
  assert.equal(noLeidasDeEvento({ ids: null, readAt: null }), null);
  assert.equal(noLeidasDeEvento(null), null);
  assert.equal(etiquetaNotificaciones(1), '1 notificación sin leer');
  assert.equal(etiquetaNotificaciones(4), '4 notificaciones sin leer');
});

test('momento de cada notificación y rango de fechas', () => {
  const ahora = new Date(2026, 11, 17, 18, 30);
  assert.equal(momentoNotificacion(new Date(2026, 11, 17, 18, 29, 40).toISOString(), ahora), 'ahora');
  assert.equal(momentoNotificacion(new Date(2026, 11, 17, 18, 5).toISOString(), ahora), 'hace 25 min');
  assert.equal(momentoNotificacion(new Date(2026, 11, 17, 9, 7).toISOString(), ahora), '09:07');
  assert.equal(momentoNotificacion(new Date(2026, 11, 16, 23, 0).toISOString(), ahora), 'ayer');
  assert.equal(momentoNotificacion(new Date(2026, 10, 2, 10, 0).toISOString(), ahora), '2 nov');
  assert.equal(momentoNotificacion(new Date(2025, 10, 2, 10, 0).toISOString(), ahora), '2 nov 2025');
  assert.equal(momentoNotificacion('no', ahora), '');
  assert.equal(rangoDias('2026-12-30T00:00:00.000Z', '2027-01-02T00:00:00.000Z'), '30 dic 2026 – 2 ene 2027');
  assert.equal(rangoDias(undefined, '2027-01-02T00:00:00.000Z'), '');
});

const PREFERENCIAS = {
  preferencias: {
    push: { mensaje_chat: true, me_gusta: false, verificacion_aprobada: true },
    email: { me_gusta: false },
  },
  catalogo: [
    { tipo: 'mensaje_chat', grupo: 'chat', canales: ['push'], porDefecto: { push: true }, obligatorios: [] },
    { tipo: 'me_gusta', grupo: 'social', canales: ['push', 'email'], porDefecto: { push: true, email: false }, obligatorios: [] },
    { tipo: 'recordatorio_valoracion', grupo: 'estancias', canales: ['email'], porDefecto: { email: true } },
    { tipo: 'verificacion_aprobada', grupo: 'cuenta', canales: ['push'], porDefecto: { push: true }, obligatorios: ['email'] },
    { tipo: 'aviso_nuevo', grupo: 'otro_grupo', canales: ['push'], porDefecto: { push: false } },
  ],
  grupos: ['chat', 'estancias', 'social', 'eventos', 'cuenta'],
};

test('seccionesPreferencias: grupos en orden, nombres, interruptores y obligatorios', () => {
  const s = seccionesPreferencias(PREFERENCIAS);
  assert.deepEqual(s.map((x) => x.grupo), ['chat', 'estancias', 'social', 'cuenta', 'otro_grupo']);
  assert.deepEqual(s.map((x) => x.titulo), ['Mensajes', 'Estancias', 'Red profesional', 'Cuenta', 'otro_grupo']);
  assert.deepEqual(s[0].filas[0], { tipo: 'mensaje_chat', texto: 'Mensajes nuevos del chat', canales: { push: 'si', email: null } });
  assert.deepEqual(s[1].filas[0].canales, { push: null, email: 'si' }); // por defecto
  assert.deepEqual(s[2].filas[0].canales, { push: 'no', email: 'no' });
  assert.deepEqual(s[3].filas[0].canales, { push: 'si', email: 'siempre' });
  assert.equal(s[4].filas[0].texto, 'aviso nuevo');
  assert.equal(s[4].filas[0].canales.push, 'no');
  assert.deepEqual(seccionesPreferencias(null), []);
});

test('cambio optimista y cuerpo del PATCH', () => {
  const cambiada = conPreferencia(PREFERENCIAS, 'push', 'me_gusta', true);
  assert.equal(cambiada.preferencias.push.me_gusta, true);
  assert.equal(PREFERENCIAS.preferencias.push.me_gusta, false); // no muta
  assert.equal(seccionesPreferencias(cambiada)[2].filas[0].canales.push, 'si');
  assert.deepEqual(cambioPreferencia('email', 'comentario', false), { email: { comentario: false } });
  assert.equal(conPreferencia(null, 'push', 'x', true), null);
});

test('mensajes de error', () => {
  assert.equal(mensajeErrorNotificaciones({ code: 'NOTIFICACION_NO_ENCONTRADA' }), 'Esta notificación ya no existe.');
  assert.match(mensajeErrorNotificaciones({ code: 'PREFERENCIAS_INVALIDAS' }), /No se pudo guardar/);
  assert.equal(mensajeErrorNotificaciones({ message: 'Sin conexión' }), 'Sin conexión');
  assert.equal(mensajeErrorNotificaciones(null, 'Por defecto'), 'Por defecto');
});

test('denuncia_revisada (F7.04/F7.09): texto neutro, icono, sin destino y nombre en preferencias', () => {
  const n = noti('denuncia_revisada', { entity: { kind: 'report', id: ID }, data: { targetKind: 'post' } });
  assert.deepEqual(textoNotificacion(n), { texto: 'Hemos revisado tu denuncia', detalle: 'Gracias por ayudarnos a cuidar la comunidad.' });
  assert.equal(iconoNotificacion('denuncia_revisada'), 'flag-outline');
  assert.equal(rutaDeNotificacion(n), null);
  const [seccion] = seccionesPreferencias({
    preferencias: {},
    catalogo: [{ tipo: 'denuncia_revisada', grupo: 'cuenta', canales: ['push'], porDefecto: { push: true } }],
    grupos: ['cuenta'],
  });
  assert.equal(seccion.filas[0].texto, 'Revisamos una denuncia que enviaste');
  assert.equal(seccion.filas[0].canales.email, null);
});

test('en inglés (F9.11): textos de notificación, fechas y nombres de las preferencias', async (t) => {
  const { fijarIdioma } = await import('../src/i18n/index.ts');
  const n = await import('../src/utils/notificaciones.ts');
  fijarIdioma('en');
  t.after(() => fijarIdioma('es'));
  assert.equal(n.etiquetaNotificaciones(2), '2 unread notifications');
  const r = n.textoNotificacion({
    type: 'estancia_aceptada', actor: { name: 'Lucía', lastName: 'Gil' },
    data: { title: 'Piso', checkIn: '2026-03-01T00:00:00.000Z', checkOut: '2026-03-05T00:00:00.000Z' },
  });
  assert.match(r.texto, /^Lucía Gil .*«Piso»$/);
  assert.doesNotMatch(r.texto, /ha aceptado/);
  assert.equal(r.detalle, '1 Mar 2026 – 5 Mar 2026');
  assert.equal(n.CANALES[0].texto, 'Mobile');
  assert.equal(n.NOMBRES_GRUPO.chat, 'Messages');
  assert.equal(n.momentoNotificacion(new Date(Date.now() - 5 * 60000).toISOString()), '5 min ago');
  fijarIdioma('es');
  assert.equal(n.CANALES[0].texto, 'Móvil');
});
