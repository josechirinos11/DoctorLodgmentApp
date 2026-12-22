// Pruebas de la pestaña Congresos (F4.09, `npm test`): mismos criterios que la web
// (src/logica/eventos.js) sobre GET /events y GET /events/attending.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { fijarIdioma } from '../src/i18n/index.ts';

import {
  BUSQUEDA_EVENTOS_INICIAL, consultaEventos, cuantosFiltrosEventos, diaDe, elegirDiaEventos, especialidadesEvento, fechaEvento,
  hayFiltrosEventos, hoyUTC, lugarEvento, mensajeErrorEventos, momentoEvento, puntoSede, puntosEventos, textoAsistentes,
  textoBuscable, textoFechasEvento, textoRangoEventos, textoSinUbicacionEventos, textoTotalBusqueda, textoTotalEventos, textoVacioEventos,
  validarBusquedaEventos,
} from '../src/utils/eventos.ts';

const busqueda = (cambios = {}) => ({ ...BUSQUEDA_EVENTOS_INICIAL, ...cambios });

test('consultaEventos: sin vacíos, listas con comas y página', () => {
  assert.deepEqual(consultaEventos(busqueda()), {});
  assert.deepEqual(
    consultaEventos(busqueda({
      q: '  cardio   madrid ',
      country: ' España ',
      from: '2027-01-10',
      to: '2027-01-20',
      specialty: ['cardiology', 'neurology'],
      languages: ['es', 'en'],
      type: ['congreso', 'curso'],
      modality: ['presencial'],
    }), 3),
    {
      q: 'cardio madrid', country: 'España', from: '2027-01-10', to: '2027-01-20', specialty: 'cardiology,neurology', languages: 'es,en',
      type: 'congreso,curso', modality: 'presencial', page: 3,
    },
  );
  // Ciudad escrita a mano.
  assert.deepEqual(consultaEventos(busqueda({ donde: { modo: 'ciudad', city: ' Sevilla ' } })), { city: 'Sevilla' });
  // Solo «desde» o solo «hasta».
  assert.deepEqual(consultaEventos(busqueda({ from: '2027-01-10' })), { from: '2027-01-10' });
  assert.deepEqual(consultaEventos(busqueda({ to: '2027-01-10' })), { to: '2027-01-10' });
  // Fechas mal escritas no se envían.
  assert.deepEqual(consultaEventos(busqueda({ from: '2027-02-30' })), {});
});

test('consultaEventos: la zona del mapa no se mezcla con ciudad ni país', () => {
  const zona = { modo: 'zona', bbox: '-3.9,40.3,-3.5,40.6', etiqueta: 'Madrid' };
  assert.deepEqual(consultaEventos(busqueda({ donde: zona })), { bbox: '-3.9,40.3,-3.5,40.6' });
  assert.deepEqual(consultaEventos(busqueda({ donde: zona, country: 'España' })), { country: 'España' });
});

test('validarBusquedaEventos: lo que la API rechazaría', () => {
  assert.equal(validarBusquedaEventos(busqueda()), null);
  assert.match(validarBusquedaEventos(busqueda({ q: 'a' })), /al menos 2/);
  assert.match(validarBusquedaEventos(busqueda({ q: 'x'.repeat(101) })), /como mucho 100/);
  assert.match(validarBusquedaEventos(busqueda({ from: '2027-13-01' })), /desde/);
  assert.match(validarBusquedaEventos(busqueda({ from: '2027-01-10', to: '2027-01-09' })), /anterior/);
  assert.equal(validarBusquedaEventos(busqueda({ from: '2027-01-10', to: '2027-01-10' })), null);
  assert.equal(textoBuscable(''), true);
  assert.equal(textoBuscable(' a '), false);
  assert.equal(textoBuscable('ab'), true);
});

test('contadores de filtros y textos de la lista', () => {
  assert.equal(cuantosFiltrosEventos(busqueda()), 0);
  assert.equal(cuantosFiltrosEventos(busqueda({ country: 'Portugal', specialty: ['a', 'b'], type: ['curso'] })), 4);
  assert.equal(hayFiltrosEventos(busqueda()), false);
  assert.equal(hayFiltrosEventos(busqueda({ q: 'congreso' })), true);
  assert.equal(textoTotalEventos(1), '1 evento');
  assert.equal(textoTotalEventos(11), '11 eventos');
  assert.equal(textoTotalBusqueda(1, true), '1 evento próximo o en curso');
  assert.equal(textoTotalBusqueda(3, true), '3 eventos próximos o en curso');
  assert.equal(textoTotalBusqueda(3, false), '3 eventos');
  assert.match(textoVacioEventos(busqueda()).titulo, /próximos/);
  assert.match(textoVacioEventos(busqueda({ q: 'zz' })).texto, /otras fechas/);
  assert.match(textoVacioEventos(busqueda({ donde: { modo: 'zona', bbox: '1,1,2,2', etiqueta: 'x' } })).texto, /mapa/);
});

test('fechas de los eventos: días UTC, último día incluido', () => {
  assert.equal(diaDe('2026-12-18T00:00:00.000Z'), '2026-12-18');
  assert.equal(diaDe('nada'), '');
  assert.equal(fechaEvento('2026-12-18T00:00:00.000Z'), '18 dic 2026');
  assert.equal(textoFechasEvento({ startDate: '2026-12-18T00:00:00.000Z', endDate: '2026-12-18T00:00:00.000Z' }), '18 dic 2026');
  assert.equal(textoFechasEvento({ startDate: '2027-01-25T00:00:00.000Z', endDate: '2027-01-27T00:00:00.000Z' }), '25–27 ene 2027');
  assert.equal(textoFechasEvento({ startDate: '2027-01-30T00:00:00.000Z', endDate: '2027-02-02T00:00:00.000Z' }), '30 ene – 2 feb 2027');
  assert.equal(textoFechasEvento({ startDate: '2026-12-30T00:00:00.000Z', endDate: '2027-01-02T00:00:00.000Z' }), '30 dic 2026 – 2 ene 2027');
  assert.equal(textoFechasEvento({}), '');
  const e = { startDate: '2026-12-10T00:00:00.000Z', endDate: '2026-12-12T00:00:00.000Z' };
  assert.equal(momentoEvento(e, '2026-12-09'), 'proximo');
  assert.equal(momentoEvento(e, '2026-12-10'), 'en_curso');
  assert.equal(momentoEvento(e, '2026-12-12'), 'en_curso');
  assert.equal(momentoEvento(e, '2026-12-13'), 'terminado');
  assert.equal(hoyUTC(new Date('2026-12-11T23:30:00Z')), '2026-12-11');
});

test('lugar, asistentes y especialidades como la web', () => {
  assert.equal(lugarEvento({ city: 'Madrid', country: 'España', modality: 'presencial' }), 'Madrid, España');
  assert.equal(lugarEvento({ city: 'Madrid', country: 'España', modality: 'online' }), 'Online');
  assert.equal(lugarEvento({ city: 'Lisboa', country: 'Portugal', modality: 'hibrida' }), 'Lisboa, Portugal · también online');
  assert.equal(lugarEvento({ city: '', country: '', modality: 'hibrida' }), 'Híbrido');
  assert.equal(textoAsistentes(0), 'Nadie apuntado todavía');
  assert.equal(textoAsistentes(undefined), 'Nadie apuntado todavía');
  assert.equal(textoAsistentes(1), '1 asistente');
  assert.equal(textoAsistentes(4), '4 asistentes');
  const catalogo = [{ code: 'cardiology', name: { es: 'Cardiología', en: 'Cardiology' } }];
  assert.deepEqual(especialidadesEvento({ specialties: ['cardiology', 'otra'] }, catalogo), ['Cardiología', 'otra']);
  assert.deepEqual(especialidadesEvento({ specialties: ['cardiology'] }, null), ['cardiology']);
  assert.deepEqual(especialidadesEvento({}, catalogo), []);
});

test('mapa: la sede exacta de los eventos con posición (los online no)', () => {
  const madrid = { _id: 'a', title: 'Congreso', modality: 'presencial', location: { type: 'Point', coordinates: [-3.6, 40.46] } };
  assert.deepEqual(puntoSede(madrid), { lat: 40.46, lng: -3.6 });
  assert.equal(puntoSede({ ...madrid, modality: 'online' }), null);
  assert.equal(puntoSede({ modality: 'presencial', location: { type: 'Point', coordinates: [200, 10] } }), null);
  assert.deepEqual(puntosEventos([madrid, { _id: 'b', title: '', modality: 'online' }, { ...madrid, _id: 'c', title: '' }]), [
    { id: 'a', titulo: 'Congreso', lat: 40.46, lng: -3.6 },
    { id: 'c', titulo: 'Evento', lat: 40.46, lng: -3.6 },
  ]);
  assert.equal(textoSinUbicacionEventos(0), '');
  assert.match(textoSinUbicacionEventos(1), /^1 evento /);
  assert.match(textoSinUbicacionEventos(2), /^2 eventos /);
});

test('errores de GET /events por code', () => {
  assert.match(mensajeErrorEventos({ code: 'FILTRO_INVALIDO', message: 'x' }), /filtro/);
  assert.match(mensajeErrorEventos({ code: 'FECHAS_INVALIDAS' }), /fechas/);
  assert.equal(mensajeErrorEventos({ code: 'OTRO', message: 'Texto de la API' }), 'Texto de la API');
  assert.equal(mensajeErrorEventos({}), 'No se pudieron cargar los eventos.');
  assert.equal(mensajeErrorEventos({}, 'Por defecto'), 'Por defecto');
  assert.equal(mensajeErrorEventos(null), '');
});

test('filtro de fechas: rango con los dos días incluidos y solo «desde»', () => {
  assert.deepEqual(elegirDiaEventos({ from: '', to: '' }, '2027-01-10'), { from: '2027-01-10', to: '' });
  assert.deepEqual(elegirDiaEventos({ from: '2027-01-10', to: '' }, '2027-01-10'), { from: '2027-01-10', to: '2027-01-10' });
  assert.deepEqual(elegirDiaEventos({ from: '2027-01-10', to: '' }, '2027-01-12'), { from: '2027-01-10', to: '2027-01-12' });
  assert.deepEqual(elegirDiaEventos({ from: '2027-01-10', to: '' }, '2027-01-08'), { from: '2027-01-08', to: '' });
  assert.deepEqual(elegirDiaEventos({ from: '2027-01-10', to: '2027-01-12' }, '2027-01-11'), { from: '2027-01-11', to: '' });
  assert.equal(textoRangoEventos('', ''), '');
  assert.equal(textoRangoEventos('2027-01-10', ''), 'Desde el 10 ene');
  assert.equal(textoRangoEventos('', '2027-01-10'), 'Hasta el 10 ene');
  assert.equal(textoRangoEventos('2027-01-10', '2027-01-10'), '10 ene');
  assert.equal(textoRangoEventos('2027-01-10', '2027-02-02'), '10 ene – 2 feb');
});

// ── Detalle del evento (F4.10) ────────────────────────────────────────────────────────────────
import * as det from '../src/utils/eventos.ts';

const ev = (c = {}) => ({
  _id: 'e1', title: 'Congreso', type: 'congreso', status: 'publicado', modality: 'presencial',
  startDate: '2027-03-10T00:00:00.000Z', endDate: '2027-03-12T00:00:00.000Z',
  location: { type: 'Point', coordinates: [-3.6, 40.46] }, ...c,
});
const verificado = { isActive: true, emailVerifiedAt: '2026-01-01' };

test('admiteAsistencia, buscaAlojamientos y motivoSinAsistencia', () => {
  assert.equal(det.admiteAsistencia(ev(), '2027-03-01'), true);
  assert.equal(det.admiteAsistencia(ev(), '2027-03-12'), true); // en curso
  assert.equal(det.admiteAsistencia(ev(), '2027-03-13'), false);
  assert.equal(det.admiteAsistencia(ev({ status: 'cancelado' }), '2027-03-01'), false);
  assert.equal(det.buscaAlojamientos(ev(), '2027-03-01'), true);
  assert.equal(det.buscaAlojamientos(ev({ modality: 'online' }), '2027-03-01'), false);
  assert.equal(det.buscaAlojamientos(ev({ location: null }), '2027-03-01'), false);
  assert.equal(det.motivoSinAsistencia(ev(), verificado, '2027-03-01'), null);
  assert.match(det.motivoSinAsistencia(ev({ status: 'cancelado' }), verificado, '2027-03-01'), /cancelado/);
  assert.match(det.motivoSinAsistencia(ev(), verificado, '2027-04-01'), /terminado/);
  assert.match(det.motivoSinAsistencia(ev(), { isActive: true, emailVerifiedAt: null }, '2027-03-01'), /email/);
  assert.match(det.motivoSinAsistencia(ev(), { isActive: false }, '2027-03-01'), /título/);
  assert.equal(det.puedeVerAsistentes({ isActive: true }), true);
  assert.equal(det.puedeVerAsistentes({ role: 'admin' }), true);
  assert.equal(det.puedeVerAsistentes({ isActive: false }), false);
  assert.equal(det.puedeVerAsistentes(null), false);
});

test('fechasEstanciaEvento y coincideConEvento (misma regla que la API)', () => {
  assert.deepEqual(det.fechasEstanciaEvento(ev(), '2027-03-01'), { checkIn: '2027-03-10', checkOut: '2027-03-13' });
  assert.deepEqual(det.fechasEstanciaEvento(ev(), '2027-03-11'), { checkIn: '2027-03-11', checkOut: '2027-03-13' });
  assert.equal(det.fechasEstanciaEvento(ev(), '2027-03-13'), null);
  assert.equal(det.fechasEstanciaEvento(ev({ endDate: '2027-05-30T00:00:00.000Z' }), '2027-03-01'), null);
  assert.equal(det.coincideConEvento({ checkIn: '2027-03-09', checkOut: '2027-03-10' }, ev()), true); // víspera
  assert.equal(det.coincideConEvento({ checkIn: '2027-03-12', checkOut: '2027-03-14' }, ev()), true);
  assert.equal(det.coincideConEvento({ checkIn: '2027-03-13', checkOut: '2027-03-15' }, ev()), false);
  assert.equal(det.coincideConEvento({ checkIn: '', checkOut: '' }, ev()), false);
  assert.equal(det.avisoFechasEvento({ checkIn: '2027-03-10', checkOut: '2027-03-11' }, ev()), null);
  assert.match(det.avisoFechasEvento({ checkIn: '2027-04-01', checkOut: '2027-04-03' }, ev()), /no coinciden con «Congreso» \(10–12 mar 2027\)/);
});

test('vincular una estancia: idEvento, motivoSinVincular y motivoDeEvento', () => {
  assert.equal(det.idEvento('64b7f0c2a1b2c3d4e5f60718'), '64b7f0c2a1b2c3d4e5f60718');
  assert.equal(det.idEvento(['64b7f0c2a1b2c3d4e5f60718']), '64b7f0c2a1b2c3d4e5f60718');
  assert.equal(det.idEvento('nada'), '');
  assert.equal(det.idEvento(undefined), '');
  assert.equal(det.motivoSinVincular(ev()), null);
  assert.match(det.motivoSinVincular(ev({ status: 'cancelado' })), /cancelado/);
  assert.match(det.motivoSinVincular(ev({ status: 'pendiente' })), /no está publicado/);
  assert.match(det.motivoSinVincular(ev({ modality: 'online' })), /online/);
  assert.match(det.motivoSinVincular(null), /ya no está disponible/);
  assert.equal(det.motivoDeEvento(ev({ type: 'taller' })), 'curso');
  assert.equal(det.motivoDeEvento(ev({ type: 'jornada' })), 'congreso');
});

test('alojamientos cerca: consulta, distancia y textos', () => {
  assert.deepEqual(det.consultaAlojamientosEvento(det.BUSQUEDA_CERCA_INICIAL), { radius: '10' });
  assert.deepEqual(det.consultaAlojamientosEvento({ radius: 25, guests: 2, sort: 'recientes' }, 3), { radius: '25', guests: '2', sort: 'recientes', page: '3' });
  assert.deepEqual(det.consultaAlojamientosEvento({ radius: 7, guests: 11 }), { radius: '10' });
  assert.equal(det.textoDistanciaSede(0.05), 'A menos de 100 m de la sede');
  assert.equal(det.textoDistanciaSede(0.43), 'A unos 400 m de la sede');
  assert.equal(det.textoDistanciaSede(1.26), 'A 1,3 km de la sede');
  assert.equal(det.textoDistanciaSede(undefined), '');
  assert.match(det.textoAlojamientosCerca({ from: '2027-03-10', to: '2027-03-13', radiusKm: 10 }), /^Libres del 10 mar 2027 al 13 mar 2027 .* 10 km/);
  assert.match(det.textoAlojamientosCerca({ from: null, to: null, radiusKm: 5 }), /más de 30 noches/);
  assert.equal(det.textoTotalAlojamientos(1), '1 alojamiento');
  assert.equal(det.textoTotalAlojamientos(0), '0 alojamientos');
});

test('asistentes, sede, web y evento de la estancia', () => {
  const cat = [{ code: 'cardiology', name: { es: 'Cardiología' } }];
  assert.equal(det.lugarAsistente({ specialties: ['cardiology'], city: 'Madrid', country: 'España' }, cat), 'Cardiología · Madrid, España');
  assert.equal(det.lugarAsistente({}, cat), '');
  assert.equal(det.textoSede({ venue: ' IFEMA ', address: 'Av. del Partenón 5' }), 'IFEMA · Av. del Partenón 5');
  assert.equal(det.webDelEvento({ website: 'https://congreso.example' }), 'https://congreso.example');
  assert.equal(det.webDelEvento({ website: 'http://congreso.example' }), '');
  assert.deepEqual(det.resumenEventoEstancia({ ...ev({ status: 'cancelado' }), city: 'Madrid', country: 'España' }), {
    id: 'e1', titulo: 'Congreso', fechas: '10–12 mar 2027', lugar: 'Madrid, España', cancelado: true,
  });
  assert.equal(det.resumenEventoEstancia(null), null);
});

test('mensajes de error del detalle', () => {
  assert.match(det.mensajeErrorAsistencia({ code: 'EVENTO_TERMINADO' }), /terminado/);
  assert.equal(det.mensajeErrorAsistencia({ message: 'Otro' }), 'Otro');
  assert.equal(det.mensajeErrorAsistencia({}), 'No se pudo guardar tu asistencia.');
  assert.match(det.mensajeErrorAsistentes({ code: 'NO_VERIFICADO' }), /título verificado/);
  assert.match(det.mensajeErrorAlojamientosEvento({ code: 'EVENTO_SIN_UBICACION' }), /sede/);
  assert.match(det.mensajeErrorSolicitudEvento({ code: 'FECHAS_NO_COINCIDEN_EVENTO' }), /no coinciden/);
  assert.equal(det.mensajeErrorSolicitudEvento({ code: 'FECHAS_NO_DISPONIBLES' }), null);
  assert.equal(det.esErrorDelEvento({ status: 404, code: 'EVENTO_NO_ENCONTRADO' }), true);
  assert.equal(det.esErrorDelEvento(null), false);
});

// ── Proponer eventos (F4.11): mismos criterios que la web (F4.08) y la API (F4.02) ──────────────

const formOk = (cambios = {}) => ({
  ...det.aFormularioEvento(null),
  title: 'Congreso de Cardiología', startDate: '2027-01-25', endDate: '2027-01-27', city: 'Madrid', country: 'España',
  ...cambios,
});

test('aFormularioEvento y datosEvento: ida y vuelta, online sin sede y punto', () => {
  const evento = {
    _id: 'e1', title: 'Jornada', description: 'x', type: 'jornada', modality: 'presencial', startDate: '2027-01-25T00:00:00.000Z',
    endDate: '2027-01-27T00:00:00.000Z', venue: 'IFEMA', address: 'Av. Partenón 5', city: 'Madrid', country: 'España',
    website: 'https://a.es', organizer: 'SEC', specialties: ['cardiology'], languages: ['es'], location: { type: 'Point', coordinates: [-3.6, 40.4] },
  };
  const f = det.aFormularioEvento(evento);
  assert.equal(f.startDate, '2027-01-25');
  assert.equal(f.endDate, '2027-01-27');
  assert.deepEqual(f.location, { lat: 40.4, lng: -3.6 });
  assert.equal(det.hayCambiosEvento(f, evento), false);
  assert.equal(det.hayCambiosEvento({ ...f, title: 'Otra' }, evento), true);
  assert.equal(det.hayCambiosEvento({ ...f, location: null }, evento), true);
  // Punto quitado de uno guardado → null; nuevo sin punto → sin location.
  assert.equal(det.datosEvento({ ...f, location: null }, f.location).location, null);
  assert.equal('location' in det.datosEvento(formOk()), false);
  assert.deepEqual(det.datosEvento(formOk({ location: { lat: 1, lng: 2 } })).location, { lat: 1, lng: 2 });
  const online = det.datosEvento({ ...f, modality: 'online' }, f.location);
  assert.equal(online.city, '');
  assert.equal(online.venue, '');
  assert.equal('location' in online, false);
  assert.equal(det.datosEvento(formOk({ city: '  Las   Palmas ' })).city, 'Las Palmas');
});

test('validarEvento: reglas de POST/PUT /events', () => {
  assert.equal(det.validarEvento(formOk(), { hoy: '2026-12-11' }), null);
  assert.match(det.validarEvento(formOk({ title: 'ab' })), /título/);
  assert.match(det.validarEvento(formOk({ endDate: '' })), /primer y el último/);
  assert.match(det.validarEvento(formOk({ endDate: '2027-01-24' })), /anterior/);
  assert.match(det.validarEvento(formOk({ startDate: '2027-01-01', endDate: '2027-03-02' })), /60 días/);
  assert.equal(det.validarEvento(formOk({ startDate: '2027-01-01', endDate: '2027-03-01' })), null); // 60 días justos
  assert.match(det.validarEvento(formOk({ startDate: '2026-12-01', endDate: '2026-12-02' }), { hoy: '2026-12-11' }), /terminado/);
  // Editando sin cambiar las fechas no se exige que no haya terminado.
  const pasado = formOk({ startDate: '2026-12-01', endDate: '2026-12-02' });
  assert.equal(det.validarEvento(pasado, { hoy: '2026-12-11', original: pasado }), null);
  assert.match(det.validarEvento(formOk({ city: '' })), /ciudad y el país/);
  assert.equal(det.validarEvento(formOk({ modality: 'online', city: '', country: '' })), null);
  assert.match(det.validarEvento(formOk({ website: 'http://a.es' })), /https/);
  assert.match(det.validarEvento(formOk({ website: 'https://' })), /https/);
  assert.equal(det.validarEvento(formOk({ website: 'https://congreso.es/2027?x=1' })), null);
  assert.match(det.validarEvento(formOk({ specialties: Array.from({ length: 11 }, (_, i) => 'e' + i) })), /10 especialidades/);
  assert.match(det.validarEvento(formOk({ languages: ['español'] })), /idioma/);
  assert.match(det.validarEvento(formOk({ location: { lat: 100, lng: 0 } })), /posición/);
  assert.match(det.validarEvento(formOk({ venue: 'x'.repeat(201) })), /La sede admite/);
});

test('fechas del formulario: días incluidos y resumen', () => {
  assert.equal(det.diasEvento('2027-01-25', '2027-01-25'), 1);
  assert.equal(det.diasEvento('2027-01-25', '2027-01-27'), 3);
  assert.equal(det.textoDiasEvento('', ''), '');
  assert.equal(det.textoDiasEvento('2027-01-25', ''), '25 ene 2027 · 1 día');
  assert.equal(det.textoDiasEvento('2027-01-25', '2027-01-27'), '25–27 ene 2027 · 3 días');
});

test('cambiosPorLugar y notaUbicacionEvento', () => {
  assert.deepEqual(det.cambiosPorLugar({ venue: '', country: '' }, { name: 'Kursaal', country: 'España' }), { venue: 'Kursaal', country: 'España' });
  assert.deepEqual(det.cambiosPorLugar({ venue: 'Mío', country: 'Francia' }, { name: 'Kursaal', country: 'España' }), {});
  assert.deepEqual(det.cambiosPorLugar({ venue: '', country: '' }, null), {});
  assert.match(det.notaUbicacionEvento({ punto: { lat: 1, lng: 1 }, guardada: null, nuevo: true }), /pública/);
  assert.match(det.notaUbicacionEvento({ punto: null, guardada: null, nuevo: true }), /intentará situar/);
  assert.match(det.notaUbicacionEvento({ punto: null, guardada: { lat: 1, lng: 1 }, nuevo: false }), /quitado/);
});

test('permisos: proponer, editar y retirar', () => {
  const medico = { _id: 'u1', role: 'user', isActive: true, emailVerifiedAt: '2026-01-01' };
  assert.equal(det.motivoSinProponer(medico), null);
  assert.match(det.motivoSinProponer({ ...medico, emailVerifiedAt: null }), /email/);
  assert.match(det.motivoSinProponer({ ...medico, isActive: false }), /título/);
  assert.equal(det.motivoSinProponer({ role: 'admin', isActive: false }), null);
  const mio = (status) => ({ createdBy: 'u1', status });
  assert.equal(det.puedeEditarEvento(mio('pendiente'), medico), true);
  assert.equal(det.puedeEditarEvento(mio('rechazado'), medico), false);
  assert.equal(det.puedeEditarEvento({ createdBy: 'otro', status: 'pendiente' }, medico), false);
  assert.equal(det.puedeRetirarEvento(mio('rechazado'), medico), true);
  assert.equal(det.puedeRetirarEvento(mio('publicado'), medico), false);
  assert.equal(det.puedeEditarEvento({ createdBy: 'otro', status: 'publicado' }, { _id: 'a', role: 'admin' }), true);
  assert.equal(det.puedeEditarEvento({ status: 'retirado' }, { _id: 'a', role: 'admin' }), false);
});

test('Mis propuestas: explicación, textos y errores', () => {
  assert.match(det.explicacionPropuesta({ status: 'pendiente' }), /Pendiente de revisión/);
  assert.equal(det.explicacionPropuesta({ status: 'rechazado', rejectionReason: ' Duplicado ' }), 'No se ha publicado. Motivo: Duplicado');
  assert.equal(det.explicacionPropuesta({ status: 'cancelado' }), 'Cancelado.');
  assert.equal(det.textoPropuestas(1), '1 propuesta');
  assert.equal(det.textoPropuestas(3), '3 propuestas');
  assert.deepEqual(det.ESTADOS_MIOS.map((e) => e.valor), ['', 'pendiente', 'publicado', 'rechazado', 'cancelado']);
  assert.match(det.mensajeErrorPropuesta({ code: 'DEMASIADAS_PROPUESTAS' }), /24 horas/);
  assert.equal(det.mensajeErrorPropuesta({ code: 'EVENTO_INVALIDO', message: 'Falta la ciudad' }), 'Revisa el evento: Falta la ciudad');
  assert.match(det.mensajeErrorPropuesta({ code: 'EVENTO_NO_EDITABLE' }), /pendientes/);
  assert.equal(det.mensajeErrorPropuesta({ message: 'Otro' }), 'Otro');
  assert.equal(det.debeRecargarPropuesta({ status: 409 }), true);
  assert.equal(det.debeRecargarPropuesta({ status: 400 }), false);
});

// Idiomas (F9.11): mismos textos en inglés (fechas sin Intl, plurales, constantes que siguen al idioma).

test('en inglés: fechas, plurales, distancias, estados y errores', (t) => {
  fijarIdioma('en');
  t.after(() => fijarIdioma('es'));
  assert.equal(det.textoFechasEvento({ startDate: '2027-01-30T00:00:00.000Z', endDate: '2027-02-02T00:00:00.000Z' }), '30 Jan – 2 Feb 2027');
  assert.equal(det.textoRangoEventos('2027-01-10', ''), 'From 10 Jan');
  assert.equal(det.textoAsistentes(1), '1 attendee');
  assert.equal(det.textoAsistentes(3), '3 attendees');
  assert.equal(det.textoAsistentes(0), 'Nobody signed up yet');
  assert.equal(det.textoDistanciaSede(1.26), '1.3 km from the venue');
  assert.equal(det.textoDiasEvento('2026-12-05', '2026-12-07'), '5–7 Dec 2026 · 3 days');
  assert.equal(det.TEXTO_TIPO_EVENTO.jornada, 'Meeting');
  assert.deepEqual(det.ESTADOS_MIOS.map((e) => e.texto), ['All', 'Pending', 'Published', 'Rejected', 'Cancelled']);
  assert.equal(det.lugarEvento({ city: 'Madrid', country: 'España', modality: 'hibrida' }), 'Madrid, España · also online');
  assert.equal(det.mensajeErrorEventos({}), 'The events could not be loaded.');
  assert.equal(det.validarEvento({ ...det.EVENTO_NUEVO, title: 'ab' }), 'Enter a title of at least 3 characters.');
  assert.deepEqual(
    det.especialidadesEvento({ specialties: ['cardiology'] }, [{ code: 'cardiology', name: { es: 'Cardiología', en: 'Cardiology' } }]),
    ['Cardiology'],
  );
  // De vuelta en español, las constantes vuelven a su texto.
  fijarIdioma('es');
  assert.equal(det.TEXTO_TIPO_EVENTO.jornada, 'Jornada');
});
