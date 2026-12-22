// Pruebas de lo legal en la app (F8.07), `npm test`: mismos textos y criterios que la web
// (src/logica/legal.js, F8.06) sobre GET /legal y POST /legal/accept (F8.03), DELETE /users/me (F8.04)
// y GET /users/me/export (F8.05); cuentas borradas en chat, valoraciones, estancias y notificaciones.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  CHAT_CUENTA_BORRADA, DEMASIADOS_INTENTOS_BAJA, despedidaBaja, documentosPendientes, enlacesLegales, esCuentaBorrada,
  esVersionCambiada, FALTA_ACEPTAR, FALTA_ACEPTAR_NUEVOS, infoLegal, infoLegalPorDefecto, mensajeErrorBaja,
  mensajeErrorExportacion, mensajeErrorLegal, necesitaAceptarLegal, nombreDeCabecera, nombreExportacion, QUE_SE_ANONIMIZA,
  QUE_SE_BORRA, SIN_TEXTOS_LEGALES, tienePerfil, validarAceptacionLegal, validarBaja, VERSION_CAMBIADA, versionesAceptadas,
} from '../src/utils/legal.ts';
import { puedeBloquear, puedeDenunciar } from '../src/utils/moderacion.ts';
import { textoNotificacion } from '../src/utils/notificaciones.ts';

// Respuesta de GET /legal (API F8.03).
const LEGAL = {
  documents: {
    terms: { title: 'Términos de uso', version: '0.1', updatedAt: '2026-12-18', url: 'https://ejemplo.test/terminos' },
    privacy: { title: 'Política de privacidad', version: '0.2', updatedAt: '2026-12-18', url: 'https://ejemplo.test/privacidad' },
  },
  links: { legalNotice: 'https://ejemplo.test/aviso-legal', cookies: 'https://ejemplo.test/cookies', communityRules: 'https://ejemplo.test/normas' },
};

test('enlaces legales: los de GET /legal y, si no responde, los de la portada', () => {
  const enlaces = enlacesLegales(LEGAL);
  assert.deepEqual(enlaces.map((e) => e.texto), ['Términos de uso', 'Privacidad', 'Aviso legal', 'Cookies', 'Normas de la comunidad']);
  assert.deepEqual(enlaces.map((e) => e.url.replace('https://ejemplo.test/', '')), ['terminos', 'privacidad', 'aviso-legal', 'cookies', 'normas']);
  const porDefecto = enlacesLegales(null).map((e) => e.url);
  assert.deepEqual(porDefecto, ['terminos', 'privacidad', 'aviso-legal', 'cookies', 'normas'].map((p) => `https://doctorlodgment.com/${p}`));
  assert.equal(infoLegal({ documents: { terms: LEGAL.documents.terms } }).documents.privacy.url, 'https://doctorlodgment.com/privacidad');
  assert.equal(infoLegalPorDefecto('https://otra.test/').links.cookies, 'https://otra.test/cookies');
});

test('aceptación: casilla obligatoria y versiones que se mostraron', () => {
  assert.deepEqual(versionesAceptadas(infoLegal(LEGAL)), { terms: '0.1', privacy: '0.2' });
  assert.equal(versionesAceptadas(infoLegal(null)), null, 'sin GET /legal no hay versiones: no se acepta a ciegas');
  assert.equal(validarAceptacionLegal(false, infoLegal(LEGAL)), FALTA_ACEPTAR);
  assert.equal(validarAceptacionLegal(false, infoLegal(LEGAL), { registro: false }), FALTA_ACEPTAR_NUEVOS);
  assert.equal(validarAceptacionLegal(true, infoLegal(null)), SIN_TEXTOS_LEGALES);
  assert.equal(validarAceptacionLegal(true, infoLegal(LEGAL)), null);
  assert.equal(mensajeErrorLegal({ code: 'VERSION_LEGAL_DESACTUALIZADA', message: 'x' }), VERSION_CAMBIADA);
  assert.equal(mensajeErrorLegal({ code: 'ACEPTACION_LEGAL_REQUERIDA', message: 'Debes aceptar los términos de uso.' }), 'Debes aceptar los términos de uso.');
  assert.equal(esVersionCambiada({ code: 'VERSION_LEGAL_DESACTUALIZADA' }), true);
  assert.equal(esVersionCambiada(null), false);
});

test('pantalla obligatoria: solo con legal.pending y con los documentos pendientes', () => {
  assert.equal(necesitaAceptarLegal(null), false);
  assert.equal(necesitaAceptarLegal({}), false, 'una API anterior a F8.03 no bloquea');
  const legal = {
    pending: true,
    documents: {
      terms: { currentVersion: '0.2', acceptedVersion: '0.1', acceptedAt: '2026-01-01', pending: true, url: 'https://ejemplo.test/terminos' },
      privacy: { currentVersion: '0.2', acceptedVersion: '0.2', acceptedAt: '2026-01-01', pending: false, url: 'https://ejemplo.test/privacidad' },
    },
  };
  assert.equal(necesitaAceptarLegal({ legal }), true);
  const pendientes = documentosPendientes(legal, LEGAL);
  assert.deepEqual(pendientes, [{ clave: 'terms', titulo: 'Términos de uso', url: 'https://ejemplo.test/terminos', version: '0.2', nuevo: false }]);
  const nunca = { ...legal, documents: { ...legal.documents, privacy: { ...legal.documents.privacy, acceptedVersion: null, pending: true } } };
  assert.deepEqual(documentosPendientes(nunca, null).map((d) => [d.clave, d.nuevo]), [['terms', false], ['privacy', true]]);
});

test('borrar la cuenta: textos como la web, validación y mensajes', () => {
  assert.equal(QUE_SE_BORRA.length, 5);
  assert.equal(QUE_SE_ANONIMIZA.length, 3);
  assert.match(validarBaja({ password: '', entiendo: true }), /contraseña/);
  assert.match(validarBaja({ password: 'x', entiendo: false }), /casilla/);
  assert.equal(validarBaja({ password: 'x', entiendo: true }), null);
  assert.equal(mensajeErrorBaja({ status: 429, message: 'Error' }), DEMASIADOS_INTENTOS_BAJA);
  assert.equal(mensajeErrorBaja({ status: 409, code: 'ESTANCIA_EN_CURSO', message: 'Tienes una estancia en curso.' }), 'Tienes una estancia en curso.');
  assert.match(mensajeErrorBaja(null), /No se pudo borrar/);
  assert.equal(despedidaBaja({ deleted: true, message: 'Tu cuenta y tus datos se han borrado.' }), 'Tu cuenta y tus datos se han borrado.');
  assert.match(despedidaBaja({ deleted: false }), /unos minutos/);
  assert.match(despedidaBaja({ deleted: true }), /se han borrado/);
});

test('descargar mis datos: nombre del fichero y mensajes', () => {
  assert.equal(nombreExportacion(new Date(2026, 0, 5)), 'doctorlodgment-mis-datos-2026-01-05.json');
  assert.equal(nombreDeCabecera('attachment; filename="doctorlodgment-mis-datos-2026-12-18.json"'), 'doctorlodgment-mis-datos-2026-12-18.json');
  assert.equal(nombreDeCabecera(null, new Date(2026, 11, 18)), 'doctorlodgment-mis-datos-2026-12-18.json');
  assert.equal(nombreDeCabecera('attachment; filename="../../x.sh"', new Date(2026, 11, 18)), 'doctorlodgment-mis-datos-2026-12-18.json', 'nada de rutas raras');
  assert.equal(mensajeErrorExportacion({ message: 'Ya descargaste tus datos hace poco. Vuelve a intentarlo dentro de 59 minutos.' }), 'Ya descargaste tus datos hace poco. Vuelve a intentarlo dentro de 59 minutos.');
  assert.match(mensajeErrorExportacion({ message: '' }), /No se pudieron descargar/);
});

test('cuentas borradas: sin perfil, sin denunciar ni bloquear y aviso en la notificación', () => {
  const borrada = { _id: null, name: 'Usuario eliminado', lastName: '', profileImage: '', cuentaBorrada: true };
  const chat = { _id: 'b2', name: 'Usuario eliminado', cuentaBorrada: true };
  assert.equal(esCuentaBorrada(borrada), true);
  assert.equal(esCuentaBorrada({ _id: 'b2' }), false);
  assert.equal(tienePerfil(borrada), false);
  assert.equal(tienePerfil(chat), false);
  assert.equal(tienePerfil({ _id: 'b2' }), true);
  const yo = { _id: 'a1', role: 'user' };
  assert.equal(puedeDenunciar(yo, chat), false);
  assert.equal(puedeBloquear(yo, chat), false);
  assert.equal(puedeBloquear(yo, { _id: 'b2' }), true);
  assert.match(CHAT_CUENTA_BORRADA, /borró su cuenta/);
  const n = { type: 'estancia_cancelada', actor: null, data: { title: 'Piso centro', cuentaBorrada: true } };
  assert.equal(textoNotificacion(n).texto, 'La otra persona borró su cuenta: se ha cancelado la estancia en «Piso centro»');
});

test('en inglés (F9.11): títulos propios aunque la API los mande en español', async (t) => {
  const { fijarIdioma } = await import('../src/i18n/index.ts');
  fijarIdioma('en');
  t.after(() => fijarIdioma('es'));
  const info = infoLegal({ documents: { terms: { title: 'Términos de uso', version: '1', url: 'https://x/t' } } });
  assert.equal(info.documents.terms.title, 'Terms of use');
  assert.equal(info.documents.terms.url, 'https://x/t');
  assert.equal(enlacesLegales(info)[0].texto, 'Terms of use');
  assert.equal(QUE_SE_BORRA.length, 5);
  assert.doesNotMatch(QUE_SE_BORRA[0], /Tu perfil/);
  assert.equal(validarBaja({ password: '', entiendo: true }), 'Enter your password to confirm.');
});
