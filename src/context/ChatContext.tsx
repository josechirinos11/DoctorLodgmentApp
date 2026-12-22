import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import { chatService } from '../services/chat';
import { alCambiarToken } from '../services/sesion';
import { tiempoReal } from '../services/tiempoReal';
import type { EventoLeido, Mensaje } from '../types';
import { idDe, SONDEO_NO_LEIDOS } from '../utils/chat';
import { EVENTOS_TIEMPO_REAL, type TiempoReal } from '../utils/tiempoReal';
import { useAuth } from './AuthContext';

// Chat en tiempo real (F6.09, como `src/chat.jsx` de la web F6.07). Va en app/_layout.tsx, dentro
// de AuthProvider:
// - Abre el socket con sesión y la app en primer plano; lo cierra al cerrar sesión y al pasar a
//   segundo plano (ahorra batería: ahí avisa el push, F6.10). Al volver se reconecta y, como en
//   cada (re)conexión, `conexiones` sube: las pantallas vuelven a pedir por REST lo que se perdió.
// - Si cambia el token (cambio de contraseña) se reconecta con el nuevo.
// - Total sin leer para el globo de la pestaña: GET /chat/unread al conectar, +1 con cada
//   chat:mensaje que recibo (salvo el del hilo que estoy viendo) y otra vez GET tras leer
//   (chat:leido propio o `refrescarNoLeidos`). Sin socket, se pide cada SONDEO_NO_LEIDOS.
// - `fijarConversacionVisible(id)`: el hilo abierto en pantalla (null al salir). Sirve para no
//   contar sus mensajes y, en F6.10, para no mostrar el push de esa conversación (`estaViendo`).
type ChatContextType = {
  conectado: boolean;
  conexiones: number;
  noLeidos: number;
  appActiva: boolean;
  refrescarNoLeidos: () => void;
  escuchar: TiempoReal['escuchar'];
  fijarConversacionVisible: (usuarioId: string | null) => void;
  estaViendo: (usuarioId: string) => boolean;
};

const ChatContext = createContext<ChatContextType | undefined>(undefined);

const estaActiva = (estado: AppStateStatus) => estado === 'active';

// Ejecuta fn cada `ms` (null = nunca) solo con la app en primer plano.
export function useSondeo(fn: () => void, ms: number | null) {
  const fnRef = useRef(fn);
  fnRef.current = fn;
  useEffect(() => {
    if (!ms) return undefined;
    const id = setInterval(() => {
      if (estaActiva(AppState.currentState)) fnRef.current();
    }, ms);
    return () => clearInterval(id);
  }, [ms]);
}

export const ChatProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, user } = useAuth();
  const yo = isAuthenticated ? idDe(user) : '';
  const [appActiva, setAppActiva] = useState(() => estaActiva(AppState.currentState));
  const [conectado, setConectado] = useState(tiempoReal.conectado);
  const [conexiones, setConexiones] = useState(0); // sube en cada (re)conexión
  const [noLeidos, setNoLeidos] = useState(0);
  const visible = useRef<string | null>(null);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (estado) => setAppActiva(estaActiva(estado)));
    return () => sub.remove();
  }, []);

  useEffect(() => tiempoReal.alEstado((valor) => {
    setConectado(valor);
    if (valor) setConexiones((n) => n + 1);
  }), []);

  useEffect(() => alCambiarToken(() => tiempoReal.tokenCambiado()), []);

  useEffect(() => {
    if (!yo || !appActiva) {
      tiempoReal.desconectar();
      return undefined;
    }
    tiempoReal.conectar();
    return () => tiempoReal.desconectar();
  }, [yo, appActiva]);

  const yoRef = useRef(yo);
  yoRef.current = yo;
  const refrescarNoLeidos = useCallback(() => {
    if (!yoRef.current) return;
    chatService.noLeidos().then((r) => { if (yoRef.current) setNoLeidos(r?.total ?? 0); }, () => {});
  }, []);

  // Al entrar, en cada (re)conexión y al volver a primer plano; a 0 al cerrar sesión.
  useEffect(() => {
    if (!yo) {
      setNoLeidos(0);
      return;
    }
    if (appActiva) refrescarNoLeidos();
  }, [yo, appActiva, conexiones, refrescarNoLeidos]);
  useSondeo(refrescarNoLeidos, yo && appActiva && !conectado ? SONDEO_NO_LEIDOS : null);

  useEffect(() => tiempoReal.escuchar<Mensaje>(EVENTOS_TIEMPO_REAL.mensaje, (m) => {
    if (!yo || idDe(m?.receiver) !== yo) return;
    if (visible.current && visible.current === idDe(m.sender)) return; // el hilo abierto lo marca
    setNoLeidos((n) => n + 1);
  }), [yo]);
  useEffect(() => tiempoReal.escuchar<EventoLeido>(EVENTOS_TIEMPO_REAL.leido, (e) => {
    if (yo && idDe(e?.lector) === yo) refrescarNoLeidos();
  }), [yo, refrescarNoLeidos]);

  const fijarConversacionVisible = useCallback((usuarioId: string | null) => { visible.current = usuarioId; }, []);
  const estaViendo = useCallback(
    (usuarioId: string) => visible.current === usuarioId && estaActiva(AppState.currentState),
    [],
  );

  const valor = useMemo<ChatContextType>(() => ({
    conectado,
    conexiones,
    noLeidos,
    appActiva,
    refrescarNoLeidos,
    escuchar: tiempoReal.escuchar,
    fijarConversacionVisible,
    estaViendo,
  }), [conectado, conexiones, noLeidos, appActiva, refrescarNoLeidos, fijarConversacionVisible, estaViendo]);

  return <ChatContext.Provider value={valor}>{children}</ChatContext.Provider>;
};

export const useChat = () => {
  const context = useContext(ChatContext);
  if (context === undefined) throw new Error('useChat debe usarse dentro de ChatProvider'); // i18n-ignorar (error de programación, no se muestra)
  return context;
};
