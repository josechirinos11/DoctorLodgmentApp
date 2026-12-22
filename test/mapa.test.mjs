// Pruebas del mapa de búsqueda de la app (F2.09, `npm test`): mismos criterios que la web
// (src/logica/mapa.js) y la página del WebView (paginaMapa).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { fijarIdioma } from '../src/i18n/index.ts';

import { jsonEnScript, paginaMapa } from '../src/components/mapa/paginaMapa.ts';
import {
  ATRIBUCION_OSM, bboxDeLimites, bboxDeLugar, bboxDeZona, configTeselas, consultaLugar, geocodificacionNoDisponible, leerBbox,
  leerMensajeMapa, mensajeErrorLugar, posicion, puntosDe, RADIO_ZONA_M, TESELAS_OSM, textoSinUbicacion, VISTA_INICIAL, ZOOM_ZONAS,
  ZOOM_CHINCHETA,
} from '../src/utils/mapa.ts';

const SEPARADOR = String.fromCharCode(0x2028);

test('posicion y puntosDe: solo coordenadas válidas ([lng, lat])', () => {
  assert.deepEqual(posicion({ location: { type: 'Point', coordinates: [-3.7, 40.4] } }), { lat: 40.4, lng: -3.7 });
  assert.equal(posicion({ location: null }), null);
  assert.equal(posicion({}), null);
  assert.equal(posicion({ location: { type: 'Point', coordinates: [200, 40] } }), null);
  const puntos = puntosDe([
    { _id: 'a', title: 'Piso', location: { type: 'Point', coordinates: [2.17, 41.38] } },
    { _id: 'b', title: 'Sin sitio' },
    { _id: 'c', title: '', location: { type: 'Point', coordinates: [-3.7, 40.4] } },
  ]);
  assert.deepEqual(puntos, [
    { id: 'a', titulo: 'Piso', lat: 41.38, lng: 2.17 },
    { id: 'c', titulo: 'Alojamiento', lat: 40.4, lng: -3.7 },
  ]);
  assert.equal(textoSinUbicacion(0), '');
  assert.match(textoSinUbicacion(1), /^1 alojamiento/);
  assert.match(textoSinUbicacion(3), /^3 alojamientos/);
});

test('bbox: bordes del mapa, antimeridiano y lectura', () => {
  assert.equal(bboxDeLimites({ oeste: -3.9, sur: 40.3, este: -3.5, norte: 40.6 }), '-3.9,40.3,-3.5,40.6');
  assert.equal(bboxDeLimites({ oeste: 170, sur: -10, este: 190, norte: 10 }), '170,-10,-170,10');
  assert.equal(bboxDeLimites({ oeste: -200, sur: -10, este: 200, norte: 10 }), '-180,-10,180,10');
  assert.equal(bboxDeLimites({ oeste: 1, sur: 5, este: 2, norte: 5 }), null);
  assert.deepEqual(leerBbox('-3.9,40.3,-3.5,40.6'), [-3.9, 40.3, -3.5, 40.6]);
  assert.equal(leerBbox('1,2,3'), null);
  assert.equal(leerBbox('1,50,3,40'), null);
  assert.equal(leerBbox(''), null);
});

test('bboxDeLugar: el del lugar o ~5 km alrededor', () => {
  assert.equal(bboxDeLugar({ lat: 40.4, lng: -3.7, bbox: [-3.89, 40.31, -3.52, 40.64] }), '-3.89,40.31,-3.52,40.64');
  const alrededor = leerBbox(bboxDeLugar({ lat: 40.4, lng: -3.7, bbox: null }));
  assert.ok(alrededor[1] < 40.4 && alrededor[3] > 40.4 && alrededor[0] < -3.7 && alrededor[2] > -3.7);
  assert.equal(bboxDeLugar({ lat: 'x', lng: 1, bbox: null }), null);
});

test('teselas: OSM por defecto, propias solo si son https con {z}/{x}/{y}', () => {
  assert.deepEqual(configTeselas(), { url: TESELAS_OSM, atribucion: ATRIBUCION_OSM, maxZoom: 19 });
  assert.equal(configTeselas({ teselas: 'http://x/{z}/{x}/{y}.png' }).url, TESELAS_OSM);
  assert.equal(configTeselas({ teselas: ' https://t.ejemplo/{z}/{x}/{y}.png?k=1 ' }).url, 'https://t.ejemplo/{z}/{x}/{y}.png?k=1');
  assert.equal(configTeselas({ atribucion: '© Otro' }).atribucion, '© Otro');
  assert.match(ATRIBUCION_OSM, /OpenStreetMap/);
});

test('buscador de lugares: consulta y errores', () => {
  assert.equal(consultaLugar('  ma  '), '');
  assert.equal(consultaLugar('  Hospital   La Paz '), 'Hospital La Paz');
  assert.equal(consultaLugar('x'.repeat(201)), '');
  assert.equal(geocodificacionNoDisponible({ code: 'GEOCODIFICACION_NO_CONFIGURADA' }), true);
  assert.equal(geocodificacionNoDisponible({ code: 'GEOCODIFICACION_OCUPADA' }), false);
  assert.match(mensajeErrorLugar({ code: 'GEOCODIFICACION_OCUPADA' }), /unos segundos/);
  assert.equal(mensajeErrorLugar({ message: 'Fallo' }), 'Fallo');
});

test('leerMensajeMapa descarta lo que no tiene la forma esperada', () => {
  assert.deepEqual(leerMensajeMapa('{"tipo":"listo"}'), { tipo: 'listo' });
  assert.deepEqual(leerMensajeMapa('{"tipo":"movido","bbox":"-3.9,40.3,-3.5,40.6"}'), { tipo: 'movido', bbox: '-3.9,40.3,-3.5,40.6' });
  assert.equal(leerMensajeMapa('{"tipo":"movido","bbox":"nada"}'), null);
  assert.deepEqual(leerMensajeMapa('{"tipo":"seleccion","id":null}'), { tipo: 'seleccion', id: null });
  assert.equal(leerMensajeMapa('{"tipo":"seleccion","id":3}'), null);
  assert.deepEqual(
    leerMensajeMapa('{"tipo":"enlace","url":"https://www.openstreetmap.org/copyright"}'),
    { tipo: 'enlace', url: 'https://www.openstreetmap.org/copyright' },
  );
  assert.equal(leerMensajeMapa('{"tipo":"enlace","url":"javascript:alert(1)"}'), null);
  assert.equal(leerMensajeMapa('no es json'), null);
  assert.equal(leerMensajeMapa(null), null);
});

const opciones = (cambios = {}) => ({
  leafletJs: 'window.L = {};',
  leafletCss: '.leaflet-container{}',
  teselas: configTeselas(),
  radioZonaM: RADIO_ZONA_M,
  zoomZonas: ZOOM_ZONAS,
  vistaInicial: VISTA_INICIAL,
  colores: { relleno: '#8BC34A', borde: '#689F38', bordeActivo: '#212121', tu: '#2196F3' },
  ...cambios,
});

test('paginaMapa: Leaflet dentro, configuración segura y script válido', () => {
  const html = paginaMapa(opciones({ teselas: configTeselas({ atribucion: '</script><b>x</b>' }) }));
  assert.match(html, /^<!DOCTYPE html>/);
  assert.ok(html.includes('window.L = {};'));
  // La configuración no puede cerrar el <script>: solo hay 2 cierres (Leaflet y el nuestro).
  assert.equal(html.match(/<\/script>/g).length, 2);
  // El código de la página se puede compilar (sin errores de sintaxis).
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.equal(scripts.length, 2);
  assert.doesNotThrow(() => new Function(scripts[1]));
  // Una etiqueta de cierre en Leaflet no rompería la página.
  assert.ok(!paginaMapa(opciones({ leafletJs: 'a="</script>"' })).includes('a="</script>"'));
});

test('jsonEnScript escapa < y los separadores de línea', () => {
  const texto = jsonEnScript({ a: '<b>', s: `x${SEPARADOR}y` });
  assert.ok(!texto.includes('<'));
  assert.ok(!texto.includes(SEPARADOR));
  assert.deepEqual(JSON.parse(texto), { a: '<b>', s: `x${SEPARADOR}y` });
});

test('bboxDeZona: rectángulo que contiene el círculo de la zona (detalle, F2.10)', () => {
  const [o, s, e, n] = leerBbox(bboxDeZona({ lat: 40.4168, lng: -3.7038 }, RADIO_ZONA_M));
  assert.ok(o < -3.7038 && e > -3.7038 && s < 40.4168 && n > 40.4168);
  // 650 m × 1,6 ≈ 0,0093° de latitud a cada lado.
  assert.ok(Math.abs(n - 40.4168 - 0.00934) < 0.0002);
  // Más ancho en grados de longitud que de latitud (a 40° N).
  assert.ok(e - o > n - s);
  // Cerca del antimeridiano, el rectángulo lo cruza (oeste > este).
  const [o2, , e2] = leerBbox(bboxDeZona({ lat: 0, lng: 179.999 }, RADIO_ZONA_M));
  assert.ok(o2 > e2);
});

test('paginaMapa: modo fijo y etiqueta escapada', () => {
  const fijo = paginaMapa(opciones({ estatico: true, etiqueta: 'Zona "x" <y>' }));
  assert.ok(fijo.includes('"estatico":true'));
  assert.ok(fijo.includes('aria-label="Zona &quot;x&quot; &lt;y>"'));
  const scripts = [...fijo.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.doesNotThrow(() => new Function(scripts[1]));
  assert.ok(paginaMapa(opciones()).includes('"estatico":false'));
});

test('leerMensajeMapa: punto de la chincheta (F2.12) solo con coordenadas válidas', () => {
  assert.deepEqual(leerMensajeMapa('{"tipo":"punto","lat":37.1,"lng":-5.9}'), { tipo: 'punto', lat: 37.1, lng: -5.9 });
  assert.equal(leerMensajeMapa('{"tipo":"punto","lat":95,"lng":0}'), null);
  assert.equal(leerMensajeMapa('{"tipo":"punto","lat":"37","lng":0}'), null);
  assert.equal(leerMensajeMapa('{"tipo":"punto","lat":37}'), null);
});

test('paginaMapa: modo chincheta (F2.12) con su estilo y script válido', () => {
  const html = paginaMapa(opciones({ chincheta: true, zoomChincheta: ZOOM_CHINCHETA }));
  assert.ok(html.includes('"chincheta":true'));
  assert.ok(html.includes(`"zoomChincheta":${ZOOM_CHINCHETA}`));
  assert.ok(html.includes('.dl-chincheta span'));
  assert.ok(html.includes('background: #8BC34A'));
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.doesNotThrow(() => new Function(scripts[1]));
  assert.ok(paginaMapa(opciones()).includes('"chincheta":false'));
  // Un color raro no entra en el CSS.
  assert.ok(paginaMapa(opciones({ colores: { relleno: 'red;}</style>', borde: '#000', bordeActivo: '#000', tu: '#000' } })).includes('background: #8BC34A'));
});

test('paginaMapa: puntos exactos (F4.09, sede de los eventos) con script válido', () => {
  const html = paginaMapa(opciones({ exactos: true, etiqueta: 'Mapa con la sede de los eventos encontrados' }));
  assert.ok(html.includes('"exactos":true'));
  assert.ok(html.includes('!C.exactos && mapa.getZoom() >= C.zoomZonas'));
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.doesNotThrow(() => new Function(scripts[1]));
  assert.ok(paginaMapa(opciones()).includes('"exactos":false'));
});

test('paginaMapa: chincheta de la sede (F4.10) junto a las zonas, con script válido', () => {
  const html = paginaMapa(opciones());
  assert.ok(html.includes("if (m.sede) { lats.push(m.sede.lat); lngs.push(m.sede.lng); }"));
  assert.ok(html.includes('.dl-sede span'));
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.doesNotThrow(() => new Function(scripts[1]));
});

test('la página del mapa sale en el idioma activo: lang y textos de los controles (F9.11)', (t) => {
  fijarIdioma('en');
  t.after(() => fijarIdioma('es'));
  const html = paginaMapa(opciones({}));
  assert.match(html, /<html lang="en">/);
  assert.ok(html.includes('"acercar":"Zoom in"'));
  assert.ok(html.includes('aria-label="Map of the places to stay found (approximate areas)"'));
  fijarIdioma('es');
  assert.match(paginaMapa(opciones({})), /<html lang="es">[\s\S]*"acercar":"Acercar"/);
});
