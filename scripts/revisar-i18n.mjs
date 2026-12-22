// Revisión de los idiomas de la app (F9.11; mismo criterio que scripts/revisar-i18n.js de la web).
// Uso: `npm run i18n [-- ficheros…]` (sin ficheros revisa todo `src/` y `app/`). También lo ejecuta
// test/i18n.test.mjs (npm run test:logica), así que `npm test` falla si algo no cumple.
//
// Analiza el código con el compilador de TypeScript (sin heurísticas de texto) y comprueba que:
//  1. t()/tx() reciben un texto literal sin `${}` (las variables van como {llaves}) y tn() dos literales.
//  2. Cada texto tiene traducción en inglés (src/i18n/en/) con las mismas {llaves} y no es «__TODO__».
//  3. Una clave repetida en dos ficheros del diccionario tiene la misma traducción.
//  4. Ningún t()/tn()/tx() se ejecuta al cargar un módulo (fuera de una función): se quedaría en el
//     idioma del arranque. Usa una función o `porIdioma(() => …)`.
//  5. No quedan textos visibles sin traducir: texto suelto en JSX y cadenas que parecen frases en
//     español (también en atributos como placeholder o accessibilityLabel, Alert.alert…). Si una
//     cadena NO es texto visible (un code de la API, un valor que se compara…), añade
//     `// i18n-ignorar` en su línea (en JSX: `{/* i18n-ignorar */}`). Un fichero entero sin textos
//     visibles: `// i18n-ignorar-archivo`.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const ts = require('typescript');

const RAIZ = resolve(fileURLToPath(import.meta.url), '../..');
const CARPETAS = ['src', 'app'];
// Ficheros que no se revisan en busca de textos: los propios diccionarios y el Leaflet generado.
const SIN_TEXTOS = [/[\\/]src[\\/]i18n[\\/]en[\\/]/, /leaflet\.generado\.ts$/];
export const PENDIENTE = '__TODO__';

export function ficherosDe(dir) {
  const salida = [];
  for (const nombre of readdirSync(dir)) {
    const ruta = join(dir, nombre);
    if (statSync(ruta).isDirectory()) salida.push(...ficherosDe(ruta));
    else if (/\.(ts|tsx)$/.test(nombre) && !/\.d\.ts$/.test(nombre)) salida.push(ruta);
  }
  return salida;
}

const todos = () => CARPETAS.flatMap((c) => ficherosDe(join(RAIZ, c)));
const llaves = (texto) => [...new Set([...texto.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort().join(',');

const LETRAS = 'A-Za-zÁÉÍÓÚÜÑáéíóúüñ';
const PALABRAS_ES = new Set('de la el los las que no en con para por un una tu tus su sus se es y o al del lo le te ya hay más este esta esto mi mis sin sobre como pero si ha has han hemos'.split(' '));
// ¿Parece una frase o palabra visible en español?
export function pareceTexto(valor) {
  const v = valor.replace(/\$\{[^}]*\}/g, ' ').trim();
  if (!v || /^(https?:|mailto:|\/|\.\/|#|data:)/.test(v)) return false;
  if (/[áéíóúñÁÉÍÓÚÑ¿¡…]/.test(v)) return true;
  if (/^[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+(?:$|[\s.,:;!?)])/.test(v)) return true; // «Pendiente», «Guardar cambios»
  const palabras = v.split(/\s+/);
  return palabras.length > 1 && palabras.every((p) => new RegExp(`^[${LETRAS}.,:;!?()]+$`).test(p)) && palabras.some((p) => PALABRAS_ES.has(p.toLowerCase()));
}

// Atributos de JSX que nunca son texto visible.
const ATRIBUTOS_TECNICOS = /^(testID|nativeID|key|style|name|icon|icono|accessibilityRole|role|keyboardType|autoCapitalize|autoComplete|autoCorrect|textContentType|returnKeyType|inputMode|enterKeyHint|color|mode|resizeMode|contentFit|source|uri|href|pathname|pointerEvents|presentation|animation|behavior|variant|variante|tipo|uso|importantForAccessibility|dataDetectorType|ellipsizeMode|cachePolicy|barStyle|textBreakStrategy|lineBreakMode|originWhitelist|mixedContentMode|id)$/;
// Llamadas cuyos argumentos no son texto visible.
const LLAMADAS_TECNICAS = /^(console\.\w+|require|jest\.\w+|import|describe|test|it|expect)$/;

const esFuncion = (n) => ts.isFunctionLike(n) || ts.isClassStaticBlockDeclaration?.(n);

export function revisarCodigo(codigo, { archivo = 'x.tsx', diccionario = null } = {}) {
  const problemas = [];
  const usadas = [];
  if (/i18n-ignorar-archivo/.test(codigo)) return { problemas, usadas };
  const lineas = codigo.split('\n');
  const fuente = ts.createSourceFile(archivo, codigo, ts.ScriptTarget.Latest, true, archivo.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const ignorada = (n) => /i18n-ignorar/.test(lineas[n - 1] ?? '');
  const avisar = (nodo, texto) => {
    const inicio = fuente.getLineAndCharacterOfPosition(nodo.getStart(fuente)).line + 1;
    const fin = fuente.getLineAndCharacterOfPosition(nodo.getEnd()).line + 1;
    for (let n = inicio; n <= fin; n++) if (ignorada(n)) return;
    problemas.push(`${archivo}:${inicio}: ${texto}`);
  };
  const enLlamada = new Set(); // literales que son argumento de t/tn/tx
  const textoLiteral = (n) => (n && (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) ? n.text : null);

  const nombreLlamada = (n) => {
    const e = n.expression;
    if (ts.isIdentifier(e)) return e.text;
    if (ts.isPropertyAccessExpression(e) && ts.isIdentifier(e.expression)) return `${e.expression.text}.${e.name.text}`;
    return '';
  };

  function revisarLlamadaI18n(n, fn) {
    // 4. Al cargar el módulo.
    let p = n.parent;
    while (p && !ts.isSourceFile(p) && !esFuncion(p)) p = p.parent;
    if (!p || ts.isSourceFile(p)) avisar(n, `${fn}() al cargar el módulo: usa una función o porIdioma(() => …)`);
    // 1 y 2.
    const args = fn === 'tn' ? [n.arguments[1], n.arguments[2]] : [n.arguments[0]];
    for (const a of args) {
      const clave = textoLiteral(a);
      if (clave === null) {
        avisar(n, a && ts.isTemplateExpression(a) ? `clave con \${}: usa {llaves} y variables en ${fn}()` : `${fn}() necesita ${fn === 'tn' ? 'dos textos literales (singular y plural)' : 'un texto literal'}`);
        continue;
      }
      enLlamada.add(a);
      usadas.push(clave);
      if (diccionario) {
        if (!Object.prototype.hasOwnProperty.call(diccionario, clave)) avisar(a, `sin traducción al inglés: «${clave}»`);
        else if (diccionario[clave] === PENDIENTE) avisar(a, `traducción pendiente (${PENDIENTE}): «${clave}»`);
        else if (llaves(diccionario[clave]) !== llaves(clave)) avisar(a, `las {llaves} de la traducción no coinciden: «${clave}»`);
      }
    }
  }

  function esTecnica(n) {
    const p = n.parent;
    if (!p) return false;
    if (ts.isImportDeclaration(p) || ts.isExportDeclaration(p) || ts.isExternalModuleReference(p) || ts.isLiteralTypeNode(p) || ts.isImportTypeNode?.(p)) return true;
    if ((ts.isPropertyAssignment(p) || ts.isPropertySignature(p) || ts.isPropertyDeclaration(p) || ts.isEnumMember(p) || ts.isMethodDeclaration(p)) && p.name === n) return true;
    if (ts.isElementAccessExpression(p) && p.argumentExpression === n) return true;
    if (ts.isJsxAttribute(p) && ATRIBUTOS_TECNICOS.test(p.name.getText(fuente))) return true;
    if (ts.isJsxExpression(p) && p.parent && ts.isJsxAttribute(p.parent) && ATRIBUTOS_TECNICOS.test(p.parent.name.getText(fuente))) return true;
    // Argumento de console.*, require(), jest.mock()…
    let q = n;
    while (q.parent && !ts.isCallExpression(q.parent) && (ts.isBinaryExpression(q.parent) || ts.isConditionalExpression(q.parent) || ts.isParenthesizedExpression(q.parent) || ts.isTemplateSpan(q.parent) || ts.isTemplateExpression(q.parent))) q = q.parent;
    if (q.parent && ts.isCallExpression(q.parent) && q.parent.arguments.includes(q) && LLAMADAS_TECNICAS.test(nombreLlamada(q.parent))) return true;
    return false;
  }

  function visitar(n) {
    if (ts.isCallExpression(n)) {
      const fn = nombreLlamada(n);
      if (fn === 't' || fn === 'tn' || fn === 'tx') revisarLlamadaI18n(n, fn);
    } else if ((ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) && !enLlamada.has(n)) {
      if (pareceTexto(n.text) && !esTecnica(n)) avisar(n, `texto sin traducir: «${n.text.slice(0, 70)}»`);
    } else if (ts.isTemplateExpression(n) && !(ts.isCallExpression(n.parent) && /^(t|tn|tx)$/.test(nombreLlamada(n.parent)))) {
      const fijo = [n.head.text, ...n.templateSpans.map((s) => s.literal.text)].join(' ${} ');
      if (pareceTexto(fijo) && !esTecnica(n)) avisar(n, `texto sin traducir: «${fijo.slice(0, 70)}»`);
    } else if (ts.isJsxText(n)) {
      const texto = n.text.trim();
      if (texto && new RegExp(`[${LETRAS}]{2,}`).test(texto) && !/^[\W\d]*DoctorLodgment[\W\d]*$/.test(texto)) avisar(n, `texto de JSX sin traducir: «${texto.slice(0, 70)}»`);
    }
    ts.forEachChild(n, visitar);
  }
  visitar(fuente);
  return { problemas, usadas };
}

export async function cargarDiccionario() {
  const { FRAGMENTOS } = await import(pathToFileURL(join(RAIZ, 'src/i18n/en/index.ts')).href);
  return FRAGMENTOS;
}

export async function revisar(archivos = todos()) {
  const FRAGMENTOS = await cargarDiccionario();
  const diccionario = Object.assign({}, ...Object.values(FRAGMENTOS));
  const problemas = [];
  // 3. Claves repetidas con traducciones distintas.
  const vistas = {};
  for (const [fragmento, textos] of Object.entries(FRAGMENTOS)) {
    for (const [clave, valor] of Object.entries(textos)) {
      if (vistas[clave] && vistas[clave].valor !== valor) problemas.push(`src/i18n/en: «${clave}» tiene traducciones distintas en ${vistas[clave].fragmento} y ${fragmento}`);
      else vistas[clave] = { fragmento, valor };
    }
  }
  const usadas = new Set();
  for (const archivo of archivos) {
    const ruta = resolve(archivo);
    if (SIN_TEXTOS.some((re) => re.test(ruta))) continue;
    const nombre = relative(RAIZ, ruta).replace(/\\/g, '/');
    const r = revisarCodigo(readFileSync(ruta, 'utf8'), { archivo: nombre, diccionario });
    problemas.push(...r.problemas);
    r.usadas.forEach((u) => usadas.add(u));
  }
  return { problemas, usadas, diccionario };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const archivos = process.argv.slice(2);
  const { problemas, usadas, diccionario } = await revisar(archivos.length ? archivos : undefined);
  for (const p of problemas) console.log(p);
  if (!archivos.length) {
    const sobrantes = Object.keys(diccionario).filter((k) => !usadas.has(k));
    if (sobrantes.length) console.log(`\n(aviso) ${sobrantes.length} traducciones sin usar: ${sobrantes.slice(0, 10).map((s) => `«${s}»`).join(', ')}${sobrantes.length > 10 ? '…' : ''}`);
  }
  console.log(problemas.length ? `\n${problemas.length} problemas` : 'Idiomas: sin problemas');
  process.exitCode = problemas.length ? 1 : 0;
}
