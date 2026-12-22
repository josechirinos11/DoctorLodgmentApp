// Pruebas del cambio de contraseña con sesión (F1.15, `npm test`): mismas reglas y mensajes que la web (F1.10).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ErrorApi, aErrorApi } from '../src/services/errores.ts';
import {
  CAMBIO_GENERICO, CAMBIO_VACIO, DEMASIADOS_INTENTOS, esCambioSimultaneo, mensajeCambioPassword, validarCambioPassword,
} from '../src/utils/perfil.ts';

const errorAxios = (status, data) => ({ response: { status, data } });

test('validarCambioPassword: actual obligatoria, mínimo, repetición y distinta de la actual (orden de la web)', () => {
  assert.equal(validarCambioPassword(CAMBIO_VACIO), 'Escribe tu contraseña actual.');
  assert.equal(validarCambioPassword({ actual: '', password: 'nueva123', repassword: 'nueva123' }), 'Escribe tu contraseña actual.');
  assert.equal(validarCambioPassword({ actual: 'vieja123', password: '123', repassword: '123' }), 'La contraseña debe tener al menos 6 caracteres.');
  assert.equal(validarCambioPassword({ actual: 'vieja123', password: '', repassword: '' }), 'La contraseña debe tener al menos 6 caracteres.');
  assert.equal(validarCambioPassword({ actual: 'vieja123', password: 'nueva123', repassword: 'otra1234' }), 'Las contraseñas no coinciden.');
  assert.equal(validarCambioPassword({ actual: 'vieja123', password: 'vieja123', repassword: 'vieja123' }), 'La contraseña nueva debe ser distinta de la actual.');
  assert.equal(validarCambioPassword({ actual: 'vieja123', password: 'nueva1', repassword: 'nueva1' }), null);
});

test('mensajeCambioPassword: códigos de la API, 429 de nginx sin JSON y errores sin texto', () => {
  const incorrecta = aErrorApi(errorAxios(400, { message: 'La contraseña actual no es correcta.', code: 'CONTRASENA_INCORRECTA' }));
  assert.equal(incorrecta.sesionInvalida, false); // un 400 no cierra la sesión
  assert.equal(mensajeCambioPassword(incorrecta), 'La contraseña actual no es correcta.');
  assert.equal(
    mensajeCambioPassword(aErrorApi(errorAxios(400, { message: 'La contraseña debe tener al menos 6 caracteres', code: 'CONTRASENA_CORTA' }))),
    'La contraseña debe tener al menos 6 caracteres.',
  );
  assert.equal(
    mensajeCambioPassword(aErrorApi(errorAxios(400, { message: 'x', code: 'MISMA_CONTRASENA' }))),
    'La contraseña nueva debe ser distinta de la actual.',
  );
  const demo = aErrorApi(errorAxios(403, { message: 'La contraseña de la cuenta de demostración no se puede cambiar.', code: 'CUENTA_DEMO' }));
  assert.equal(demo.sesionInvalida, false);
  assert.equal(mensajeCambioPassword(demo), 'La contraseña de la cuenta de demostración no se puede cambiar.');
  assert.equal(mensajeCambioPassword(aErrorApi(errorAxios(429, '<html>429 Too Many Requests</html>'))), DEMASIADOS_INTENTOS);
  assert.equal(mensajeCambioPassword(aErrorApi({ code: 'ECONNABORTED' })), aErrorApi({}).message); // sin conexión
  assert.equal(mensajeCambioPassword(new ErrorApi('')), CAMBIO_GENERICO);
  assert.equal(mensajeCambioPassword(undefined), CAMBIO_GENERICO);
});

test('409 CAMBIO_SIMULTANEO: aviso para volver a entrar', () => {
  const simultaneo = aErrorApi(errorAxios(409, { message: 'La contraseña acaba de cambiar en otra sesión. Vuelve a iniciar sesión.', code: 'CAMBIO_SIMULTANEO' }));
  assert.equal(esCambioSimultaneo(simultaneo), true);
  assert.match(mensajeCambioPassword(simultaneo), /Vuelve a iniciar sesión/);
  assert.equal(esCambioSimultaneo(aErrorApi(errorAxios(400, { code: 'CONTRASENA_INCORRECTA' }))), false);
  assert.equal(esCambioSimultaneo(null), false);
});

// Restablecer la contraseña con el enlace del correo (F10.03): mismas reglas que /restablecer de la web.
test('validarNuevaPassword: mínimo y repetición (sin contraseña actual)', async () => {
  const { validarNuevaPassword } = await import('../src/utils/perfil.ts');
  assert.equal(validarNuevaPassword({ password: '', repassword: '' }), 'La contraseña debe tener al menos 6 caracteres.');
  assert.equal(validarNuevaPassword({ password: 'nueva1', repassword: 'nueva2' }), 'Las contraseñas no coinciden.');
  assert.equal(validarNuevaPassword({ password: 'nueva1', repassword: 'nueva1' }), null);
});

test('mensajeRestablecer / esEnlaceCaducado: la API responde 400 sin code', async () => {
  const { esEnlaceCaducado, mensajeRestablecer } = await import('../src/utils/perfil.ts');
  const caducado = aErrorApi(errorAxios(400, { message: 'El enlace no es válido o ha caducado. Pide uno nuevo.' }));
  assert.equal(esEnlaceCaducado(caducado), true);
  assert.equal(mensajeRestablecer(caducado), 'El enlace no es válido o ha caducado. Pide uno nuevo.');
  const corta = aErrorApi(errorAxios(400, { message: 'La contraseña debe tener al menos 6 caracteres' }));
  assert.equal(esEnlaceCaducado(corta), false);
  assert.equal(mensajeRestablecer(corta), 'La contraseña debe tener al menos 6 caracteres.');
  assert.equal(mensajeRestablecer(aErrorApi(errorAxios(429, '<html>'))), 'Demasiados intentos seguidos. Espera un minuto y vuelve a intentarlo.');
  assert.equal(esEnlaceCaducado(aErrorApi(errorAxios(500, {}))), false);
  assert.equal(mensajeRestablecer(new ErrorApi('')), 'No se pudo guardar la contraseña.');
});
