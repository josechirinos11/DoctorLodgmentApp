// Pruebas de seguir médicos y del directorio (F5.12), `npm test`: mismos criterios que la web
// (src/logica/seguir.js, F5.08) sobre /profiles y /profiles/:id/follow|followers|following (F5.01).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  conCambiosSeguimiento, conRespuestaSeguir, consultaMedicos, especialidadDeRuta, hayFiltrosMedicos, leerListaSeguimiento,
  lineaMedico, MAX_TEXTO_MEDICOS, mensajeErrorListaSeguimiento, mensajeErrorMedicos, mensajeErrorSeguir, motivoSinSeguir,
  muestraSeguir, textoBotonSeguir, textoListaVacia, textoSeguidores, textoSeguidos, textoTotalMedicos,
} from '../src/utils/seguir.ts';

const errorApi = (status, code, message = 'Mensaje de la API') => ({ name: 'ErrorApi', status, code, message });

test('motivoSinSeguir: sesión, email confirmado y título verificado', () => {
  assert.match(motivoSinSeguir(null), /Inicia sesión/);
  assert.match(motivoSinSeguir({ _id: 'a', isActive: true, emailVerifiedAt: null }), /Confirma tu email/);
  assert.match(motivoSinSeguir({ _id: 'a', isActive: false, emailVerifiedAt: '2026-01-01' }), /título/);
  assert.equal(motivoSinSeguir({ _id: 'a', isActive: true, emailVerifiedAt: '2026-01-01' }), null);
  // Cuenta anterior a la verificación de email (sin el campo): no se bloquea.
  assert.equal(motivoSinSeguir({ _id: 'a', isActive: true }), null);
});

test('muestraSeguir: nunca en el perfil propio; a no verificados solo para dejar de seguir', () => {
  const yo = { _id: 'yo', isActive: true };
  assert.equal(muestraSeguir({ _id: 'yo', isActive: true }, yo), false);
  assert.equal(muestraSeguir({ _id: 'otro', isActive: true }, yo), true);
  assert.equal(muestraSeguir({ _id: 'otro', isActive: false }, yo), false);
  assert.equal(muestraSeguir({ _id: 'otro', isActive: false }, yo, true), true);
  assert.equal(muestraSeguir({ _id: 'otro', isActive: true }, null), false);
  assert.equal(muestraSeguir(null, yo), false);
});

test('conRespuestaSeguir: usa la respuesta y conserva lo que no trae', () => {
  const antes = { following: false, followsYou: true, followersCount: 3, followingCount: 2 };
  assert.deepEqual(conRespuestaSeguir(antes, { following: true, followersCount: 4, followingCount: 2 }), {
    following: true, followsYou: true, followersCount: 4, followingCount: 2,
  });
  assert.deepEqual(conRespuestaSeguir({ following: true }, { following: false, followsYou: false, followersCount: -1 }), {
    following: false, followsYou: false, followersCount: 0, followingCount: 0,
  });
});

test('textos de contadores y del botón', () => {
  assert.equal(textoSeguidores(1), '1 seguidor');
  assert.equal(textoSeguidores(0), '0 seguidores');
  assert.equal(textoSeguidores(undefined), '0 seguidores');
  assert.equal(textoSeguidos(1), '1 seguido');
  assert.equal(textoSeguidos(12), '12 seguidos');
  assert.equal(textoBotonSeguir(true), 'Dejar de seguir');
  assert.equal(textoBotonSeguir(false), 'Seguir');
  assert.equal(textoTotalMedicos(1), '1 médico');
  assert.equal(textoTotalMedicos(25), '25 médicos');
});

test('listas de seguimiento', () => {
  assert.equal(leerListaSeguimiento('siguiendo'), 'siguiendo');
  assert.equal(leerListaSeguimiento('otra'), 'seguidores');
  assert.match(textoListaVacia('siguiendo', true), /Todavía no sigues a nadie/);
  assert.equal(textoListaVacia('siguiendo', false), 'Todavía no sigue a nadie.');
  assert.equal(textoListaVacia('seguidores', true), 'Todavía no te sigue nadie.');
  assert.equal(textoListaVacia('seguidores', false), 'Todavía no le sigue nadie.');
});

test('consultaMedicos: sin vacíos, texto recortado, especialidad válida y página > 1', () => {
  assert.deepEqual(consultaMedicos({ q: '  Ana   García ', specialty: 'cardiology', country: ' España ' }), {
    q: 'Ana García', specialty: 'cardiology', country: 'España',
  });
  assert.deepEqual(consultaMedicos({ q: '', specialty: 'Cardio logía', country: '   ' }), {});
  assert.deepEqual(consultaMedicos({ q: 'x' }, 3), { q: 'x', page: 3 });
  assert.deepEqual(consultaMedicos({}, 1), {});
  assert.equal(consultaMedicos({ q: 'a'.repeat(150) }).q.length, MAX_TEXTO_MEDICOS);
  assert.equal(hayFiltrosMedicos({ q: ' ', specialty: '', country: '' }), false);
  assert.equal(hayFiltrosMedicos({ country: 'Italia' }), true);
});

test('especialidadDeRuta: solo códigos', () => {
  assert.equal(especialidadDeRuta('Cardiology'), 'cardiology');
  assert.equal(especialidadDeRuta(['general_practice', 'x']), 'general_practice');
  assert.equal(especialidadDeRuta('<script>'), '');
  assert.equal(especialidadDeRuta(undefined), '');
});

test('lineaMedico: especialidades con nombre y lugar', () => {
  const nombre = (c) => ({ cardiology: 'Cardiología', neurology: 'Neurología' })[c] ?? c;
  assert.equal(lineaMedico({ specialties: ['cardiology', 'neurology'], city: 'Madrid', country: 'España' }, nombre), 'Cardiología, Neurología · Madrid, España');
  assert.equal(lineaMedico({ specialties: [], city: ' ', country: 'Italia' }, nombre), 'Italia');
  assert.equal(lineaMedico({}, nombre), '');
});

test('conCambiosSeguimiento: aplica solo los cambios que difieren', () => {
  const filas = [{ _id: 'a', following: false }, { _id: 'b', following: true }, { _id: 'c', following: false }];
  const nuevas = conCambiosSeguimiento(filas, { a: true, b: true });
  assert.deepEqual(nuevas.map((f) => f.following), [true, true, false]);
  assert.equal(nuevas[1], filas[1]);
  assert.equal(nuevas[2], filas[2]);
});

test('mensajes de error por código', () => {
  assert.match(mensajeErrorSeguir(errorApi(409, 'PERFIL_NO_VERIFICADO')), /título verificado/);
  assert.match(mensajeErrorSeguir(errorApi(429, 'DEMASIADOS_SEGUIMIENTOS')), /24 horas/);
  assert.match(mensajeErrorSeguir(errorApi(403, 'EMAIL_NO_VERIFICADO')), /Confirma tu email/);
  assert.match(mensajeErrorSeguir(errorApi(403, 'NO_VERIFICADO')), /título de medicina/);
  assert.match(mensajeErrorSeguir(errorApi(404)), /ya no está disponible/);
  assert.match(mensajeErrorSeguir({ status: 429 }), /Demasiadas peticiones/);
  assert.equal(mensajeErrorSeguir(errorApi(500, undefined, 'Error en el servidor.')), 'Error en el servidor.');
  assert.match(mensajeErrorSeguir(new Error('interno')), /No se pudo guardar/);
  assert.match(mensajeErrorListaSeguimiento(errorApi(404)), /no existe/);
  assert.match(mensajeErrorListaSeguimiento(errorApi(400, 'PAGINA_INVALIDA')), /página/);
  assert.equal(mensajeErrorMedicos(null), 'No se pudo hacer la búsqueda.');
});

test('en inglés (F9.11): contadores y botón', async (t) => {
  const { fijarIdioma } = await import('../src/i18n/index.ts');
  fijarIdioma('en');
  t.after(() => fijarIdioma('es'));
  assert.equal(textoSeguidores(1), '1 follower');
  assert.equal(textoSeguidos(4), '4 following');
  assert.equal(textoBotonSeguir(true), 'Unfollow');
  assert.equal(textoTotalMedicos(2), '2 doctors');
});
