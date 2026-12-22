import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { notificacionesService } from '../services/notificaciones';
import type { EventoNotificacionLeida, Notificacion } from '../types';
import { idDe } from '../utils/chat';
import { noLeidasDeEvento, SONDEO_NOTIFICACIONES, sinLeer } from '../utils/notificaciones';
import { EVENTOS_TIEMPO_REAL } from '../utils/tiempoReal';
import { useAuth } from './AuthContext';
import { useChat, useSondeo } from './ChatContext';

// Total de notificaciones sin leer para la campana de Inicio (F6.11, como `src/notificaciones.jsx`
// de la web F6.08). Va en app/_layout.tsx dentro de ChatProvider y usa su conexión en tiempo real:
// - GET /notifications/unread al entrar, en cada (re)conexión del socket y al volver la app a
//   primer plano (los eventos perdidos no se reenvían); a 0 al cerrar sesión.
// - +1 con cada notificacion:nueva; con notificacion:leida (de cualquier sesión), su `noLeidas`.
// - Sin socket y con la app activa, se vuelve a pedir cada SONDEO_NOTIFICACIONES (respaldo).
type NotificacionesContextType = {
  noLeidas: number;
  setNoLeidas: (n: number) => void;
  refrescar: () => void;
};

const NotificacionesContext = createContext<NotificacionesContextType | undefined>(undefined);

export const NotificacionesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, user } = useAuth();
  const yo = isAuthenticated ? idDe(user) : '';
  const { conectado, conexiones, appActiva, escuchar } = useChat();
  const [noLeidas, setNoLeidasEstado] = useState(0);

  const yoRef = useRef(yo);
  yoRef.current = yo;
  // Las respuestas que llegan tras cerrar sesión no pintan nada.
  const setNoLeidas = useCallback((n: number) => {
    if (yoRef.current) setNoLeidasEstado(Math.max(0, n));
  }, []);
  const refrescar = useCallback(() => {
    if (!yoRef.current) return;
    notificacionesService.noLeidas().then((r) => setNoLeidas(r?.total ?? 0), () => {});
  }, [setNoLeidas]);

  useEffect(() => {
    if (!yo) {
      setNoLeidasEstado(0);
      return;
    }
    if (appActiva) refrescar();
  }, [yo, appActiva, conexiones, refrescar]);
  useSondeo(refrescar, yo && appActiva && !conectado ? SONDEO_NOTIFICACIONES : null);

  useEffect(() => escuchar<Notificacion>(EVENTOS_TIEMPO_REAL.notificacionNueva, (n) => {
    if (yoRef.current && sinLeer(n)) setNoLeidasEstado((v) => v + 1);
  }), [escuchar]);
  useEffect(() => escuchar<EventoNotificacionLeida>(EVENTOS_TIEMPO_REAL.notificacionLeida, (e) => {
    const total = noLeidasDeEvento(e);
    if (total == null) refrescar();
    else setNoLeidas(total);
  }), [escuchar, refrescar, setNoLeidas]);

  const valor = useMemo<NotificacionesContextType>(
    () => ({ noLeidas, setNoLeidas, refrescar }),
    [noLeidas, setNoLeidas, refrescar],
  );
  return <NotificacionesContext.Provider value={valor}>{children}</NotificacionesContext.Provider>;
};

export const useNotificaciones = () => {
  const context = useContext(NotificacionesContext);
  if (context === undefined) throw new Error('useNotificaciones debe usarse dentro de NotificacionesProvider'); // i18n-ignorar (error de programación, no se muestra)
  return context;
};
