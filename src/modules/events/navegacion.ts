import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef } from 'react';
import * as WebBrowser from 'expo-web-browser';
import { Alert } from 'react-native';
import { t } from '../../i18n';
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
    evento.title || t('Evento'),
    web
      ? t('Muy pronto podrás ver aquí el detalle del evento, marcar que vas a asistir y buscar alojamiento cerca. Mientras tanto, puedes consultar su web oficial.')
      : t('Muy pronto podrás ver aquí el detalle del evento, marcar que vas a asistir y buscar alojamiento cerca.'),
    [
      { text: t('Cerrar'), style: 'cancel' },
      ...(web ? [{ text: t('Web oficial'), onPress: () => { WebBrowser.openBrowserAsync(web).catch(() => {}); } }] : []),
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

// ── Proponer eventos (F4.11) ──────────────────────────────────────────────────────────────────
// Formulario: ruta `app/mis-eventos/[id].tsx` con `nuevo` o el id del evento (deep link
// doctorlodgment://mis-eventos/nuevo), pantalla `screens/EventFormScreen.tsx`.
export const rutaFormEvento = (id: string | 'nuevo' = 'nuevo') => `/mis-eventos/${encodeURIComponent(id)}` as const;
export const abrirFormEvento = (id: string | 'nuevo' = 'nuevo') => router.push(rutaFormEvento(id));

// Propuestas creadas, editadas o retiradas: «Mis propuestas» y el detalle se recargan al volver a
// tener el foco; con `nueva`, la pestaña Congresos pasa a «Mis propuestas».
let versionPropuestas = 0;
let propuestaNueva = false;
export const avisarCambioPropuestas = (nueva = false) => {
  versionPropuestas += 1;
  if (nueva) propuestaNueva = true;
};
// ¿Se acaba de enviar una propuesta nueva? (solo responde true una vez).
export const tomarPropuestaNueva = (): boolean => {
  const hubo = propuestaNueva;
  propuestaNueva = false;
  return hubo;
};

export function useRecargaTrasPropuestas(recargar: () => void) {
  const vista = useRef(versionPropuestas);
  useFocusEffect(
    useCallback(() => {
      if (vista.current === versionPropuestas) return;
      vista.current = versionPropuestas;
      recargar();
    }, [recargar]),
  );
}
