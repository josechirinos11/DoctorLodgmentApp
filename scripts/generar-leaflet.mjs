// Genera src/components/mapa/leaflet.generado.ts con Leaflet (JS y CSS) como texto, para meterlo
// en la página del mapa de la app (WebView, F2.09) sin depender de un CDN.
// Se ejecuta a mano al actualizar Leaflet (devDependency `leaflet`, versión exacta):
//   node scripts/generar-leaflet.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const carpeta = dirname(require.resolve('leaflet/dist/leaflet.js'));
const { version } = JSON.parse(readFileSync(join(carpeta, '..', 'package.json'), 'utf8'));

const js = readFileSync(join(carpeta, 'leaflet.js'), 'utf8').replace(/\n\/\/# sourceMappingURL=.*$/, '');
const css = readFileSync(join(carpeta, 'leaflet.css'), 'utf8');
// Van dentro de <script>/<style>: no pueden contener su etiqueta de cierre.
if (/<\/script/i.test(js) || /<\/style/i.test(css)) throw new Error('Leaflet contiene una etiqueta de cierre: revisa el generador');

const salida = `/* eslint-disable */
// ARCHIVO GENERADO por scripts/generar-leaflet.mjs: no editar a mano.
// Leaflet ${version} (BSD-2-Clause, (c) Vladimir Agafonkin y CloudMade, https://leafletjs.com).

export const LEAFLET_VERSION = ${JSON.stringify(version)};
export const LEAFLET_JS = ${JSON.stringify(js)};
export const LEAFLET_CSS = ${JSON.stringify(css)};
`;
writeFileSync(join(raiz, 'src', 'components', 'mapa', 'leaflet.generado.ts'), salida);
console.log(`Leaflet ${version}: ${js.length + css.length} caracteres`);
