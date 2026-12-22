// Pruebas de los enlaces de la web que abre la app (F10.03, `npm test`): ruta de la web → pantalla
// de la app, enlaces que van al navegador, los que no se tocan, el destino pendiente tras el login
// y que app.json declara las mismas rutas (iOS associatedDomains, Android intentFilters).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import {
  CADUCIDAD_DESTINO_MS, crearAntirrebote, crearDestinoPendiente, DOMINIO_ENLACES, ESPERA_REPETIR_MS, PAQUETE_APP, paqueteNavegador,
  resolverEnlace, RUTAS_ENLACES, WEB_ENLACES,
} from '../src/utils/enlaces.ts';

const ID = '64b7f0c2a1b2c3d4e5f60718';
const web = (ruta) => `${WEB_ENLACES}${ruta}`;
const app = (ruta, requiereSesion = true) => ({ tipo: 'app', ruta, requiereSesion });

test('resolverEnlace: cada ruta de la web va a su pantalla de la app', () => {
  assert.deepEqual(resolverEnlace(web(`/alojamientos/${ID}`)), app(`/alojamiento/${ID}`));
  assert.deepEqual(resolverEnlace(web(`/eventos/${ID}`)), app(`/evento/${ID}`));
  assert.deepEqual(resolverEnlace(web(`/medicos/${ID}`)), app(`/medico/${ID}`));
  assert.deepEqual(resolverEnlace(web(`/medicos/${ID}/seguidores`)), app(`/medicos/${ID}/seguidores`));
  assert.deepEqual(resolverEnlace(web(`/medicos/${ID}/siguiendo`)), app(`/medicos/${ID}/siguiendo`));
  assert.deepEqual(resolverEnlace(web(`/grupos/${ID}`)), app(`/grupos/${ID}`));
  assert.deepEqual(resolverEnlace(web(`/grupos/${ID}/miembros`)), app(`/grupos/${ID}/miembros`));
  assert.deepEqual(resolverEnlace(web(`/publicaciones/${ID}`)), app(`/publicacion/${ID}`));
  assert.deepEqual(resolverEnlace(web(`/mensajes/${ID}`)), app(`/mensajes/${ID}`));
  assert.deepEqual(resolverEnlace(web('/notificaciones')), app('/notificaciones'));
});

test('resolverEnlace: crear y editar evento (Android no puede excluirlas) van al formulario de la app', () => {
  assert.deepEqual(resolverEnlace(web('/eventos/nuevo')), app('/mis-eventos/nuevo'));
  assert.deepEqual(resolverEnlace(web(`/eventos/${ID}/editar`)), app(`/mis-eventos/${ID}`));
});

test('resolverEnlace: restablecer y verificar-email no piden sesión y conservan solo el token', () => {
  assert.deepEqual(resolverEnlace(web('/restablecer?token=abc123')), app('/restablecer?token=abc123', false));
  assert.deepEqual(resolverEnlace(web('/verificar-email?token=abc123&utm=x')), app('/verificar-email?token=abc123', false));
  // Sin token: la pantalla explica que falta el código.
  assert.deepEqual(resolverEnlace(web('/restablecer')), app('/restablecer', false));
  // El token se vuelve a codificar y si se repite vale el primero.
  assert.deepEqual(resolverEnlace(web('/restablecer?token=a%2Bb&token=otro')), app('/restablecer?token=a%2Bb', false));
});

test('resolverEnlace: otros parámetros se descartan salvo ?evento= del alojamiento', () => {
  assert.deepEqual(resolverEnlace(web(`/alojamientos/${ID}?evento=${ID}&x=1`)), app(`/alojamiento/${ID}?evento=${ID}`));
  assert.deepEqual(resolverEnlace(web(`/publicaciones/${ID}?comentar=1#c`)), app(`/publicacion/${ID}`));
});

test('resolverEnlace: barra final, mayúsculas en el dominio, puerto y http', () => {
  assert.deepEqual(resolverEnlace(web(`/eventos/${ID}/`)), app(`/evento/${ID}`));
  assert.deepEqual(resolverEnlace(`https://APP.DoctorLodgment.com/medicos/${ID}`), app(`/medico/${ID}`));
  assert.deepEqual(resolverEnlace(`https://${DOMINIO_ENLACES}:443/notificaciones`), app('/notificaciones'));
  assert.deepEqual(resolverEnlace(`http://${DOMINIO_ENLACES}/notificaciones`), app('/notificaciones'));
});

test('resolverEnlace: el id se codifica (nada de saltar a otra ruta)', () => {
  assert.deepEqual(resolverEnlace(web('/alojamientos/a%3Fb')), app('/alojamiento/a%3Fb'));
  assert.deepEqual(resolverEnlace(web('/alojamientos/a%2F..%2Fadmin')), { tipo: 'web', url: web('/alojamientos/a%2F..%2Fadmin') });
  assert.deepEqual(resolverEnlace(web('/alojamientos/%E0%A4%A')), { tipo: 'web', url: web('/alojamientos/%E0%A4%A') });
});

test('resolverEnlace: rutas de la web sin pantalla en la app se abren en el navegador', () => {
  for (const ruta of [`/medicos/${ID}/otra`, `/alojamientos/${ID}/fotos`, `/eventos/${ID}/editar/mas`, '/notificaciones/preferencias', '/perfil', '/admin', '/']) {
    assert.deepEqual(resolverEnlace(web(ruta)), { tipo: 'web', url: web(ruta) }, ruta);
  }
});

test('resolverEnlace: esquema propio, rutas internas y otros dominios no se tocan', () => {
  for (const enlace of [
    `doctorlodgment://medico/${ID}`, 'doctorlodgment://estancias?rol=host', `/alojamiento/${ID}`, '/home',
    `https://doctorlodgment.com/alojamientos/${ID}`, `https://evil.example/${DOMINIO_ENLACES}/alojamientos/${ID}`,
    `https://${DOMINIO_ENLACES}.evil.example/notificaciones`, 'exp+doctorlodgment://expo-development-client/?url=x', '', null, 42,
  ]) {
    assert.deepEqual(resolverEnlace(enlace), { tipo: 'sin-cambios' }, String(enlace));
  }
  // Usuario y contraseña delante del dominio: cuenta el dominio de verdad.
  assert.deepEqual(resolverEnlace(`https://${DOMINIO_ENLACES}@evil.example/notificaciones`), { tipo: 'sin-cambios' });
});

test('crearDestinoPendiente: se usa una vez, caduca y se puede olvidar', () => {
  let ahora = 1_000;
  const destino = crearDestinoPendiente(() => ahora);
  assert.equal(destino.tomar(), null);
  destino.recordar('/evento/1');
  assert.equal(destino.tomar(), '/evento/1');
  assert.equal(destino.tomar(), null);

  destino.recordar('/evento/2');
  ahora += CADUCIDAD_DESTINO_MS + 1;
  assert.equal(destino.tomar(), null);

  destino.recordar('/evento/3');
  destino.olvidar();
  assert.equal(destino.tomar(), null);
});

test('app.json: dominio asociado en iOS y las mismas rutas en los intentFilters de Android', () => {
  const { expo } = JSON.parse(readFileSync(new URL('../app.json', import.meta.url), 'utf8'));
  assert.equal(expo.scheme, 'doctorlodgment'); // el esquema propio se mantiene
  assert.deepEqual(expo.ios.associatedDomains, [`applinks:${DOMINIO_ENLACES}`, `webcredentials:${DOMINIO_ENLACES}`]);

  const filtros = expo.android.intentFilters;
  assert.equal(filtros.length, 1);
  const [filtro] = filtros;
  assert.equal(filtro.action, 'VIEW');
  assert.equal(filtro.autoVerify, true);
  assert.deepEqual([...filtro.category].sort(), ['BROWSABLE', 'DEFAULT']);
  const rutas = filtro.data.map((d) => {
    assert.equal(d.scheme, 'https');
    assert.equal(d.host, DOMINIO_ENLACES);
    return d.pathPrefix ? { ruta: d.pathPrefix, tipo: 'prefijo' } : { ruta: d.path, tipo: 'exacta' };
  });
  assert.deepEqual(rutas, RUTAS_ENLACES);

  // Toda ruta declarada lleva a una pantalla de la app.
  for (const { ruta, tipo } of RUTAS_ENLACES) {
    const ejemplo = tipo === 'prefijo' ? `${ruta}${ID}` : ruta;
    assert.equal(resolverEnlace(web(ejemplo)).tipo, 'app', ejemplo);
  }
});

test('paqueteNavegador: el navegador de Custom Tabs, nunca la propia app (evita el bucle de App Links)', () => {
  assert.equal(paqueteNavegador({ preferredBrowserPackage: 'com.android.chrome', defaultBrowserPackage: 'org.mozilla.firefox', browserPackages: [] }), 'com.android.chrome');
  assert.equal(paqueteNavegador({ preferredBrowserPackage: null, defaultBrowserPackage: 'org.mozilla.firefox', browserPackages: ['com.android.chrome'] }), 'org.mozilla.firefox');
  assert.equal(paqueteNavegador({ preferredBrowserPackage: PAQUETE_APP, browserPackages: [PAQUETE_APP, 'com.android.chrome'] }), 'com.android.chrome');
  assert.equal(paqueteNavegador({ browserPackages: [] }), null);
  assert.equal(paqueteNavegador(null), null);
  const { expo } = JSON.parse(readFileSync(new URL('../app.json', import.meta.url), 'utf8'));
  assert.equal(expo.android.package, PAQUETE_APP);
});

test('crearAntirrebote: el mismo enlace no se abre dos veces seguidas', () => {
  let ahora = 0;
  const puede = crearAntirrebote(() => ahora);
  assert.equal(puede('https://a/1'), true);
  assert.equal(puede('https://a/1'), false);
  assert.equal(puede('https://a/2'), true);
  ahora += ESPERA_REPETIR_MS;
  assert.equal(puede('https://a/2'), true);
});
