// Pruebas del registro con datos profesionales y del aviso de email (F1.12, `npm test`).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ErrorApi, aErrorApi } from '../src/services/errores.ts';
import {
  MAX_ESPECIALIDADES, MIN_PASSWORD, REGISTRO_VACIO, anadir, datosRegistro, emailPendiente, filtrarEspecialidades,
  mensajeReenvio, nombreEspecialidad, quitar, validarRegistro,
} from '../src/utils/perfil.ts';

const valido = {
  ...REGISTRO_VACIO,
  name: ' Ana ',
  lastName: ' Pérez ',
  email: ' ana@example.com ',
  password: 'secreto1',
  repassword: 'secreto1',
};

test('mismos límites que la web y la API', () => {
  assert.equal(MIN_PASSWORD, 6);
  assert.equal(MAX_ESPECIALIDADES, 3);
});

test('validarRegistro: mismas reglas y orden que la web', () => {
  assert.equal(validarRegistro(valido), null);
  assert.equal(validarRegistro({ ...valido, name: '  ' }), 'Escribe tu nombre y tus apellidos.');
  assert.equal(validarRegistro({ ...valido, lastName: '' }), 'Escribe tu nombre y tus apellidos.');
  assert.equal(validarRegistro({ ...valido, email: '' }), 'Escribe tu correo y tu contraseña.');
  assert.equal(validarRegistro({ ...valido, password: '' }), 'Escribe tu correo y tu contraseña.');
  assert.equal(validarRegistro({ ...valido, email: 'ana@example' }), 'Escribe un correo válido.');
  assert.equal(validarRegistro({ ...valido, password: '12345', repassword: '12345' }), 'La contraseña debe tener al menos 6 caracteres.');
  assert.equal(validarRegistro({ ...valido, repassword: 'otra123' }), 'Las contraseñas no coinciden.');
  assert.equal(validarRegistro({ ...valido, specialties: ['a', 'b', 'c', 'd'] }), 'Elige como mucho 3 especialidades.');
  assert.equal(validarRegistro({ ...valido, specialties: ['a', 'b', 'c'] }), null);
});

test('datosRegistro: recorta y omite los opcionales vacíos', () => {
  assert.deepEqual(datosRegistro(valido), {
    email: 'ana@example.com', password: 'secreto1', name: 'Ana', lastName: 'Pérez',
    city: undefined, country: undefined, specialties: undefined,
  });
  const completo = datosRegistro({ ...valido, city: ' Madrid ', country: ' España ', specialties: ['cardiology'] });
  assert.equal(completo.city, 'Madrid');
  assert.equal(completo.country, 'España');
  assert.deepEqual(completo.specialties, ['cardiology']);
  // La contraseña no se recorta (puede tener espacios a propósito).
  assert.equal(datosRegistro({ ...valido, password: ' clave ' }).password, ' clave ');
});

const catalogo = [
  { code: 'cardiology', name: { es: 'Cardiología', en: 'Cardiology' }, order: 10 },
  { code: 'general_practice', name: { es: 'Medicina general', en: 'General practice' }, order: 20 },
  { code: 'sin_es', name: { es: '', en: 'Only English' }, order: 30 },
];

test('nombreEspecialidad: nombre en español, inglés o el código', () => {
  assert.equal(nombreEspecialidad(catalogo, 'cardiology'), 'Cardiología');
  assert.equal(nombreEspecialidad(catalogo, 'sin_es'), 'Only English');
  assert.equal(nombreEspecialidad(catalogo, 'desconocida'), 'desconocida');
  assert.equal(nombreEspecialidad(null, 'cardiology'), 'cardiology');
});

test('filtrarEspecialidades: sin tildes ni mayúsculas', () => {
  assert.equal(filtrarEspecialidades(catalogo, '').length, 3);
  assert.deepEqual(filtrarEspecialidades(catalogo, 'CARDIOLOGIA').map((e) => e.code), ['cardiology']);
  assert.deepEqual(filtrarEspecialidades(catalogo, ' médic ').map((e) => e.code), ['general_practice']);
  assert.deepEqual(filtrarEspecialidades(catalogo, 'xyz'), []);
});

test('anadir y quitar: sin repetir y sin pasar del máximo', () => {
  assert.deepEqual(anadir([], 'a', 3), ['a']);
  assert.deepEqual(anadir(['a'], 'a', 3), ['a']);
  assert.deepEqual(anadir(['a', 'b', 'c'], 'd', 3), ['a', 'b', 'c']);
  assert.deepEqual(anadir(['a'], '', 3), ['a']);
  assert.deepEqual(quitar(['a', 'b'], 'a'), ['b']);
});

test('emailPendiente: solo con emailVerifiedAt null (las cuentas antiguas no tienen el campo)', () => {
  assert.equal(emailPendiente({ emailVerifiedAt: null }), true);
  assert.equal(emailPendiente({ emailVerifiedAt: '2026-12-10T10:00:00.000Z' }), false);
  assert.equal(emailPendiente({}), false);
  assert.equal(emailPendiente(null), false);
});

test('mensajeReenvio: el de la API, el 429 de nginx sin JSON y el genérico', () => {
  const demasiadoPronto = aErrorApi({ response: { status: 429, data: { message: 'Espera un minuto', code: 'REENVIO_DEMASIADO_PRONTO' } } });
  assert.equal(mensajeReenvio(demasiadoPronto, 'x'), 'Espera un minuto');
  const nginx = aErrorApi({ response: { status: 429, data: '<html>429</html>' } });
  assert.match(mensajeReenvio(nginx, 'x'), /Demasiados intentos/);
  const sinConexion = aErrorApi({ message: 'Network Error' });
  assert.equal(mensajeReenvio(sinConexion, 'x'), sinConexion.message);
  assert.equal(mensajeReenvio(new Error('interno'), 'por defecto'), 'por defecto');
  assert.equal(mensajeReenvio(new ErrorApi('No disponible', { status: 503, code: 'VERIFICACION_NO_DISPONIBLE' }), 'x'), 'No disponible');
});
