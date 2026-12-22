// Diccionario de inglés (F9.11): un fichero por zona de la app, como la web (F9.08). Si una misma
// clave está en dos ficheros, debe tener la misma traducción (lo comprueba scripts/revisar-i18n.mjs).
// Las traducciones de los textos que ya existen en la web se copian de allí (src/i18n/en/*.js de
// DoctorLodgmentFrontend) para que web y app digan lo mismo.
import alojamientos from './alojamientos';
import comun from './comun';
import cuenta from './cuenta';
import estancias from './estancias';
import eventos from './eventos';
import mensajes from './mensajes';
import social from './social';

export const FRAGMENTOS: Record<string, Record<string, string>> = { comun, cuenta, alojamientos, estancias, eventos, social, mensajes };

const en: Record<string, string> = Object.assign({}, ...Object.values(FRAGMENTOS));

export default en;
