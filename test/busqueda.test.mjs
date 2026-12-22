// Pruebas de la búsqueda de alojamientos (F2.09, `npm test`): mismos criterios que la web
// (src/logica/busqueda.js) sobre los parámetros de GET /listings de la API (F2.05).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  alternar, BUSQUEDA_INICIAL, consulta, cuantosFiltros, elegirDia, esDia, hoyLocal, noches, semanasDelMes,
  sumarDias, textoDistancia, textoDonde, textoFechas, textoTotal, textoVacio, unirPaginas, validarBusqueda,
} from '../src/utils/busqueda.ts';

const b = (cambios = {}) => ({ ...BUSQUEDA_INICIAL, ...cambios });

test('consulta: sin filtros no envía nada', () => {
  assert.deepEqual(consulta(BUSQUEDA_INICIAL), {});
  assert.deepEqual(consulta(b({ valoracion: 4 })), { minRating: 4 });
  assert.deepEqual(consulta(b({ valoracion: 7 })), {});
});

test('consulta: listas como "a,b", huéspedes, fechas y página', () => {
  assert.deepEqual(
    consulta(b({ tipos: ['sofa', 'habitacion_privada'], servicios: ['wifi'], guests: 2, from: '2027-01-10', to: '2027-01-12' }), 3),
    { type: 'sofa,habitacion_privada', amenities: 'wifi', guests: 2, from: '2027-01-10', to: '2027-01-12', page: 3 },
  );
  // Una fecha sola no se envía (la validación lo avisa antes).
  assert.deepEqual(consulta(b({ from: '2027-01-10' })), {});
});

test('consulta: ciudad, zona y cerca de mí no se mezclan', () => {
  assert.deepEqual(consulta(b({ donde: { modo: 'ciudad', city: '  Madrid ' } })), { city: 'Madrid' });
  assert.deepEqual(consulta(b({ donde: { modo: 'ciudad', city: '  ' } })), {});
  assert.deepEqual(consulta(b({ donde: { modo: 'zona', bbox: '-3.9,40.3,-3.5,40.6', etiqueta: 'Madrid' } })), { bbox: '-3.9,40.3,-3.5,40.6' });
  assert.deepEqual(
    consulta(b({ donde: { modo: 'cerca', lat: 40.4167123456, lng: -3.7033987654 }, radio: 25 })),
    { lat: 40.41671, lng: -3.7034, radius: 25, sort: 'distancia' },
  );
  assert.equal(consulta(b({ donde: { modo: 'cerca', lat: 1, lng: 2 }, orden: 'recientes', radio: 0 })).sort, 'recientes');
  assert.equal(consulta(b({ donde: { modo: 'cerca', lat: 1, lng: 2 }, radio: 0 })).radius, 10);
  // El orden solo se envía con un punto (la API rechaza distancia sin lat/lng).
  assert.equal(consulta(b({ orden: 'distancia' })).sort, undefined);
});

test('validarBusqueda', () => {
  const hoy = '2027-01-01';
  assert.equal(validarBusqueda(b(), hoy), null);
  assert.match(validarBusqueda(b({ from: '2027-01-05' }), hoy), /llegada y la salida/);
  assert.match(validarBusqueda(b({ from: '2026-12-30', to: '2027-01-03' }), hoy), /pasado/);
  assert.match(validarBusqueda(b({ from: '2027-01-05', to: '2027-01-05' }), hoy), /posterior/);
  assert.match(validarBusqueda(b({ from: '2027-01-05', to: '2027-02-05' }), hoy), /30 noches/);
  assert.equal(validarBusqueda(b({ from: '2027-01-05', to: '2027-02-04' }), hoy), null);
  assert.match(validarBusqueda(b({ from: '2027-02-30', to: '2027-03-02' }), hoy), /no son válidas/);
  assert.match(validarBusqueda(b({ guests: 11 }), hoy), /entre 1 y 10/);
});

test('fechas: días, noches y textos', () => {
  assert.equal(esDia('2028-02-29'), true);
  assert.equal(esDia('2027-02-29'), false);
  assert.equal(esDia('2027-1-01'), false);
  assert.equal(sumarDias('2026-12-31', 1), '2027-01-01');
  assert.equal(noches('2027-03-28', '2027-04-02'), 5); // cambio de hora en España: siguen siendo 5
  assert.equal(hoyLocal(new Date(2027, 0, 9, 23, 59)), '2027-01-09');
  assert.equal(textoFechas('2027-01-10', '2027-01-11'), '10 ene – 11 ene · 1 noche');
  assert.equal(textoFechas('2027-01-10', '2027-01-13'), '10 ene – 13 ene · 3 noches');
  assert.equal(textoFechas('2027-01-10', ''), 'Desde el 10 ene');
  assert.equal(textoFechas('', ''), '');
});

test('elegirDia: llegada, salida y vuelta a empezar', () => {
  let r = { from: '', to: '' };
  r = elegirDia(r, '2027-01-10');
  assert.deepEqual(r, { from: '2027-01-10', to: '' });
  assert.deepEqual(elegirDia(r, '2027-01-08'), { from: '2027-01-08', to: '' });
  assert.deepEqual(elegirDia(r, '2027-01-10'), { from: '2027-01-10', to: '' });
  r = elegirDia(r, '2027-01-12');
  assert.deepEqual(r, { from: '2027-01-10', to: '2027-01-12' });
  assert.deepEqual(elegirDia(r, '2027-01-20'), { from: '2027-01-20', to: '' });
});

test('semanasDelMes empieza en lunes', () => {
  const s = semanasDelMes(2027, 1); // febrero de 2027 empieza en lunes
  assert.equal(s[0][0], '2027-02-01');
  assert.equal(s.length, 4);
  const d = semanasDelMes(2026, 11); // diciembre de 2026 empieza en martes
  assert.deepEqual(d[0].slice(0, 2), [null, '2026-12-01']);
  assert.equal(d.flat().filter(Boolean).length, 31);
  assert.ok(d.every((sem) => sem.length === 7));
});

test('textos y utilidades', () => {
  assert.equal(textoTotal(1), '1 alojamiento');
  assert.equal(textoTotal(0), '0 alojamientos');
  assert.equal(textoDistancia(0.4), 'a menos de 1 km');
  assert.equal(textoDistancia(2.35), 'a unos 2,4 km');
  assert.equal(textoDistancia(undefined), '');
  assert.equal(textoDonde({ modo: 'cerca', lat: 1, lng: 2 }, 25), 'Cerca de ti · 25 km');
  assert.equal(textoDonde({ modo: 'zona', bbox: 'x', etiqueta: '' }, 10), 'Zona del mapa');
  assert.equal(textoDonde({ modo: 'todas' }, 10), '');
  assert.deepEqual(alternar(['a'], 'b'), ['a', 'b']);
  assert.deepEqual(alternar(['a', 'b'], 'a'), ['b']);
  assert.equal(cuantosFiltros(b({ tipos: ['sofa'], servicios: ['wifi', 'cocina'] })), 3);
  assert.equal(cuantosFiltros(b({ tipos: ['sofa'], valoracion: 4 })), 2);
  assert.deepEqual(unirPaginas([{ _id: '1' }, { _id: '2' }], [{ _id: '2' }, { _id: '3' }]).map((a) => a._id), ['1', '2', '3']);
  assert.match(textoVacio(b()), /Todavía no hay/);
  assert.match(textoVacio(b({ donde: { modo: 'zona', bbox: 'x', etiqueta: 'y' } })), /mover el mapa/);
  assert.match(textoVacio(b({ guests: 2 })), /otras fechas/);
});

test('en inglés (F9.11): fechas, plurales, distancia y servicios', async (t) => {
  const { fijarIdioma } = await import('../src/i18n/index.ts');
  const { DIAS_SEMANA, MESES, TEXTO_SERVICIO, textoHuespedesBusqueda } = await import('../src/utils/busqueda.ts');
  fijarIdioma('en');
  t.after(() => fijarIdioma('es'));
  assert.equal(textoFechas('2027-01-10', '2027-01-11'), '10 Jan – 11 Jan · 1 night');
  assert.equal(textoFechas('2027-01-10', '2027-01-13'), '10 Jan – 13 Jan · 3 nights');
  assert.equal(textoFechas('2027-01-10', ''), 'From 10 Jan');
  assert.equal(textoTotal(1), '1 place to stay');
  assert.equal(textoDistancia(2.35), 'about 2.4 km away');
  assert.equal(textoHuespedesBusqueda(2), '2 guests');
  assert.equal(MESES[0], 'January');
  assert.equal(DIAS_SEMANA[2], 'W');
  assert.equal(TEXTO_SERVICIO.cocina, 'Kitchen');
  fijarIdioma('es');
  assert.equal(TEXTO_SERVICIO.cocina, 'Cocina');
  assert.equal(MESES[0], 'enero');
});
