// Enlaces de la web que abre la app (F10.03, enlaces universales / App Links). Lógica pura, sin
// React Native ni imports de valores: se prueba con `npm test` en Node. La usa
// `app/+native-intent.tsx`, que traduce cada enlace que recibe la app a su pantalla.
//
// - Dominio asociado: SOLO `app.doctorlodgment.com` (la web). Los ficheros .well-known los publica
//   DoctorLodgment_VPS (F10.02) desde `app-links/datos.json`; las rutas de ese fichero (iOS) y las
//   de `android.intentFilters` de app.json deben ser las de RUTAS_ENLACES (lo comprueba
//   test/enlaces.test.mjs con app.json).
// - El esquema propio `doctorlodgment://<ruta de la app>` sigue igual: esos enlaces no se tocan.
// - No se usa `new URL`: en Hermes no tiene `hostname`/`searchParams`.

export const DOMINIO_ENLACES = 'app.doctorlodgment.com';
export const WEB_ENLACES = `https://${DOMINIO_ENLACES}`;

// Rutas de la web que se abren en la app, como en `app-links/datos.json` del VPS. `exacta` = esa
// ruta; `prefijo` = todo lo que hay debajo (`/eventos/*`). En Android no se pueden excluir
// `/eventos/nuevo` ni `/eventos/<id>/editar` (iOS sí): llegan a la app y van a su formulario.
export const RUTAS_ENLACES: readonly { ruta: string; tipo: 'exacta' | 'prefijo' }[] = [
  { ruta: '/restablecer', tipo: 'exacta' },
  { ruta: '/verificar-email', tipo: 'exacta' },
  { ruta: '/alojamientos/', tipo: 'prefijo' },
  { ruta: '/eventos/', tipo: 'prefijo' },
  { ruta: '/medicos/', tipo: 'prefijo' },
  { ruta: '/grupos/', tipo: 'prefijo' },
  { ruta: '/publicaciones/', tipo: 'prefijo' },
  { ruta: '/mensajes/', tipo: 'prefijo' },
  { ruta: '/notificaciones', tipo: 'exacta' },
];

export type DestinoEnlace =
  // Pantalla de la app (ruta de expo-router, con su `?` si hace falta).
  | { tipo: 'app'; ruta: string; requiereSesion: boolean }
  // Enlace de la web que la app no sabe abrir: se abre en el navegador.
  | { tipo: 'web'; url: string }
  // No es un enlace de la web (esquema propio, ruta interna u otro dominio): se deja tal cual.
  | { tipo: 'sin-cambios' };

type Partes = { segmentos: string[]; consulta: Record<string, string> };

const decodificar = (texto: string): string | null => {
  try {
    return decodeURIComponent(texto.replace(/\+/g, ' '));
  } catch {
    return null;
  }
};

function leerConsulta(consulta: string): Record<string, string> {
  const valores: Record<string, string> = {};
  for (const par of consulta.replace(/^\?/, '').split('&')) {
    if (!par) continue;
    const i = par.indexOf('=');
    const clave = decodificar(i === -1 ? par : par.slice(0, i));
    const valor = decodificar(i === -1 ? '' : par.slice(i + 1));
    // Si una clave se repite, vale la primera (como URLSearchParams.get).
    if (clave && valor !== null && !(clave in valores)) valores[clave] = valor;
  }
  return valores;
}

// Partes de un enlace https de la web, o null si es de otro dominio o no es https.
function partesDeWeb(enlace: string): Partes | null {
  const m = /^https?:\/\/([^/?#]+)([^?#]*)(\?[^#]*)?/i.exec(enlace.trim());
  if (!m) return null;
  const host = m[1].toLowerCase().replace(/^[^@]*@/, '').replace(/:\d+$/, '');
  if (host !== DOMINIO_ENLACES) return null;
  const segmentos: string[] = [];
  for (const s of m[2].split('/')) {
    if (!s) continue;
    const d = decodificar(s);
    if (d === null) return { segmentos: ['%'], consulta: {} }; // ruta rota: no casa con nada
    segmentos.push(d);
  }
  return { segmentos, consulta: leerConsulta(m[3] ?? '') };
}

const conConsulta = (ruta: string, consulta: Record<string, string>, claves: readonly string[]) => {
  const pares = claves
    .filter((k) => consulta[k])
    .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(consulta[k])}`);
  return pares.length ? `${ruta}?${pares.join('&')}` : ruta;
};

// Un identificador de la web en una ruta de la app (las pantallas ya validan el formato y dan
// «no disponible»). Sin barras, puntos sueltos ni vacíos.
const esSegmento = (s: string | undefined): s is string => Boolean(s) && !/[/\\]/.test(s!) && s !== '.' && s !== '..';
const seg = (s: string) => encodeURIComponent(s);

// Pantalla de la app para una ruta de la web (segmentos ya decodificados), o null si no la hay.
function rutaDeApp({ segmentos, consulta }: Partes): { ruta: string; requiereSesion: boolean } | null {
  const [raiz, id, sub, ...resto] = segmentos;
  if (resto.length) return null;
  const conSesion = (ruta: string) => ({ ruta, requiereSesion: true });
  const valido = id === undefined || esSegmento(id);
  if (!valido) return null;

  switch (raiz) {
    case 'restablecer':
    case 'verificar-email':
      // Correos de recuperar la contraseña y de confirmar el email: funcionan sin sesión.
      return id === undefined ? { ruta: conConsulta(`/${raiz}`, consulta, ['token']), requiereSesion: false } : null;
    case 'alojamientos':
      // ?evento=<id>: la solicitud sale con las fechas del evento (como en la web).
      return id && sub === undefined ? conSesion(conConsulta(`/alojamiento/${seg(id)}`, consulta, ['evento'])) : null;
    case 'eventos':
      if (id === undefined) return conSesion('/events');
      if (id === 'nuevo') return sub === undefined ? conSesion('/mis-eventos/nuevo') : null;
      if (sub === undefined) return conSesion(`/evento/${seg(id)}`);
      return sub === 'editar' ? conSesion(`/mis-eventos/${seg(id)}`) : null;
    case 'medicos':
      if (id === undefined) return conSesion('/medicos');
      if (sub === undefined) return conSesion(`/medico/${seg(id)}`);
      return sub === 'seguidores' || sub === 'siguiendo' ? conSesion(`/medicos/${seg(id)}/${sub}`) : null;
    case 'grupos':
      if (id === undefined) return conSesion('/grupos');
      if (sub === undefined) return conSesion(`/grupos/${seg(id)}`);
      return sub === 'miembros' ? conSesion(`/grupos/${seg(id)}/miembros`) : null;
    case 'publicaciones':
      return id && sub === undefined ? conSesion(`/publicacion/${seg(id)}`) : null;
    case 'mensajes':
      if (id === undefined) return conSesion('/messages');
      return sub === undefined ? conSesion(`/mensajes/${seg(id)}`) : null;
    case 'notificaciones':
      return id === undefined ? conSesion('/notificaciones') : null;
    default:
      return null;
  }
}

// Qué hacer con un enlace que abre la app (`path` de `redirectSystemPath`: la URL completa o una
// ruta). Las rutas que piden sesión, sin ella, llevan al login (cada pantalla) y se recuerdan para
// volver tras entrar (ver crearDestinoPendiente).
export function resolverEnlace(enlace: unknown): DestinoEnlace {
  if (typeof enlace !== 'string') return { tipo: 'sin-cambios' };
  const partes = partesDeWeb(enlace);
  if (!partes) return { tipo: 'sin-cambios' };
  const destino = rutaDeApp(partes);
  if (destino) return { tipo: 'app', ...destino };
  // Enlace de la web que no tiene pantalla en la app (p. ej. una ruta nueva de la web que cae bajo
  // un prefijo asociado): se abre en el navegador.
  return { tipo: 'web', url: enlace.trim() };
}

// Destino de un enlace abierto sin sesión, para ir a él al iniciar sesión. Caduca a los 15 minutos
// (si se entra mucho después, no se salta a una pantalla que ya no se esperaba) y se usa una vez.
export const CADUCIDAD_DESTINO_MS = 15 * 60 * 1000;

export function crearDestinoPendiente(ahora: () => number = Date.now) {
  let pendiente: { ruta: string; hasta: number } | null = null;
  return {
    recordar(ruta: string) {
      pendiente = { ruta, hasta: ahora() + CADUCIDAD_DESTINO_MS };
    },
    // Devuelve la ruta (si no ha caducado) y la olvida.
    tomar(): string | null {
      const p = pendiente;
      pendiente = null;
      return p && ahora() <= p.hasta ? p.ruta : null;
    },
    olvidar() {
      pendiente = null;
    },
  };
}

export type DestinoPendiente = ReturnType<typeof crearDestinoPendiente>;

// Navegador (Custom Tabs) al que mandar en Android un enlace de la web que la app no abre. Hay que
// nombrar el paquete: si no, Android resuelve el enlace https con los App Links y vuelve a la app
// (bucle). Se prefiere el que elige expo-web-browser, luego el predeterminado; nunca la propia app.
export const PAQUETE_APP = 'com.doctorlodgment.app';

type Navegadores = {
  preferredBrowserPackage?: string | null;
  defaultBrowserPackage?: string | null;
  browserPackages?: readonly string[] | null;
};

export function paqueteNavegador(r: Navegadores | null | undefined): string | null {
  const candidatos = [r?.preferredBrowserPackage, r?.defaultBrowserPackage, ...(r?.browserPackages ?? [])];
  return candidatos.find((p): p is string => typeof p === 'string' && p.trim() !== '' && p !== PAQUETE_APP) ?? null;
}

// Defensa extra contra bucles: el mismo enlace no se manda al navegador dos veces en 5 segundos.
export const ESPERA_REPETIR_MS = 5000;

export function crearAntirrebote(ahora: () => number = Date.now) {
  let ultimo: { url: string; en: number } | null = null;
  return (url: string): boolean => {
    const t = ahora();
    if (ultimo && ultimo.url === url && t - ultimo.en < ESPERA_REPETIR_MS) return false;
    ultimo = { url, en: t };
    return true;
  };
}
