// Conexión en tiempo real con la API (Socket.IO, F6.02; ROUTES_DESCRIPTION sección 33), como
// `src/api/tiempoReal.js` de la web (F6.07). Lógica pura, sin React Native ni socket.io-client: el
// socket lo crea `crearSocket(token)` (en la app, services/tiempoReal.ts; en los tests, uno falso)
// y el token se lee con `leerToken()`.
//
// - Solo escucha: los mensajes se envían y se marcan como leídos por REST.
// - `alEstado(fn)` avisa con true en CADA conexión (también al reconectar: los eventos perdidos no
//   se reenvían, hay que volver a pedir por REST) y con false al perderla.
// - Si el servidor da la sesión por cerrada (`sesion:cerrada`, o `connect_error` con
//   SESION_INVALIDA) no se reconecta con ese token. Si ya hay otro guardado (cambio de contraseña),
//   se conecta con el nuevo; si no, se queda sin conexión (las rutas REST cerrarán la sesión).

export const EVENTOS_TIEMPO_REAL = {
  mensaje: 'chat:mensaje',
  leido: 'chat:leido',
  // Notificaciones (F6.04; para F6.11): la nueva (forma de GET /notifications) y las marcadas como
  // leídas { ids (null = todas), readAt, noLeidas } en cualquier sesión del usuario.
  notificacionNueva: 'notificacion:nueva',
  notificacionLeida: 'notificacion:leida',
  sesionCerrada: 'sesion:cerrada',
} as const;

export type EventoTiempoReal = (typeof EVENTOS_TIEMPO_REAL)[Exclude<keyof typeof EVENTOS_TIEMPO_REAL, 'sesionCerrada'>];

// Eventos que se reparten a quien los escuche.
const REENVIADOS: EventoTiempoReal[] = [
  EVENTOS_TIEMPO_REAL.mensaje, EVENTOS_TIEMPO_REAL.leido,
  EVENTOS_TIEMPO_REAL.notificacionNueva, EVENTOS_TIEMPO_REAL.notificacionLeida,
];

// Lo que se usa del socket de socket.io-client.
export type SocketMinimo = {
  on(evento: string, fn: (...args: any[]) => void): unknown;
  off(): unknown;
  disconnect(): unknown;
};

export type TiempoReal = ReturnType<typeof crearTiempoReal>;

export function crearTiempoReal({ crearSocket, leerToken }: {
  crearSocket: (token: string) => SocketMinimo;
  leerToken: () => string | null;
}) {
  let socket: SocketMinimo | null = null;
  let tokenUsado: string | null = null;
  let activo = false; // la app pidió conexión (sesión abierta y en primer plano)
  let conectado = false;
  const oyentes = new Map<string, Set<(datos: any) => void>>();
  const oyentesEstado = new Set<(conectado: boolean) => void>();

  const avisarEstado = (valor: boolean) => {
    conectado = valor;
    for (const fn of [...oyentesEstado]) fn(valor);
  };

  const cerrarSocket = () => {
    if (!socket) return;
    const s = socket;
    socket = null;
    s.off();
    s.disconnect();
    if (conectado) avisarEstado(false);
  };

  // El servidor no acepta este token: fuera, y solo se vuelve con otro distinto.
  const sesionCerrada = () => {
    cerrarSocket();
    const actual = leerToken();
    if (activo && actual && actual !== tokenUsado) abrir();
  };

  function abrir() {
    const actual = leerToken();
    tokenUsado = actual;
    if (!actual) return;
    const s = crearSocket(actual);
    socket = s;
    // Un socket ya sustituido no avisa de nada.
    const propio = (fn: (...args: any[]) => void) => (...args: any[]) => { if (socket === s) fn(...args); };
    s.on('connect', propio(() => avisarEstado(true)));
    s.on('disconnect', propio(() => { if (conectado) avisarEstado(false); }));
    s.on('connect_error', propio((error: { data?: { code?: string } } | undefined) => {
      if (error?.data?.code === 'SESION_INVALIDA') sesionCerrada();
    }));
    s.on(EVENTOS_TIEMPO_REAL.sesionCerrada, propio(sesionCerrada));
    for (const evento of REENVIADOS) {
      s.on(evento, propio((datos: unknown) => { for (const fn of [...(oyentes.get(evento) ?? [])]) fn(datos); }));
    }
  }

  return {
    conectar() {
      activo = true;
      if (socket && tokenUsado === leerToken()) return;
      cerrarSocket();
      abrir();
    },
    desconectar() {
      activo = false;
      cerrarSocket();
      tokenUsado = null;
    },
    // El token guardado cambió (cambio de contraseña, cierre de sesión): se reconecta con el nuevo.
    tokenCambiado() {
      if (!activo || leerToken() === tokenUsado) return;
      cerrarSocket();
      abrir();
    },
    escuchar<T = unknown>(evento: EventoTiempoReal, fn: (datos: T) => void) {
      if (!oyentes.has(evento)) oyentes.set(evento, new Set());
      oyentes.get(evento)!.add(fn as (datos: unknown) => void);
      return () => { oyentes.get(evento)?.delete(fn as (datos: unknown) => void); };
    },
    alEstado(fn: (conectado: boolean) => void) {
      oyentesEstado.add(fn);
      return () => { oyentesEstado.delete(fn); };
    },
    get conectado() { return conectado; },
  };
}
