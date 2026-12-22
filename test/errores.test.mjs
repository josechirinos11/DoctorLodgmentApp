// Pruebas del formato único de error de la API y de las fechas (`npm test`).
// Node ejecuta directamente los .ts sin dependencias de React Native (--experimental-strip-types).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  CODIGO_CANCELADA, CODIGO_SIN_CONEXION, ERROR_GENERICO, ERROR_SERVIDOR, ErrorApi, SIN_CONEXION, aErrorApi, mensajeDeError,
} from '../src/services/errores.ts';
import { aFechaDia, deFechaApi } from '../src/utils/fechas.ts';
import { fijarIdioma } from '../src/i18n/index.ts';

// Error de axios con datos sensibles en la configuración, como el del login.
const errorAxios = (status, data) => ({
  name: 'AxiosError',
  message: `Request failed with status code ${status}`,
  config: { data: '{"email":"x@y.z","password":"secreta"}', headers: { Authorization: 'Bearer tok' } },
  response: status ? { status, data } : undefined,
});

test('usa el mensaje y el código de la API', () => {
  const e = aErrorApi(errorAxios(403, { message: 'Necesitas tener tu título verificado para esta acción', code: 'NO_VERIFICADO' }));
  assert.ok(e instanceof ErrorApi);
  assert.equal(e.message, 'Necesitas tener tu título verificado para esta acción');
  assert.equal(e.status, 403);
  assert.equal(e.code, 'NO_VERIFICADO');
  assert.equal(e.sesionInvalida, false);
});

test('no conserva nada del error de axios (ni contraseña ni token)', () => {
  const e = aErrorApi(errorAxios(401, { message: 'Credenciales inválidas' }));
  const texto = JSON.stringify({ ...e, message: e.message, stack: e.stack });
  assert.doesNotMatch(texto, /secreta|Bearer|x@y\.z/);
  assert.deepEqual(Object.keys(e).sort(), ['code', 'name', 'status', 'textoApi']);
});

test('401 y el antiguo 403 «Token inválido» son sesión inválida', () => {
  assert.equal(aErrorApi(errorAxios(401, { message: 'Token inválido', code: 'SESION_INVALIDA' })).sesionInvalida, true);
  assert.equal(aErrorApi(errorAxios(403, { message: 'Token inválido' })).sesionInvalida, true);
  assert.equal(aErrorApi(errorAxios(403, { message: 'Este alojamiento no es tuyo' })).sesionInvalida, false);
});

test('sin mensaje de la API: texto genérico según el estado', () => {
  assert.equal(aErrorApi(errorAxios(502, '<html>Bad Gateway</html>')).message, ERROR_SERVIDOR);
  assert.equal(aErrorApi(errorAxios(404, {})).message, ERROR_GENERICO);
  assert.equal(aErrorApi(errorAxios(400, { message: '  ' })).message, ERROR_GENERICO);
});

test('sin respuesta (sin conexión o tiempo agotado)', () => {
  for (const original of [errorAxios(0), { code: 'ECONNABORTED', message: 'timeout of 15000ms exceeded' }, null]) {
    const e = aErrorApi(original);
    assert.equal(e.message, SIN_CONEXION);
    assert.equal(e.status, 0);
    assert.equal(e.code, CODIGO_SIN_CONEXION);
    assert.equal(e.sinConexion, true);
  }
});

test('petición cancelada', () => {
  const e = aErrorApi({ name: 'CanceledError', code: 'ERR_CANCELED', message: 'canceled' });
  assert.equal(e.code, CODIGO_CANCELADA);
  assert.equal(e.cancelada, true);
});

test('un ErrorApi pasa tal cual', () => {
  const e = new ErrorApi('x', { status: 409 });
  assert.equal(aErrorApi(e), e);
});

test('mensajeDeError: el de la API o el indicado', () => {
  assert.equal(mensajeDeError(new ErrorApi('El email ya está registrado.', { status: 409 }), 'otro'), 'El email ya está registrado.');
  assert.equal(mensajeDeError(new TypeError('x is undefined'), 'No se pudo guardar'), 'No se pudo guardar');
  assert.equal(mensajeDeError('raro'), ERROR_GENERICO);
});

test('fechas: día local a AAAA-MM-DD y vuelta desde la API', () => {
  assert.equal(aFechaDia(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
  assert.equal(aFechaDia(new Date(2026, 11, 31, 0, 0)), '2026-12-31');
  assert.equal(deFechaApi('2026-12-01T00:00:00.000Z'), '2026-12-01');
});

test('en inglés: mensaje traducido por code, texto original en textoApi y propios traducidos', (t) => {
  fijarIdioma('en');
  t.after(() => fijarIdioma('es'));
  const e = aErrorApi(errorAxios(403, { message: 'Necesitas tener tu título verificado para esta acción', code: 'NO_VERIFICADO' }));
  assert.notEqual(e.message, e.textoApi);
  assert.equal(e.textoApi, 'Necesitas tener tu título verificado para esta acción');
  assert.match(e.message, /verif/i);
  // Sin code conocido: el de la API tal cual.
  assert.equal(aErrorApi(errorAxios(400, { message: 'Algo raro', code: 'NO_EXISTE' })).message, 'Algo raro');
  assert.equal(aErrorApi(errorAxios(403, { message: 'Token inválido' })).sesionInvalida, true);
  assert.equal(aErrorApi(errorAxios(0)).message, 'Could not connect to the server. Check your connection and try again.');
  assert.equal(mensajeDeError('raro'), 'The action could not be completed.');
});
