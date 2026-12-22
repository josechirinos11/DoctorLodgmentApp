// Pruebas de «Mis estancias» (F3.09, `npm test`): mismos criterios y textos que la página de
// estancias de la web (F3.06, src/logica/estancias.js).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  ACCIONES_ESTANCIA, accionesVisibles, AVISO_TRAS_ACCION, avisoLlegada, debeRecargar, enlaceMapa, explicacionEstado,
  llegadaVisible, mensajeErrorAccion, nochesEstancia, pasosEstancia, puedeValorar, rolDeParametro, separarEstancias,
  TEXTO_ESTADO, textoFechasEstancia, TONO_ESTADO,
} from '../src/utils/estancias.ts';

const ESTADOS = ['pendiente', 'aceptada', 'confirmada', 'en_curso', 'finalizada', 'no_presentado', 'rechazada', 'cancelada', 'caducada'];

test('los 9 estados tienen nombre, tono y explicación para los dos roles', () => {
  assert.deepEqual(Object.keys(TEXTO_ESTADO), ESTADOS);
  assert.deepEqual(Object.keys(TONO_ESTADO), ESTADOS);
  for (const status of ESTADOS) {
    assert.ok(explicacionEstado({ status }, 'guest'), status);
    assert.ok(explicacionEstado({ status }, 'host'), status);
  }
  assert.equal(TEXTO_ESTADO.en_curso, 'En curso');
  assert.match(explicacionEstado({ status: 'aceptada' }, 'guest'), /Confirma la estancia/);
  assert.match(explicacionEstado({ status: 'pendiente' }, 'host'), /Responde/);
  assert.equal(explicacionEstado({ status: 'raro' }, 'guest'), '');
  assert.equal(explicacionEstado(null, 'guest'), '');
});

test('accionesVisibles pinta solo lo que manda la API, en orden fijo y con confirmación en las irreversibles', () => {
  const b = accionesVisibles({ acciones: ['cancelar', 'confirmar', 'inventada'] });
  assert.deepEqual(b.map((x) => x.accion), ['confirmar', 'cancelar']);
  assert.equal(b[0].principal, true);
  assert.equal(b[0].confirmar, undefined);
  assert.ok(b[1].confirmar && b[1].destructiva);
  assert.deepEqual(accionesVisibles({}), []);
  assert.deepEqual(accionesVisibles(null), []);
  assert.deepEqual(accionesVisibles({ acciones: 'aceptar' }), []);
  for (const a of ['rechazar', 'cancelar', 'marcar_no_presentado', 'registrar_salida']) assert.ok(ACCIONES_ESTANCIA[a].confirmar, a);
  for (const a of ['aceptar', 'confirmar', 'registrar_llegada']) assert.equal(ACCIONES_ESTANCIA[a].confirmar, undefined, a);
  assert.ok(AVISO_TRAS_ACCION.confirmar);
});

test('rolDeParametro: host o, por defecto, guest', () => {
  assert.equal(rolDeParametro('host'), 'host');
  assert.equal(rolDeParametro(['host', 'guest']), 'host');
  assert.equal(rolDeParametro('guest'), 'guest');
  assert.equal(rolDeParametro('otro'), 'guest');
  assert.equal(rolDeParametro(undefined), 'guest');
});

test('llegadaVisible y avisoLlegada (F3.03)', () => {
  const arrival = { address: ' Calle Mayor 1 ', arrivalInstructions: '', exactLocation: { lat: 40.4, lng: -3.7 } };
  assert.deepEqual(llegadaVisible(arrival), { direccion: 'Calle Mayor 1', instrucciones: '', punto: { lat: 40.4, lng: -3.7 } });
  assert.equal(llegadaVisible({ address: '', arrivalInstructions: '', exactLocation: { lat: 95, lng: 0 } }), null);
  assert.equal(llegadaVisible(null), null);

  assert.equal(avisoLlegada({ status: 'confirmada', arrival }, 'guest'), 'datos');
  assert.equal(avisoLlegada({ status: 'confirmada', arrival: { address: '', arrivalInstructions: '', exactLocation: null } }, 'guest'), 'sin_datos');
  assert.equal(avisoLlegada({ status: 'aceptada', arrival: null }, 'guest'), 'al_confirmar');
  assert.equal(avisoLlegada({ status: 'finalizada', arrival: null }, 'guest'), null);
  // Anfitrión: solo avisa si a una estancia activa le faltan la dirección y las instrucciones.
  assert.equal(avisoLlegada({ status: 'pendiente', arrival }, 'host'), null);
  assert.equal(
    avisoLlegada({ status: 'pendiente', arrival: { address: '', arrivalInstructions: '', exactLocation: { lat: 1, lng: 1 } } }, 'host'),
    'falta_direccion',
  );
  assert.equal(avisoLlegada({ status: 'finalizada', arrival: { address: '', arrivalInstructions: '' } }, 'host'), null);
  assert.equal(avisoLlegada(null, 'host'), null);
});

test('enlaceMapa por plataforma', () => {
  const p = { lat: 40.4, lng: -3.7 };
  assert.equal(enlaceMapa(p, 'android'), 'geo:40.4,-3.7?q=40.4,-3.7');
  assert.match(enlaceMapa(p, 'ios'), /^https:\/\/maps\.apple\.com\/\?ll=40\.4,-3\.7/);
  assert.match(enlaceMapa(p), /openstreetmap\.org\/\?mlat=40\.4&mlon=-3\.7/);
});

test('errores de las acciones: 409 recarga y mensajes por code', () => {
  assert.equal(debeRecargar({ status: 409 }), true);
  assert.equal(debeRecargar({ status: 400 }), false);
  assert.equal(debeRecargar(null), false);
  assert.match(mensajeErrorAccion({ status: 409, code: 'ESTANCIA_CAMBIADA', message: 'x' }), /ha cambiado/);
  assert.match(mensajeErrorAccion({ status: 409, code: 'FECHAS_NO_DISPONIBLES' }), /ya no están libres/);
  assert.equal(mensajeErrorAccion({ status: 409, code: 'FUERA_DE_PLAZO', message: 'Fuera de plazo' }), 'Fuera de plazo');
  assert.equal(mensajeErrorAccion(null), 'No se pudo completar la acción.');
});

test('separarEstancias: activas por llegada ascendente y anteriores descendente', () => {
  const s = (id, status, checkIn) => ({ _id: id, status, checkIn: `${checkIn}T00:00:00.000Z` });
  const { activas, anteriores } = separarEstancias([
    s('a', 'confirmada', '2027-05-01'), s('b', 'finalizada', '2027-01-01'), s('c', 'pendiente', '2027-03-01'),
    s('d', 'cancelada', '2027-04-01'), s('e', 'en_curso', '2027-02-01'),
  ]);
  assert.deepEqual(activas.map((x) => x._id), ['e', 'c', 'a']);
  assert.deepEqual(anteriores.map((x) => x._id), ['d', 'b']);
  assert.deepEqual(separarEstancias(null), { activas: [], anteriores: [] });
});

test('fechas, noches y huéspedes de una estancia', () => {
  const s = { checkIn: '2026-12-30T00:00:00.000Z', checkOut: '2027-01-02T00:00:00.000Z', guests: 2 };
  assert.equal(nochesEstancia(s), 3);
  assert.equal(textoFechasEstancia(s), '30 dic 2026 → 2 ene 2027 · 3 noches · 2 huéspedes');
  assert.equal(textoFechasEstancia({ ...s, checkOut: '2026-12-31T00:00:00.000Z', guests: 1 }), '30 dic 2026 → 31 dic 2026 · 1 noche · 1 huésped');
  assert.equal(textoFechasEstancia({}), '');
});

test('pasosEstancia: historial con las fechas de cada paso, en orden', () => {
  const base = { guest: { _id: 'g' }, host: { _id: 'h' }, createdAt: '2027-01-01T12:00:00.000Z' };
  const fin = pasosEstancia({
    ...base, status: 'finalizada', respondedAt: '2027-01-02T12:00:00.000Z', confirmedAt: '2027-01-03T12:00:00.000Z',
    checkedInAt: '2027-01-10T12:00:00.000Z', checkedOutAt: '2027-01-12T12:00:00.000Z',
  }, 'guest');
  assert.deepEqual(fin.map((p) => p.texto), ['Solicitada', 'Aceptada', 'Confirmada', 'Llegada registrada', 'Salida registrada']);
  assert.match(fin[0].fecha, /^1 ene 2027, \d\d:\d\d$/);

  const rechazada = pasosEstancia({ ...base, status: 'rechazada', respondedAt: '2027-01-02T12:00:00.000Z' }, 'host');
  assert.deepEqual(rechazada.map((p) => p.texto), ['Recibida', 'Rechazada']);
  const cancelada = pasosEstancia({ ...base, status: 'cancelada', cancelledAt: '2027-01-02T12:00:00.000Z', cancelledBy: 'h' }, 'guest');
  assert.deepEqual(cancelada.map((p) => p.texto), ['Solicitada', 'Cancelada por el anfitrión']);
  const caducada = pasosEstancia({ ...base, status: 'caducada', expiredAt: '2027-01-04T12:00:00.000Z' }, 'guest');
  assert.deepEqual(caducada.map((p) => p.texto), ['Solicitada', 'Caducada']);
  assert.deepEqual(pasosEstancia(null, 'guest'), []);
});

test('puedeValorar solo con review.canReview (F3.10)', () => {
  assert.equal(puedeValorar({ review: { canReview: true } }), true);
  assert.equal(puedeValorar({ review: { canReview: false } }), false);
  assert.equal(puedeValorar({ review: null }), false);
});

test('en inglés (F9.11): estados, botones y fechas de la estancia', async (t) => {
  const { fijarIdioma } = await import('../src/i18n/index.ts');
  fijarIdioma('en');
  t.after(() => fijarIdioma('es'));
  assert.equal(TEXTO_ESTADO.cancelada, 'Cancelled');
  assert.equal(ACCIONES_ESTANCIA.registrar_salida.texto, 'Record check-out');
  assert.equal(textoFechasEstancia({ checkIn: '2026-12-12T00:00:00.000Z', checkOut: '2026-12-13T00:00:00.000Z', guests: 2 }), '12 Dec 2026 → 13 Dec 2026 · 1 night · 2 guests');
  assert.deepEqual(accionesVisibles({ acciones: ['aceptar'] }).map((b) => b.texto), ['Accept']);
});
