// Idiomas de la app (F9.11): funciones de src/i18n y revisión de todo el código con
// scripts/revisar-i18n.mjs (traducciones completas, sin textos sueltos ni t() al cargar un módulo).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  detectarIdioma, fijarIdioma, idiomaActual, interpolar, locale, mensajeApi, mesCorto, mesLargo, numeroDecimal,
  porIdioma, t, tieneTraduccion, tn,
} from '../src/i18n/index.ts';
import erroresApi from '../src/i18n/en/erroresApi.ts';
import { pareceTexto, revisar, revisarCodigo } from '../scripts/revisar-i18n.mjs';

const enIngles = (prueba) => (ctx) => {
  fijarIdioma('en');
  ctx.after(() => fijarIdioma('es'));
  return prueba(ctx);
};

test('idioma: el guardado; si no, el primero soportado del dispositivo; si no, español', () => {
  assert.equal(detectarIdioma({ guardado: 'en', dispositivo: ['es-ES'] }), 'en');
  assert.equal(detectarIdioma({ guardado: 'fr', dispositivo: ['fr-FR', 'en_GB', 'es'] }), 'en');
  assert.equal(detectarIdioma({ dispositivo: ['EN-us'] }), 'en');
  assert.equal(detectarIdioma({ dispositivo: ['de-DE', 'it'] }), 'es');
  assert.equal(detectarIdioma(), 'es');
  assert.equal(idiomaActual(), 'es');
  assert.equal(locale(), 'es-ES');
});

test('t() en español devuelve la clave con sus variables; tn() elige singular o plural', () => {
  assert.equal(t('Reintentar'), 'Reintentar');
  assert.equal(t('Versión {version}', { version: '1.2' }), 'Versión 1.2');
  assert.equal(tn(1, '{n} noche', '{n} noches'), '1 noche');
  assert.equal(tn(3, '{n} noche', '{n} noches'), '3 noches');
  assert.equal(interpolar('{a} y {b}', { a: 1 }), '1 y {b}');
  assert.equal(mensajeApi('Texto de la API', 'CUENTA_DEMO'), 'Texto de la API');
  assert.equal(mesCorto(0), 'ene');
  assert.equal(mesLargo(11), 'diciembre');
  assert.equal(numeroDecimal(4.5), '4,5');
});

test('en inglés: diccionario, errores de la API por code, meses y decimales', enIngles(() => {
  assert.equal(locale(), 'en-GB');
  assert.equal(t('Reintentar'), 'Retry');
  assert.equal(t('Versión {version}', { version: '1.2' }), 'Version 1.2');
  assert.equal(t('Texto sin traducción'), 'Texto sin traducción');
  assert.equal(tieneTraduccion('Reintentar'), true);
  assert.equal(tieneTraduccion('Texto sin traducción'), false);
  assert.equal(mensajeApi('Texto de la API', 'CUENTA_DEMO'), erroresApi.CUENTA_DEMO);
  assert.equal(mensajeApi('Texto de la API', 'CODE_DESCONOCIDO'), 'Texto de la API');
  assert.equal(mensajeApi('Texto de la API'), 'Texto de la API');
  assert.equal(mesCorto(0), 'Jan');
  assert.equal(mesLargo(11), 'December');
  assert.equal(numeroDecimal(4.5), '4.5');
}));

test('porIdioma(): objetos y arrays que siguen al idioma activo', (ctx) => {
  ctx.after(() => fijarIdioma('es'));
  const estados = porIdioma(() => ({ reintentar: t('Reintentar'), cancelar: t('Cancelar') }));
  const lista = porIdioma(() => [t('Reintentar'), t('Cancelar')]);
  assert.equal(estados.reintentar, 'Reintentar');
  assert.deepEqual(Object.keys(estados), ['reintentar', 'cancelar']);
  assert.equal(Array.isArray(lista), true);
  assert.deepEqual(lista.map((x) => x.toUpperCase()), ['REINTENTAR', 'CANCELAR']);
  fijarIdioma('en');
  assert.equal(estados.reintentar, 'Retry');
  assert.deepEqual(Object.entries(estados), [['reintentar', 'Retry'], ['cancelar', 'Cancel']]);
  assert.deepEqual([...lista], ['Retry', 'Cancel']);
  assert.equal(lista.length, 2);
  assert.equal(lista.includes('Cancel'), true);
});

test('el diccionario de errores de la API es el de la web (mismos code)', () => {
  assert.ok(Object.keys(erroresApi).length > 100);
  for (const [code, texto] of Object.entries(erroresApi)) {
    assert.match(code, /^[A-Z0-9_]+$/);
    assert.ok(texto.trim(), code);
  }
});

test('revisar-i18n: detecta textos sin traducir, claves con ${} y t() al cargar el módulo', () => {
  const codigo = [
    "import { t } from '../i18n';",
    "const FIJO = t('Reintentar');",
    "export const Pantalla = ({ n }) => {",
    "  const a = 'Texto en español sin traducir';",
    "  const b = t(`Hola ${n}`);",
    "  const c = 'NO_VERIFICADO';",
    "  const d = 'Token inválido'; // i18n-ignorar",
    "  return <Text accessibilityLabel=\"Cerrar el aviso\" testID=\"cerrar\">Hola mundo {t('Reintentar')}</Text>;",
    '};',
  ].join('\n');
  const { problemas, usadas } = revisarCodigo(codigo, { archivo: 'x.tsx', diccionario: { Reintentar: 'Retry' } });
  const lineas = problemas.map((p) => Number(p.split(':')[1])).sort();
  assert.deepEqual(lineas, [2, 4, 5, 8, 8]);
  assert.ok(problemas.some((p) => /al cargar el módulo/.test(p)));
  assert.ok(problemas.some((p) => /Cerrar el aviso/.test(p)));
  assert.ok(problemas.some((p) => /Hola mundo/.test(p)));
  assert.deepEqual(usadas, ['Reintentar', 'Reintentar']);
  assert.equal(pareceTexto('notifications-outline'), false);
  assert.equal(pareceTexto('Guardar cambios'), true);
});

test('toda la app tiene sus textos traducidos al inglés', async () => {
  const { problemas } = await revisar();
  assert.deepEqual(problemas, [], `\n${problemas.slice(0, 40).join('\n')}${problemas.length > 40 ? `\n… y ${problemas.length - 40} más` : ''}`);
});
