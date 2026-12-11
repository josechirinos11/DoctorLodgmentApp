import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef } from 'react';
import * as WebBrowser from 'expo-web-browser';
import { Alert } from 'react-native';
import type { Evento } from '../../types';

// Navegación desde la pestaña Congresos (F4.09) y demás listados de eventos.
//
// Detalle del evento (F4.10): ruta `app/evento/[id].tsx` (deep link doctorlodgment://evento/<id>),
// pantalla `screens/EventDetailScreen.tsx`. DETALLE_DISPONIBLE se deja como interruptor: a false,
// la tarjeta avisa y, si el evento tiene web oficial, ofrece abrirla.
export const DETALLE_DISPONIBLE = true;
export const rutaEvento = (id: string) => `/evento/${encodeURIComponent(id)}` as const;

// Alojamiento abierto desde «Alojamientos cerca» de un evento: con ?evento=<id> la solicitud sale
// con las fechas del evento y se envía vinculada a él (como /alojamientos/:id?evento= de la web).
export const abrirAlojamientoDeEvento = (alojamientoId: string, eventoId: string) =>
  router.push({ pathname: '/alojamiento/[id]', params: { id: alojamientoId, evento: eventoId } });

const esHttps = (url: unknown): url is string => typeof url === 'string' && /^https:\/\//i.test(url);

export function abrirEvento(evento: Pick<Evento, '_id' | 'title' | 'website'>) {
  if (DETALLE_DISPONIBLE) {
    router.push(rutaEvento(evento._id));
    return;
  }
  const web = esHttps(evento.website) ? evento.website : null;
  Alert.alert(
    evento.title || 'Evento',
    `Muy pronto podrás ver aquí el detalle del evento, marcar que vas a asistir y buscar alojamiento cerca.${web ? ' Mientras tanto, puedes consultar su web oficial.' : ''}`,
    [
      { text: 'Cerrar', style: 'cancel' },
      ...(web ? [{ text: 'Web oficial', onPress: () => { WebBrowser.openBrowserAsync(web).catch(() => {}); } }] : []),
    ],
  );
}

// Cambios de asistencia hechos en el detalle (F4.10): las listas de Congresos (montadas debajo)
// comparan esta versión al volver a tener el foco y, si ha cambiado, se recargan.
let versionAsistencia = 0;
export const avisarCambioAsistencia = () => {
  versionAsistencia += 1;
};

// En una lista de Congresos: `recargar` se llama al volver a la pestaña si la asistencia cambió.
export function useRecargaTrasAsistencia(recargar: () => void) {
  const vista = useRef(versionAsistencia);
  useFocusEffect(
    useCallback(() => {
      if (vista.current === versionAsistencia) return;
      vista.current = versionAsistencia;
      recargar();
    }, [recargar]),
  );
}
