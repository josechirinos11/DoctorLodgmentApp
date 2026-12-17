import { io } from 'socket.io-client';

import { API_URL } from '../config/entorno';
import { crearTiempoReal } from '../utils/tiempoReal';
import { almacenToken } from './sesion';

// Conexión única de tiempo real de la app (Socket.IO 4, F6.02): misma URL que la API, ruta
// /socket.io/ y el token en `auth` (nunca en la URL). En React Native solo WebSocket (sin
// long-polling). La abre y la cierra ChatProvider (src/context/ChatContext.tsx); las pantallas
// escuchan con `useChat().escuchar(evento, fn)`.
export const tiempoReal = crearTiempoReal({
  leerToken: () => almacenToken.actual(),
  crearSocket: (token) => io(API_URL, {
    path: '/socket.io',
    auth: { token },
    transports: ['websocket'],
    reconnectionDelayMax: 30000,
  }),
});
