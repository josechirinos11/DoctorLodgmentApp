import { router } from 'expo-router';

// Centro de notificaciones (F6.11): lista en `/notificaciones` (screens/NotificationsScreen.tsx;
// `?vista=sin-leer` abre solo las no leídas) y preferencias de aviso por tipo y canal en
// `/notificaciones/preferencias` (screens/NotificationPreferencesScreen.tsx). Deep links
// doctorlodgment://notificaciones... Se abren desde la campana de Inicio y desde Ajustes. El destino
// de cada notificación es `rutaDeNotificacion` de utils/push.ts (el mismo que su push).

export const abrirNotificaciones = (opciones: { soloNoLeidas?: boolean } = {}) =>
  router.push({ pathname: '/notificaciones', params: opciones.soloNoLeidas ? { vista: 'sin-leer' } : {} });

export const abrirPreferenciasNotificacion = () => router.push('/notificaciones/preferencias');

export const esVistaSinLeer = (vista: string | string[] | undefined) =>
  (Array.isArray(vista) ? vista[0] : vista) === 'sin-leer';
