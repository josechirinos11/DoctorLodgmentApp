import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { router, usePathname } from 'expo-router';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Linking } from 'react-native';

import { notificacionesService } from '../services/notificaciones';
import {
  crearCanal, fijarFiltroPrimerPlano, leerPermiso, pedirPermiso, PUSH_DISPONIBLE, registrarDispositivo,
} from '../services/push';
import { alCambiarToken, almacenToken, describirError } from '../services/sesion';
import { idDe } from '../utils/chat';
import {
  debeMostrarAvisoPush, mostrarEnPrimerPlano, notificacionDePush, pospuestoHastaDesde, rutaDePush, type EstadoPermisoPush,
} from '../utils/push';
import { useAuth } from './AuthContext';
import { useChat } from './ChatContext';

// Notificaciones push en la app (F6.10). Va en app/_layout.tsx dentro de ChatProvider:
// - Crea el canal de Android al arrancar, pero NO pide permiso al abrir la app: lo pide el aviso
//   «Activa las notificaciones» de Inicio (AvisoPush), que antes explica para qué, o Ajustes.
// - Con sesión y permiso registra el dispositivo en la API: al entrar, en cada arranque, al volver
//   a primer plano tras activarlas en los ajustes del sistema y cuando cambia el token de sesión
//   (tras cambiar la contraseña la API borra todos los dispositivos). El logout lo da de baja
//   (AuthContext). Sin projectId de EAS (`PUSH_DISPONIBLE` falso) no hace nada.
// - Con la app abierta no muestra el push de chat del hilo que se está viendo (ChatContext.estaViendo).
// - Al tocar un aviso (también con la app cerrada) abre su pantalla (`rutaDePush`) y marca la
//   notificación como leída; si no hay sesión, espera a que se inicie.

const CLAVE_POSPUESTO = 'doctorlodgment.avisoPush.pospuestoHasta';

type PushContextType = {
  disponible: boolean;
  estado: EstadoPermisoPush | null; // null mientras se lee
  mostrarAviso: boolean;
  activar: () => Promise<EstadoPermisoPush | null>;
  posponerAviso: () => void;
  abrirAjustesSistema: () => void;
};

const PushContext = createContext<PushContextType | undefined>(undefined);

type Pendiente = { ruta: string | null; notificacion: string | null };

export const PushProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, isLoading, user } = useAuth();
  const { estaViendo } = useChat();
  const yo = isAuthenticated ? idDe(user) : '';
  const pathname = usePathname();
  const [estado, setEstado] = useState<EstadoPermisoPush | null>(null);
  const [pospuestoHasta, setPospuestoHasta] = useState<number | null>(null);
  const [cambiosToken, setCambiosToken] = useState(0);
  const [pendiente, setPendiente] = useState<Pendiente | null>(null);
  const atendidas = useRef(new Set<string>());
  const respuesta = Notifications.useLastNotificationResponse();

  // Con la app abierta, sin aviso del hilo que se está viendo.
  useEffect(() => {
    fijarFiltroPrimerPlano((data) => mostrarEnPrimerPlano(data, estaViendo));
    return () => fijarFiltroPrimerPlano(() => true);
  }, [estaViendo]);

  const refrescarPermiso = useCallback(() => {
    if (!PUSH_DISPONIBLE) return;
    leerPermiso().then(setEstado, () => setEstado('preguntar'));
  }, []);

  useEffect(() => {
    if (!PUSH_DISPONIBLE) return undefined;
    crearCanal().catch((error) => console.warn('Push: canal de Android:', describirError(error)));
    refrescarPermiso();
    AsyncStorage.getItem(CLAVE_POSPUESTO).then((v) => setPospuestoHasta(Number(v) || null), () => {});
    // Al volver de los ajustes del sistema el permiso puede haber cambiado.
    const sub = AppState.addEventListener('change', (e) => { if (e === 'active') refrescarPermiso(); });
    return () => sub.remove();
  }, [refrescarPermiso]);

  // Token de sesión nuevo (cambio de contraseña) → volver a registrar el dispositivo.
  useEffect(() => alCambiarToken(() => { if (almacenToken.actual()) setCambiosToken((n) => n + 1); }), []);

  useEffect(() => {
    if (!PUSH_DISPONIBLE || !yo || estado !== 'concedido') return;
    registrarDispositivo().catch((error) => console.warn('Push: registro del dispositivo:', describirError(error)));
  }, [yo, estado, cambiosToken]);

  // Aviso tocado (con la app abierta, en segundo plano o cerrada). Solo la acción por defecto.
  useEffect(() => {
    if (!respuesta || respuesta.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const id = respuesta.notification.request.identifier;
    if (atendidas.current.has(id)) return;
    atendidas.current.add(id);
    const data = respuesta.notification.request.content.data;
    setPendiente({ ruta: rutaDePush(data), notificacion: notificacionDePush(data) });
    Notifications.clearLastNotificationResponseAsync().catch(() => {});
  }, [respuesta]);

  // Se navega con sesión y cuando el arranque ya ha dejado la pantalla de carga (si no, la
  // redirección inicial a /home taparía la del aviso).
  useEffect(() => {
    if (!pendiente || isLoading || !yo || pathname === '/' || pathname === '/login') return;
    setPendiente(null);
    if (pendiente.notificacion) {
      notificacionesService.marcarLeida(pendiente.notificacion)
        .catch((error) => console.warn('Push: marcar leída:', describirError(error)));
    }
    if (pendiente.ruta && pendiente.ruta !== pathname) router.push(pendiente.ruta as never);
  }, [pendiente, isLoading, yo, pathname]);

  const activar = useCallback(async () => {
    if (!PUSH_DISPONIBLE) return null;
    try {
      const nuevo = await pedirPermiso();
      setEstado(nuevo);
      return nuevo;
    } catch (error) {
      console.warn('Push: permiso:', describirError(error));
      return null;
    }
  }, []);

  const posponerAviso = useCallback(() => {
    const hasta = pospuestoHastaDesde();
    setPospuestoHasta(hasta);
    AsyncStorage.setItem(CLAVE_POSPUESTO, String(hasta)).catch(() => {});
  }, []);

  const abrirAjustesSistema = useCallback(() => {
    Linking.openSettings().catch(() => {});
  }, []);

  const valor = useMemo<PushContextType>(() => ({
    disponible: PUSH_DISPONIBLE,
    estado,
    mostrarAviso: PUSH_DISPONIBLE && Boolean(yo) && debeMostrarAvisoPush(estado, pospuestoHasta),
    activar,
    posponerAviso,
    abrirAjustesSistema,
  }), [estado, pospuestoHasta, yo, activar, posponerAviso, abrirAjustesSistema]);

  return <PushContext.Provider value={valor}>{children}</PushContext.Provider>;
};

export const usePush = () => {
  const context = useContext(PushContext);
  if (context === undefined) throw new Error('usePush debe usarse dentro de PushProvider'); // i18n-ignorar (error de programación, no se muestra)
  return context;
};
