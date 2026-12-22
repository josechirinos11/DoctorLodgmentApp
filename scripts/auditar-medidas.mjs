// Auditoría de medidas de los controles (F9.13; equivalente en la app de `npm run auditar:alineacion`
// de la web). Uso: `npm run auditar:medidas [-- ficheros…]` (sin ficheros revisa todo `src/` y `app/`).
// También lo ejecuta test/medidas.test.mjs (npm run test:logica), así que `npm test` falla si algo no cumple.
//
// Analiza con el compilador de TypeScript cada `StyleSheet.create({ … })` y, en los estilos cuyo nombre
// es de un control (campo/entrada/input, botón, chip, pestaña, conmutador, selector…), comprueba que:
//  1. `height`/`minHeight`/`width`/`minWidth` no son números sueltos: usan `Medidas` de
//     src/constants/Medidas.ts (o una expresión con ellas). Así todos los controles equivalentes miden
//     lo mismo en todas las pantallas.
//  2. Un control no se dimensiona solo con `paddingVertical`/`padding` (el alto cambiaría con la letra):
//     debe llevar `height` o `minHeight` de `Medidas`.
// Excepción justificada: `// medida-libre: <motivo>` en la línea de la propiedad o del estilo.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const ts = require('typescript');

const RAIZ = resolve(fileURLToPath(import.meta.url), '../..');
const CARPETAS = ['src', 'app'];

// Nombres de estilo de controles pulsables o editables (no sus textos, iconos ni contenedores):
// `entrada`, `botonPrincipal`, `headerBoton`, `chip`, `botonIcono`… pero no `botonTexto`, `inputIcon`,
// `botones` ni `avisoCampo` (`inputContainer`/`campoTexto` sí: son la caja del campo).
const CLAVE = /(entrada|input|campo|buscador|boton|button|btn|chip|pestana|conmutador|selector|enviar|cerrar|quitar|borrar|opciones|redondo|proponer|guardar|limpiar|anadir|accion|compacto)/i;
const NO_CONTROL = /(texto|text|icono|icon|label|etiqueta|contenedor|container|fila|lista|grupo|hueco|zona|wrapper)/i;
export function esControl(nombre) {
  const m = CLAVE.exec(nombre);
  if (!m || /^(aviso|texto|icono|etiqueta)/i.test(nombre)) return false;
  const resto = nombre.slice(m.index + m[0].length);
  if (/^e?s$/i.test(resto)) return false; // plurales: contenedores de varios controles
  if (/^(boton|button|btn)$/i.test(m[0]) && /^icono?$/i.test(resto)) return true; // botonIcono
  if (/^(campo|input|entrada|buscador)$/i.test(m[0]) && /^(container|contenedor|texto)$/i.test(resto)) return true; // caja del campo
  return !NO_CONTROL.test(resto);
}
const MEDIDAS = new Set(['height', 'minHeight', 'width', 'minWidth']);
const RELLENOS = new Set(['paddingVertical', 'padding']);
const EXCEPCION = /medida-libre/;

function ficherosDe(dir) {
  const salida = [];
  for (const nombre of readdirSync(dir)) {
    const ruta = join(dir, nombre);
    if (statSync(ruta).isDirectory()) salida.push(...ficherosDe(ruta));
    else if (/\.tsx?$/.test(nombre) && !/\.d\.ts$/.test(nombre)) salida.push(ruta);
  }
  return salida;
}

const nombreDe = (p) => (p.name && (ts.isIdentifier(p.name) || ts.isStringLiteral(p.name)) ? p.name.text : null);
const esNumero = (e) => ts.isNumericLiteral(e) || (ts.isPrefixUnaryExpression(e) && ts.isNumericLiteral(e.operand));

/** Revisa un código fuente y devuelve los problemas `{ linea, estilo, mensaje }`. */
export function revisarCodigo(codigo, nombre = 'codigo.tsx') {
  const fuente = ts.createSourceFile(nombre, codigo, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const lineas = codigo.split(/\r?\n/);
  const linea = (nodo) => fuente.getLineAndCharacterOfPosition(nodo.getStart(fuente)).line;
  const exento = (nodo) => EXCEPCION.test(lineas[linea(nodo)] ?? '');
  const problemas = [];

  const revisarEstilo = (estilo) => {
    const nombreEstilo = nombreDe(estilo);
    if (!nombreEstilo || !esControl(nombreEstilo) || !ts.isObjectLiteralExpression(estilo.initializer)) return;
    if (exento(estilo)) return;
    let tieneAlto = false;
    let rellenoVertical = null;
    for (const p of estilo.initializer.properties) {
      if (!ts.isPropertyAssignment(p)) continue;
      const prop = nombreDe(p);
      if (prop === 'height' || prop === 'minHeight') tieneAlto = true;
      if (MEDIDAS.has(prop) && esNumero(p.initializer) && !exento(p)) {
        problemas.push({ linea: linea(p) + 1, estilo: nombreEstilo, mensaje: `${prop}: ${p.initializer.getText(fuente)} suelto (usa Medidas)` });
      }
      if (RELLENOS.has(prop) && esNumero(p.initializer) && Number(p.initializer.getText(fuente)) >= 6 && !exento(p)) rellenoVertical = p;
    }
    if (rellenoVertical && !tieneAlto) {
      problemas.push({
        linea: linea(rellenoVertical) + 1,
        estilo: nombreEstilo,
        mensaje: `alto por relleno (${rellenoVertical.getText(fuente)}): pon height/minHeight de Medidas`,
      });
    }
  };

  const visitar = (nodo) => {
    if (
      ts.isCallExpression(nodo) &&
      nodo.expression.getText(fuente) === 'StyleSheet.create' &&
      nodo.arguments[0] &&
      ts.isObjectLiteralExpression(nodo.arguments[0])
    ) {
      for (const estilo of nodo.arguments[0].properties) if (ts.isPropertyAssignment(estilo)) revisarEstilo(estilo);
    }
    ts.forEachChild(nodo, visitar);
  };
  visitar(fuente);
  return problemas;
}

/** Revisa los ficheros indicados (o todo src/ y app/) y devuelve `[{ fichero, linea, estilo, mensaje }]`. */
export function revisar(ficheros = CARPETAS.flatMap((c) => ficherosDe(join(RAIZ, c)))) {
  return ficheros.flatMap((f) =>
    revisarCodigo(readFileSync(f, 'utf8'), f).map((p) => ({ fichero: relative(RAIZ, f).replaceAll('\\', '/'), ...p })),
  );
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const args = process.argv.slice(2).map((f) => resolve(f));
  const problemas = revisar(args.length ? args : undefined);
  for (const p of problemas) console.log(`${p.fichero}:${p.linea}  ${p.estilo}  ${p.mensaje}`);
  console.log(problemas.length ? `\n${problemas.length} problemas de medidas.` : 'Medidas de controles: sin problemas.');
  process.exitCode = problemas.length ? 1 : 0;
}
