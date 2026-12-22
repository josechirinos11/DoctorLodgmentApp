// Limpieza de lo que la app manda a Sentry (F9.10). Lógica pura, sin React Native ni el SDK: se prueba
// con `npm run test:logica`. La conecta con @sentry/react-native `src/services/capturaErrores.ts`.
//
// Mismo criterio que la API (F9.01) y la web (F9.07): región UE, nada que identifique a nadie. Se envía
// tipo, mensaje (sin emails, tokens, ids, coordenadas ni teléfonos) y pila del error, el móvil y el
// sistema (modelo, versión), la versión y build de la app, el entorno y las últimas peticiones a la API
// (método, ruta sin parámetros, código de respuesta y su X-Request-Id, para enlazar con el error de la
// API: etiqueta `peticion`). NUNCA usuario, IP, token, cuerpos, campos de formularios, contenido de
// mensajes, registros de consola, toques en pantalla, capturas ni la query de las URL (la búsqueda
// «Cerca de mí» lleva la ubicación).

export const MAX_MIGAS = 30;
const MAX_MARCOS = 100;

// Contextos del SDK que se conservan (móvil, sistema, app, motor JS, pila de componentes, idioma y zona).
const CONTEXTOS_PERMITIDOS = ['app', 'device', 'os', 'runtime', 'react', 'culture'];
// Datos de cada contexto que NO se envían aunque el SDK los ponga.
const CAMPOS_FUERA_CONTEXTO = ['device_name', 'name', 'id', 'device_unique_identifier', 'machine_id'];

// DSN válido de Sentry (https://<clave>@<host>/<proyecto>) o null.
export function leerDsn(dsn: string | undefined | null): string | null {
  const valor = String(dsn ?? '').trim();
  return /^https:\/\/[\w-]+@[\w.-]+(:\d+)?(\/[\w.-]+)*\/\d+$/.test(valor) ? valor : null;
}

// Quita de un texto libre lo que puede identificar a alguien o dar acceso (igual que la web).
export function limpiarTexto(texto: unknown, max = 1000): string {
  return String(texto ?? '')
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[email]')
    .replace(/\beyJ[\w-]+\.[\w-]+\.[\w-]*/g, '[token]')
    .replace(/\b(Bearer|Basic)\s+[\w.~+/=-]+/gi, '$1 [token]')
    .replace(/ExponentPushToken\[[^\]]*\]/g, '[token]')
    .replace(/(\b[a-z][\w+.-]*:\/\/[^\s?#'"]*)[?#][^\s'")]*/gi, '$1')
    .replace(/([?&][\w.-]+=)[^&\s'")]*/g, '$1[filtrado]')
    .replace(/\b[a-f0-9]{24}\b/gi, '[id]')
    .replace(/\b[\w-]{32,}\b/g, '[token]')
    .replace(/-?\b\d{1,3}\.\d{4,}\b/g, '[coordenada]')
    .replace(/\+?\d[\d \t]{7,}\d/g, '[número]') // i18n-ignorar (no se muestra: va a Sentry)
    .slice(0, max);
}

const segmentoLimpio = (s: string) =>
  /^[a-f0-9]{24}$/i.test(s) ? ':id' : /^[\w-]{32,}$/.test(s) || s.includes('@') ? ':token' : s;

// URL o ruta sin query ni hash y con los ids cambiados (sin `URL`: en Hermes no tiene `pathname`).
export function limpiarUrl(url: unknown): string {
  const sinQuery = String(url ?? '').split(/[?#]/)[0];
  const origen = /^[a-z][\w+.-]*:\/\/[^/]*/i.exec(sinQuery)?.[0] ?? '';
  const camino = sinQuery.slice(origen.length);
  return `${origen.replace(/\/\/[^@/]*@/, '//')}${camino.split('/').map(segmentoLimpio).join('/')}`;
}

// Errores que no se envían: los de la API (ya los registra el servidor; las peticiones quedan como
// migas con su id) y las cancelaciones.
export function debeIgnorarse(error: unknown): boolean {
  const nombre = (error as { name?: unknown } | null)?.name;
  return nombre === 'ErrorApi' || nombre === 'AxiosError' || nombre === 'CanceledError' || nombre === 'AbortError';
}

// Id para la cabecera X-Request-Id (la API acepta 8-64 caracteres [A-Za-z0-9._-]).
export function nuevoIdPeticion(aleatorio: () => number = Math.random): string {
  return `app-${Array.from({ length: 24 }, () => Math.floor(aleatorio() * 16).toString(16)).join('')}`;
}

// Tipos mínimos de lo que se toca del SDK (sin importar sus tipos: la lógica no depende de él).
type Datos = Record<string, unknown>;
export type Miga = { type?: string; category?: string; message?: string; level?: string; data?: Datos; [k: string]: unknown };
type Marco = { filename?: string; abs_path?: string; vars?: unknown; [k: string]: unknown };
type ValorExcepcion = { value?: string; stacktrace?: { frames?: Marco[] }; [k: string]: unknown };
export type Evento = {
  message?: string | { message?: string; formatted?: string; params?: unknown };
  exception?: { values?: ValorExcepcion[] };
  breadcrumbs?: Miga[] | { values?: Miga[] };
  user?: unknown;
  request?: unknown;
  extra?: unknown;
  server_name?: unknown;
  transaction?: string;
  tags?: Record<string, unknown>;
  contexts?: Record<string, unknown>;
  sdk?: Datos & { settings?: Datos };
  [k: string]: unknown;
};
// Lo que el SDK pasa como pista de una miga de red: la propia XMLHttpRequest.
type PistaMiga = { xhr?: { getResponseHeader?: (nombre: string) => string | null } } | undefined;

const limpiarMarco = (m: Marco): Marco => {
  const { vars: _vars, ...resto } = m;
  return {
    ...resto,
    ...(m.filename ? { filename: limpiarUrl(m.filename) } : {}),
    ...(m.abs_path ? { abs_path: limpiarUrl(m.abs_path) } : {}),
  };
};

// Contextos permitidos, sin nombres ni identificadores del aparato. La pila de componentes se limpia.
function limpiarContextos(contextos: Record<string, unknown> = {}): Record<string, unknown> {
  const salida: Record<string, unknown> = {};
  for (const clave of CONTEXTOS_PERMITIDOS) {
    const valor = contextos[clave];
    if (!valor || typeof valor !== 'object') continue;
    const copia: Datos = { ...(valor as Datos) };
    for (const campo of CAMPOS_FUERA_CONTEXTO) delete copia[campo];
    if (typeof copia.componentStack === 'string') copia.componentStack = limpiarTexto(copia.componentStack, 2000);
    salida[clave] = copia;
  }
  return salida;
}

// Crea los filtros del SDK (`beforeBreadcrumb` y `beforeSend`). Guarda el X-Request-Id del último fallo
// de la API (5xx) para ponerlo como etiqueta `peticion` en el siguiente error.
export function crearLimpiador() {
  let ultimaFallida: string | null = null;

  function antesDeMiga(miga: Miga | null, pista?: PistaMiga): Miga | null {
    if (!miga) return null;
    const categoria = miga.category ?? '';
    // Consola (puede llevar cualquier cosa) y toques en pantalla (textos de botones y campos): nunca.
    if (categoria === 'console' || categoria.startsWith('ui.') || categoria === 'touch' || miga.type === 'user') return null;
    const base = { type: miga.type, category: categoria, level: miga.level, timestamp: miga.timestamp };
    if (categoria === 'xhr' || categoria === 'fetch' || miga.type === 'http') {
      const datos = miga.data ?? {};
      const estado = typeof datos.status_code === 'number' ? datos.status_code : undefined;
      // Id de la petición: el que devuelve la API en la respuesta (o el ya anotado si se repasa la miga).
      let peticion: string | null = typeof datos.peticion === 'string' ? datos.peticion : null;
      try { peticion = pista?.xhr?.getResponseHeader?.('x-request-id') ?? peticion; } catch { /* sin cabeceras */ }
      if (peticion && !/^[\w.-]{8,64}$/.test(peticion)) peticion = null;
      if (peticion && estado !== undefined && estado >= 500) ultimaFallida = peticion;
      return {
        ...base,
        data: {
          method: typeof datos.method === 'string' ? datos.method : undefined,
          url: limpiarUrl(datos.url),
          ...(estado !== undefined ? { status_code: estado } : {}),
          ...(peticion ? { peticion } : {}),
        },
      };
    }
    if (categoria === 'navigation') {
      const datos = miga.data ?? {};
      return { ...base, data: { from: limpiarUrl(datos.from), to: limpiarUrl(datos.to) } };
    }
    return { ...base, ...(miga.message ? { message: limpiarTexto(miga.message, 300) } : {}) };
  }

  function antesDeEnviar<E extends Evento>(evento: E, pista?: { originalException?: unknown }): E | null {
    if (debeIgnorarse(pista?.originalException)) return null;
    const limpio: Evento = { ...evento };
    // Nada del usuario ni de su conexión. `infer_ip: never` pide a Sentry que no guarde la IP de origen
    // (además hay que activar «Prevent Storing of IP Addresses» en el proyecto).
    delete limpio.user;
    delete limpio.request;
    delete limpio.extra;
    delete limpio.server_name;
    limpio.sdk = { ...evento.sdk, settings: { ...evento.sdk?.settings, infer_ip: 'never' } };
    if (typeof limpio.message === 'string') limpio.message = limpiarTexto(limpio.message);
    else if (limpio.message) limpio.message = { formatted: limpiarTexto(limpio.message.formatted ?? limpio.message.message) };
    if (limpio.transaction) limpio.transaction = limpiarUrl(limpio.transaction);
    if (evento.exception?.values) {
      limpio.exception = {
        ...evento.exception,
        values: evento.exception.values.map((v) => ({
          ...v,
          ...(v.value !== undefined ? { value: limpiarTexto(v.value) } : {}),
          ...(v.stacktrace?.frames ? { stacktrace: { ...v.stacktrace, frames: v.stacktrace.frames.slice(-MAX_MARCOS).map(limpiarMarco) } } : {}),
        })),
      };
    }
    const migas = Array.isArray(evento.breadcrumbs) ? evento.breadcrumbs : evento.breadcrumbs?.values;
    if (migas) {
      const limpias = migas.map((m) => antesDeMiga(m)).filter((m): m is Miga => m !== null).slice(-MAX_MIGAS);
      limpio.breadcrumbs = Array.isArray(evento.breadcrumbs) ? limpias : { values: limpias };
    }
    const etiquetas = Object.fromEntries(Object.entries(evento.tags ?? {}).map(([k, v]) => [k, typeof v === 'string' ? limpiarTexto(v, 200) : v]));
    if (ultimaFallida && !etiquetas.peticion) etiquetas.peticion = ultimaFallida;
    limpio.tags = etiquetas;
    limpio.contexts = limpiarContextos(evento.contexts);
    return limpio as E;
  }

  return { antesDeMiga, antesDeEnviar };
}
