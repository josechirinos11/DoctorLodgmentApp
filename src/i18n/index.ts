// Idiomas de la app (F9.11): español (por defecto) e inglés. Mismos criterios que la web (F9.08).
//
// Cómo funciona (lógica pura, sin React Native: la usan también `src/utils/*` y se prueba con node --test):
// - El texto en español ES la clave: `t('Guardar cambios')`. En español se devuelve tal cual y en
//   inglés se busca en el diccionario `src/i18n/en/` (si faltara, se ve el español, nunca una clave).
// - Variables con llaves: `t('Hola, {nombre}', { nombre })`. Singular/plural: `tn(n, '{n} noche', '{n} noches')`.
//   Frases con partes de React (negritas, enlaces): `tx()` de `src/i18n/react.tsx`.
// - El idioma se decide al arrancar (guardado → idiomas del dispositivo → español; ver
//   `src/context/IdiomaContext.tsx`) y se puede cambiar en Ajustes: entonces se vuelve a montar toda la
//   app. Por eso `t()` NUNCA se llama al cargar un módulo (una constante con `t()` se quedaría en el
//   idioma anterior): los textos de constantes van en funciones o en `porIdioma(() => ({ … }))`.
// - Las claves deben ser literales (sin `${}`): `scripts/revisar-i18n.mjs` comprueba que todas tienen
//   traducción, que no hay `t()` fuera de una función y que no quedan textos visibles sin pasar por
//   aquí (lo ejecuta `npm run test:logica`).
// - Fechas: Hermes no tiene `Intl.DisplayNames` y su `Intl.DateTimeFormat` depende del motor, así
//   que los meses y días salen de aquí (`mesCorto`, `mesLargo`, `diaSemanaCorto`), sin Intl.
import en from './en';
import erroresApiEn from './en/erroresApi';

export type Idioma = 'es' | 'en';
export const IDIOMAS: readonly Idioma[] = ['es', 'en'];
export const IDIOMA_POR_DEFECTO: Idioma = 'es';
// Nombre de cada idioma en su propio idioma (para el selector).
export const NOMBRES_IDIOMA: Record<Idioma, string> = { es: 'Español', en: 'English' }; // i18n-ignorar (cada uno en su idioma)
// Formato de fechas y números de cada idioma (inglés británico: día antes del mes, como la web).
export const LOCALES: Record<Idioma, string> = { es: 'es-ES', en: 'en-GB' };
// Clave del idioma elegido en el almacenamiento del dispositivo (AsyncStorage).
export const CLAVE_IDIOMA = 'doctorlodgment.idioma';

const DICCIONARIOS: Partial<Record<Idioma, Record<string, string>>> = { en };
const ERRORES_API: Partial<Record<Idioma, Record<string, string>>> = { en: erroresApiEn };

export const esIdioma = (valor: unknown): valor is Idioma => IDIOMAS.includes(valor as Idioma);

// Idioma de la app: el guardado si es válido; si no, el primero soportado de los del dispositivo
// (por orden de preferencia, p. ej. ['fr-FR', 'en-GB'] → en); si ninguno, español.
export function detectarIdioma({ guardado, dispositivo = [] }: { guardado?: string | null; dispositivo?: readonly (string | null | undefined)[] } = {}): Idioma {
  if (esIdioma(guardado)) return guardado;
  for (const etiqueta of dispositivo) {
    const base = String(etiqueta ?? '').toLowerCase().split(/[-_]/)[0];
    if (esIdioma(base)) return base;
  }
  return IDIOMA_POR_DEFECTO;
}

let idioma: Idioma = IDIOMA_POR_DEFECTO;

export const idiomaActual = (): Idioma => idioma;
export const locale = (): string => LOCALES[idioma];

// Cambia el idioma activo (al arrancar, desde Ajustes y en las pruebas). Quien lo llama debe volver
// a pintar la app (IdiomaContext la vuelve a montar entera).
export function fijarIdioma(nuevo: unknown): boolean {
  if (!esIdioma(nuevo) || nuevo === idioma) return false;
  idioma = nuevo;
  return true;
}

type Variables = Record<string, string | number | null | undefined>;

export function interpolar(texto: string, vars?: Variables): string {
  if (!vars) return texto;
  return texto.replace(/\{(\w+)\}/g, (todo, nombre: string) => (vars[nombre] === undefined || vars[nombre] === null ? todo : String(vars[nombre])));
}

// Traducción de un texto en español (la clave). `vars` sustituye las {llaves}.
export function t(texto: string, vars?: Variables): string {
  const traducido = idioma === IDIOMA_POR_DEFECTO ? texto : (DICCIONARIOS[idioma]?.[texto] ?? texto);
  return interpolar(traducido, vars);
}

// Singular (n === 1) o plural; `n` está siempre disponible como {n}.
export const tn = (n: number, uno: string, varios: string, vars?: Variables): string => t(n === 1 ? uno : varios, { n, ...vars }); // i18n-ignorar

// ¿Hay traducción para este texto en el idioma activo? (p. ej. para decidir entre un texto propio y
// el de la API).
export const tieneTraduccion = (texto: string): boolean =>
  idioma === IDIOMA_POR_DEFECTO || Object.prototype.hasOwnProperty.call(DICCIONARIOS[idioma] ?? {}, texto);

// Mensaje de un error de la API: en español, el de la API; en otro idioma, el texto traducido de su
// `code` si lo conocemos (src/i18n/en/erroresApi.ts, copia de la web) y si no, el de la API tal cual.
export function mensajeApi(mensaje: string, code?: string): string {
  if (idioma === IDIOMA_POR_DEFECTO || !code) return mensaje;
  return ERRORES_API[idioma]?.[code] ?? mensaje;
}

// Valor (objeto o array) con textos traducidos que se vuelve a calcular si cambia el idioma. Para
// constantes de módulo: `export const ESTADOS = porIdioma(() => ({ pendiente: t('Pendiente') }))`
// se usa igual que el objeto (`ESTADOS.pendiente`, `Object.entries(ESTADOS)`, `ESTADOS.map(…)`…).
export function porIdioma<T extends object>(crear: () => T): T {
  let cache: { idioma: Idioma; valor: T } | null = null;
  const valor = (): T => {
    if (!cache || cache.idioma !== idioma) cache = { idioma, valor: crear() };
    return cache.valor;
  };
  const destino = (Array.isArray(valor()) ? [] : {}) as T;
  return new Proxy(destino, {
    get: (_d, clave) => {
      const v = valor();
      const dato = Reflect.get(v, clave);
      return typeof dato === 'function' && Array.isArray(v) ? dato.bind(v) : dato;
    },
    has: (_d, clave) => Reflect.has(valor(), clave),
    ownKeys: () => Reflect.ownKeys(valor()),
    getOwnPropertyDescriptor: (d, clave) => {
      const descriptor = Reflect.getOwnPropertyDescriptor(valor(), clave);
      if (!descriptor) return undefined;
      // `length` de un array no es configurable en el destino: se respeta para no romper el Proxy.
      const fija = Reflect.getOwnPropertyDescriptor(d, clave);
      return { ...descriptor, configurable: fija ? fija.configurable : true };
    },
    set: () => false,
  });
}

// Meses y días (sin Intl). `mes` de 0 a 11; `dia` 0 = lunes … 6 = domingo.
const MESES_LARGOS: Record<Idioma, string[]> = {
  es: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'], // i18n-ignorar
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], // i18n-ignorar
};
const MESES_CORTOS: Record<Idioma, string[]> = {
  es: ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec'], // i18n-ignorar
};
const DIAS_CORTOS: Record<Idioma, string[]> = {
  es: ['L', 'M', 'X', 'J', 'V', 'S', 'D'],
  en: ['M', 'T', 'W', 'T', 'F', 'S', 'S'],
};
export const mesLargo = (mes: number): string => MESES_LARGOS[idioma][mes] ?? '';
export const mesCorto = (mes: number): string => MESES_CORTOS[idioma][mes] ?? '';
export const diaSemanaCorto = (dia: number): string => DIAS_CORTOS[idioma][dia] ?? '';
export const mesesLargos = (): string[] => [...MESES_LARGOS[idioma]];
export const diasSemanaCortos = (): string[] => [...DIAS_CORTOS[idioma]];

// Número con decimales con el separador del idioma (4,5 en español; 4.5 en inglés).
export function numeroDecimal(n: number, decimales = 1): string {
  const texto = n.toFixed(decimales);
  return idioma === 'es' ? texto.replace('.', ',') : texto;
}

// Ordenar textos según el idioma (`localeCompare` sí funciona en Hermes).
export const compararTextos = (a: string, b: string): number => a.localeCompare(b, idioma);
