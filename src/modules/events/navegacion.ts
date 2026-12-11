import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Alert } from 'react-native';
import type { Evento } from '../../types';

// Navegación desde la pestaña Congresos (F4.09) y demás listados de eventos.
//
// Detalle del evento (F4.10): ruta `app/evento/[id].tsx` (deep link doctorlodgment://evento/<id>).
// Hasta que exista, DETALLE_DISPONIBLE = false: la tarjeta avisa y, si el evento tiene web
// oficial, ofrece abrirla. Al crear la pantalla basta con poner el interruptor a true.
export const DETALLE_DISPONIBLE = false;
export const rutaEvento = (id: string) => `/evento/${encodeURIComponent(id)}` as const;

const esHttps = (url: unknown): url is string => typeof url === 'string' && /^https:\/\//i.test(url);

export function abrirEvento(evento: Pick<Evento, '_id' | 'title' | 'website'>) {
  if (DETALLE_DISPONIBLE) {
    // `as never`: con typedRoutes la ruta no existe hasta F4.10 (quitarlo al crearla).
    router.push(rutaEvento(evento._id) as never);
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
