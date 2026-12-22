import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { crearAntirrebote, crearDestinoPendiente, paqueteNavegador, resolverEnlace } from '../utils/enlaces';
import { almacenToken } from './sesion';

// Enlaces de la web que abre la app (F10.03). La lógica está en utils/enlaces.ts; aquí, lo que
// toca la parte nativa. Lo usa `app/+native-intent.tsx` (redirectSystemPath de expo-router).

// Pantalla a la que volver tras iniciar sesión cuando el enlace se abrió sin sesión. La toma
// AuthContext al entrar y la olvida al restaurar la sesión o al cerrarla.
export const destinoPendiente = crearDestinoPendiente();

// Abre en el navegador de la app (Custom Tabs / SFSafariViewController) un enlace de la web que la
// app no sabe abrir. NO se usa Linking.openURL y en Android se nombra el paquete del navegador: si
// no, con los App Links Android vuelve a mandar el enlace a la app (bucle, visto en el emulador).
// Sin navegador compatible no se abre nada (mejor que el bucle).
const puedeAbrir = crearAntirrebote();

export async function abrirEnNavegador(url: string): Promise<void> {
  if (!puedeAbrir(url)) return;
  try {
    if (Platform.OS === 'android') {
      const browserPackage = paqueteNavegador(await WebBrowser.getCustomTabsSupportingBrowsersAsync());
      if (!browserPackage) {
        console.warn('Enlace: no hay navegador para abrirlo');
        return;
      }
      await WebBrowser.openBrowserAsync(url, { browserPackage });
      return;
    }
    await WebBrowser.openBrowserAsync(url);
  } catch (error) {
    console.warn('Enlace: no se pudo abrir el navegador:', error);
  }
}

// Ruta de la app para un enlace recibido (`path`: la URL completa o una ruta). Devuelve:
// - la ruta de la pantalla si el enlace es de la web y la app la tiene;
// - el `path` tal cual si no es un enlace de la web (doctorlodgment://…, rutas internas);
// - con un enlace de la web sin pantalla, lo abre en el navegador y devuelve '/' al arrancar la
//   app (Inicio o login) o '' con la app abierta (expo-router no navega: se queda donde estaba).
export function rutaParaEnlace(path: string, initial: boolean): string {
  const destino = resolverEnlace(path);
  if (destino.tipo === 'sin-cambios') return path;
  if (destino.tipo === 'web') {
    void abrirEnNavegador(destino.url);
    return initial ? '/' : '';
  }
  // Sin sesión en memoria (al arrancar aún no se ha leído: AuthContext lo olvida si la restaura),
  // la pantalla manda al login y se vuelve aquí al entrar.
  if (destino.requiereSesion && !almacenToken.actual()) destinoPendiente.recordar(destino.ruta);
  return destino.ruta;
}
