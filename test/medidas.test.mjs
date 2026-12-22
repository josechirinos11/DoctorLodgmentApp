// Medidas comunes de los controles (F9.13): src/constants/Medidas.ts y la revisión de todo el código con
// scripts/auditar-medidas.mjs (ningún control con altos sueltos ni dimensionado solo con relleno).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { AREA_TOQUE_SM, Medidas } from '../src/constants/Medidas.ts';
import { esControl, revisar, revisarCodigo } from '../scripts/auditar-medidas.mjs';

test('medidas: mínimos táctiles (44 iOS / 48 Android) y mismo criterio que la web', () => {
  assert.equal(Medidas.altoControl, 48);
  assert.equal(Medidas.altoControlSm, 44);
  assert.ok(Medidas.botonIcono >= 44);
  // Los compactos llegan a 44 con su área táctil extra.
  assert.equal(Medidas.botonIconoSm + AREA_TOQUE_SM.top + AREA_TOQUE_SM.bottom, 44);
  assert.equal(Medidas.altoChip + AREA_TOQUE_SM.left + AREA_TOQUE_SM.right, 44);
});

test('nombres de estilo: controles sí; sus textos, iconos y contenedores no', () => {
  for (const n of ['entrada', 'entradaMultilinea', 'botonPrincipal', 'headerBoton', 'backButton', 'chip', 'botonIcono', 'inputContainer', 'campoTexto', 'pestana', 'conmutadorBoton', 'selector']) {
    assert.equal(esControl(n), true, n);
  }
  for (const n of ['botonTexto', 'botonPrincipalTexto', 'inputIcon', 'chips', 'botones', 'avisoCampo', 'chipTexto', 'etiqueta', 'tarjeta']) {
    assert.equal(esControl(n), false, n);
  }
});

test('revisarCodigo: marca altos numéricos y botones dimensionados con relleno', () => {
  const codigo = `
const styles = StyleSheet.create({
  entrada: { minHeight: 50, borderWidth: 1 },
  botonPrincipal: { paddingVertical: 13, borderRadius: 24 },
  botonSecundario: { height: Medidas.altoControl, paddingHorizontal: 16 },
  headerBoton: { width: Medidas.botonIcono, height: Medidas.botonIcono },
  botonTexto: { fontSize: 16, paddingVertical: 10 },
  fila: { height: 40 },
  botonLibre: { height: 30 }, // medida-libre: probado
});`;
  const problemas = revisarCodigo(codigo);
  assert.deepEqual(problemas.map((p) => p.estilo), ['entrada', 'botonPrincipal']);
  assert.match(problemas[0].mensaje, /minHeight: 50 suelto/);
  assert.match(problemas[1].mensaje, /alto por relleno/);
});

test('ninguna pantalla ni componente de la app tiene medidas de controles sueltas', () => {
  const problemas = revisar();
  assert.deepEqual(problemas.map((p) => `${p.fichero}:${p.linea} ${p.estilo} ${p.mensaje}`), []);
});
