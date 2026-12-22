// Limpieza de lo que la app manda a Sentry (F9.10, src/utils/capturaErrores.ts).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  MAX_MIGAS, crearLimpiador, debeIgnorarse, leerDsn, limpiarTexto, limpiarUrl, nuevoIdPeticion,
} from '../src/utils/capturaErrores.ts';

test('leerDsn solo acepta un DSN https de Sentry', () => {
  assert.equal(leerDsn(' https://abc123@o1.ingest.de.sentry.io/4500000000000001 '), 'https://abc123@o1.ingest.de.sentry.io/4500000000000001');
  assert.equal(leerDsn('https://abc@sentry.ejemplo.test/prefijo/12'), 'https://abc@sentry.ejemplo.test/prefijo/12');
  for (const malo of [undefined, null, '', 'abc', 'http://abc@o1.ingest.de.sentry.io/1', 'https://o1.ingest.de.sentry.io/1', 'https://abc@o1.ingest.de.sentry.io/']) {
    assert.equal(leerDsn(malo), null, String(malo));
  }
});

test('limpiarTexto quita emails, tokens, ids, coordenadas, teléfonos y la query de las URL', () => {
  const texto = limpiarTexto(
    'Fallo de lucia.perez@ejemplo.es con Bearer abc.def-123 y eyJhbGciOi.eyJzdWIiOi.firma en '
    + 'https://api.doctorlodgment.com/listings?lat=40.4168&lng=-3.7038 id 65a1b2c3d4e5f6a7b8c9d0e1 '
    + 'tel +34 600 123 456 punto 40.416775,-3.703790 push ExponentPushToken[xYz-123]',
  );
  for (const prohibido of ['lucia', 'abc.def', 'eyJ', 'lat=', '40.4168', '65a1b2', '600 123', 'xYz']) {
    assert.ok(!texto.includes(prohibido), `${prohibido} en «${texto}»`);
  }
  assert.match(texto, /\[email\]/);
  assert.match(texto, /https:\/\/api\.doctorlodgment\.com\/listings/);
  assert.equal(limpiarTexto('ab '.repeat(700)).length, 1000);
});

test('limpiarUrl deja origen y ruta, sin query, hash, credenciales ni ids', () => {
  assert.equal(limpiarUrl('https://api.doctorlodgment.com/listings?lat=40.41&lng=-3.70#x'), 'https://api.doctorlodgment.com/listings');
  assert.equal(limpiarUrl('https://api.doctorlodgment.com/profiles/65a1b2c3d4e5f6a7b8c9d0e1/references'), 'https://api.doctorlodgment.com/profiles/:id/references');
  assert.equal(limpiarUrl('/auth/reset/abcdefghijklmnopqrstuvwxyz0123456789'), '/auth/reset/:token');
  assert.equal(limpiarUrl('/users/ana@ejemplo.es'), '/users/:token');
  assert.equal(limpiarUrl('https://usuario:clave@ejemplo.test/a'), 'https://ejemplo.test/a');
  assert.equal(limpiarUrl(undefined), '');
});

test('debeIgnorarse: errores de la API y cancelaciones no se envían', () => {
  for (const name of ['ErrorApi', 'AxiosError', 'CanceledError', 'AbortError']) assert.equal(debeIgnorarse({ name }), true);
  assert.equal(debeIgnorarse(new TypeError('x')), false);
  assert.equal(debeIgnorarse(null), false);
  assert.equal(debeIgnorarse('texto'), false);
});

test('nuevoIdPeticion: «app-» + 24 hexadecimales (válido para la API)', () => {
  const id = nuevoIdPeticion();
  assert.match(id, /^app-[0-9a-f]{24}$/);
  assert.match(id, /^[\w.-]{8,64}$/);
  assert.notEqual(nuevoIdPeticion(), id);
});

test('migas: fuera consola y toques; las de red sin query ni cuerpo y con el id de la API', () => {
  const { antesDeMiga } = crearLimpiador();
  assert.equal(antesDeMiga({ category: 'console', message: 'token eyJa.eyJb.c' }), null);
  assert.equal(antesDeMiga({ category: 'touch', message: 'Iniciar sesión' }), null);
  assert.equal(antesDeMiga({ category: 'ui.click', message: 'x' }), null);
  assert.equal(antesDeMiga({ type: 'user', category: 'x' }), null);
  assert.equal(antesDeMiga(null), null);

  const xhr = { getResponseHeader: (n) => (n === 'x-request-id' ? 'app-0123456789abcdef01234567' : null) };
  const miga = antesDeMiga({
    type: 'http', category: 'xhr', level: 'info', timestamp: 1,
    data: { method: 'GET', url: 'https://api.doctorlodgment.com/listings?lat=40.41&lng=-3.70', status_code: 200, request_body_size: 10, body: '{"password":"x"}' },
  }, { xhr });
  assert.deepEqual(miga, {
    type: 'http', category: 'xhr', level: 'info', timestamp: 1,
    data: { method: 'GET', url: 'https://api.doctorlodgment.com/listings', status_code: 200, peticion: 'app-0123456789abcdef01234567' },
  });
  // Repasar una miga ya limpia (en beforeSend) conserva el id.
  assert.equal(antesDeMiga(miga).data.peticion, 'app-0123456789abcdef01234567');
  // Un id raro en la cabecera no se usa.
  const rara = antesDeMiga({ category: 'xhr', data: { url: '/x', status_code: 200 } }, { xhr: { getResponseHeader: () => 'a b' } });
  assert.equal(rara.data.peticion, undefined);

  const nav = antesDeMiga({ category: 'navigation', data: { from: '/medico/65a1b2c3d4e5f6a7b8c9d0e1', to: '/buscar?lat=1.23456' } });
  assert.deepEqual(nav.data, { from: '/medico/:id', to: '/buscar' });
  const otra = antesDeMiga({ category: 'sentry.event', message: 'Error de ana@ejemplo.es', data: { x: 1 } });
  assert.equal(otra.message, 'Error de [email]');
  assert.equal(otra.data, undefined);
});

test('evento: sin usuario, IP, petición ni extra; textos y pila limpios; etiqueta del último 5xx', () => {
  const limpiador = crearLimpiador();
  limpiador.antesDeMiga({ category: 'xhr', data: { method: 'POST', url: '/stays', status_code: 503 } }, { xhr: { getResponseHeader: () => 'app-aaaaaaaaaaaaaaaaaaaaaaaa' } });
  const evento = limpiador.antesDeEnviar({
    event_id: 'e1',
    release: 'com.doctorlodgment.app@1.0.0+7',
    dist: '7',
    environment: 'produccion',
    user: { id: '1', email: 'ana@ejemplo.es', ip_address: '1.2.3.4' },
    request: { url: 'x', headers: { Authorization: 'Bearer x' } },
    extra: { formulario: { password: 'x' } },
    server_name: 'movil-de-ana',
    sdk: { name: 'sentry.javascript.react-native', version: '6.14.0' },
    message: 'Mensaje con ana@ejemplo.es',
    transaction: '/medico/65a1b2c3d4e5f6a7b8c9d0e1',
    tags: { origen: 'react', otra: 'de ana@ejemplo.es' },
    contexts: {
      device: { model: 'Pixel 8', name: 'Móvil de Ana', id: 'abc' },
      os: { name: 'Android', version: '15' },
      app: { app_version: '1.0.0', app_build: '7' },
      react: { componentStack: 'en Perfil de ana@ejemplo.es' },
      state: { formulario: { email: 'ana@ejemplo.es' } },
    },
    exception: { values: [{
      type: 'TypeError',
      value: 'No se pudo leer 65a1b2c3d4e5f6a7b8c9d0e1 de ana@ejemplo.es',
      stacktrace: { frames: [{ function: 'f', filename: 'http://10.0.2.2:8081/index.bundle?platform=android&dev=true', lineno: 1, vars: { password: 'x' } }] },
    }] },
    breadcrumbs: [
      { category: 'console', message: 'secreto' },
      { category: 'xhr', data: { method: 'GET', url: '/profiles?q=ana', status_code: 200, peticion: 'app-bbbbbbbbbbbbbbbbbbbbbbbb' } },
    ],
  }, { originalException: new TypeError('x') });

  for (const campo of ['user', 'request', 'extra', 'server_name']) assert.equal(campo in evento, false, campo);
  assert.equal(evento.release, 'com.doctorlodgment.app@1.0.0+7');
  assert.equal(evento.dist, '7');
  assert.deepEqual(evento.sdk, { name: 'sentry.javascript.react-native', version: '6.14.0', settings: { infer_ip: 'never' } });
  assert.equal(evento.message, 'Mensaje con [email]');
  assert.equal(evento.transaction, '/medico/:id');
  assert.deepEqual(evento.tags, { origen: 'react', otra: 'de [email]', peticion: 'app-aaaaaaaaaaaaaaaaaaaaaaaa' });
  assert.deepEqual(Object.keys(evento.contexts).sort(), ['app', 'device', 'os', 'react']);
  assert.deepEqual(evento.contexts.device, { model: 'Pixel 8' });
  assert.equal(evento.contexts.react.componentStack, 'en Perfil de [email]');
  const [valor] = evento.exception.values;
  assert.equal(valor.value, 'No se pudo leer [id] de [email]');
  assert.deepEqual(valor.stacktrace.frames, [{ function: 'f', filename: 'http://10.0.2.2:8081/index.bundle', lineno: 1 }]);
  assert.deepEqual(evento.breadcrumbs, [{ category: 'xhr', type: undefined, level: undefined, timestamp: undefined, data: { method: 'GET', url: '/profiles', status_code: 200, peticion: 'app-bbbbbbbbbbbbbbbbbbbbbbbb' } }]);
  assert.ok(!JSON.stringify(evento).includes('ana@'));
  assert.ok(!JSON.stringify(evento).includes('password'));
});

test('evento: los errores de la API no se envían y las migas se recortan', () => {
  const { antesDeEnviar } = crearLimpiador();
  assert.equal(antesDeEnviar({}, { originalException: { name: 'ErrorApi' } }), null);
  const muchas = Array.from({ length: MAX_MIGAS + 10 }, (_, i) => ({ category: 'app', message: String(i) }));
  const evento = antesDeEnviar({ breadcrumbs: { values: muchas } });
  assert.equal(evento.breadcrumbs.values.length, MAX_MIGAS);
  assert.equal(evento.breadcrumbs.values.at(-1).message, String(MAX_MIGAS + 9));
  // Mensaje como objeto (captureMessage con parámetros).
  assert.deepEqual(antesDeEnviar({ message: { message: 'Hola ana@ejemplo.es', params: ['x'] } }).message, { formatted: 'Hola [email]' });
});
