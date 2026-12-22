import React, { forwardRef, useCallback, useImperativeHandle, useRef, useState } from 'react';
import { ActivityIndicator, Linking, StyleSheet, Text, View } from 'react-native';
import { WebView, type WebViewMessageEvent, type WebViewProps } from 'react-native-webview';
import Colors from '../../constants/Colors';
import { t } from '../../i18n';
import { configTeselas, leerMensajeMapa, type MensajeAlMapa, type MensajeDelMapa } from '../../utils/mapa';

// WebView común de los mapas (página de paginaMapa.ts): búsqueda y detalle (MapaZonas, F2.09/F2.10)
// y posición del anfitrión (MapaUbicacion, F2.12). Se ocupa de la seguridad (la página no navega
// nunca: los enlaces se abren fuera), de recargarla si Android mata su proceso y de la capa de
// «cargando» hasta que la página avisa con 'listo'.

// Proveedor de teselas configurable con EXPO_PUBLIC_MAPA_TESELAS y EXPO_PUBLIC_MAPA_ATRIBUCION
// (por defecto OSM, con su atribución visible).
export const TESELAS = configTeselas({
  teselas: process.env.EXPO_PUBLIC_MAPA_TESELAS,
  atribucion: process.env.EXPO_PUBLIC_MAPA_ATRIBUCION,
});

// Origen de la página: las teselas se piden con este Referer (la política de OSM pide
// identificar la app) y el User-Agent lleva «DoctorLodgment» al final.
const ORIGEN = 'https://doctorlodgment.com/';

export type MapaWebRef = { mandar: (m: MensajeAlMapa) => void };

type Props = {
  html: string;
  etiqueta: string;
  // true cuando la página está lista para recibir mensajes; false al (re)cargarse.
  alCambiarListo: (listo: boolean) => void;
  // Mensajes de la página que no son 'listo', 'enlace' ni 'error'.
  alMensaje: (m: MensajeDelMapa) => void;
};

// react-native-webview 14 declara `WebView<P = undefined>`: con TypeScript estricto sus props
// quedan en `never`. Se tipa aquí con sus props reales (mismo componente).
type WebViewRef = WebView<object>;
const WebViewMapa = WebView as unknown as React.ComponentType<WebViewProps & { ref?: React.Ref<WebViewRef> }>;

const MapaWeb = forwardRef<MapaWebRef, Props>(({ html, etiqueta, alCambiarListo, alMensaje }, ref) => {
  const web = useRef<WebViewRef>(null);
  const [listo, setListo] = useState(false);
  const [error, setError] = useState(false);
  const cb = useRef({ alCambiarListo, alMensaje });
  cb.current = { alCambiarListo, alMensaje };

  useImperativeHandle(ref, () => ({
    mandar: (m: MensajeAlMapa) => {
      web.current?.injectJavaScript(`window.dl && window.dl.recibir(${JSON.stringify(m)}); true;`);
    },
  }), []);

  const ponerListo = useCallback((v: boolean) => {
    setListo(v);
    cb.current.alCambiarListo(v);
  }, []);

  const recibir = useCallback((e: WebViewMessageEvent) => {
    const m = leerMensajeMapa(e.nativeEvent.data);
    if (!m) return;
    if (m.tipo === 'listo') {
      setError(false);
      ponerListo(true);
    } else if (m.tipo === 'enlace') Linking.openURL(m.url).catch(() => {});
    else if (m.tipo === 'error') {
      if (__DEV__) console.warn('[mapa]', m.mensaje);
    } else cb.current.alMensaje(m);
  }, [ponerListo]);

  // La página no navega nunca: cualquier enlace se abre fuera.
  const permitirCarga = useCallback(({ url }: { url: string }) => {
    if (url === 'about:blank' || url.startsWith(ORIGEN) || url.startsWith('data:')) return true;
    if (/^https:\/\//.test(url)) Linking.openURL(url).catch(() => {});
    return false;
  }, []);

  return (
    <View style={styles.marco}>
      <WebViewMapa
        ref={web}
        source={{ html, baseUrl: ORIGEN }}
        originWhitelist={['https://*', 'about:*', 'data:*']}
        onMessage={recibir}
        onShouldStartLoadWithRequest={permitirCarga}
        onLoadStart={() => ponerListo(false)}
        onError={() => setError(true)}
        // Si Android mata el proceso del WebView (poca memoria), se vuelve a cargar.
        onRenderProcessGone={() => web.current?.reload()}
        onContentProcessDidTerminate={() => web.current?.reload()}
        applicationNameForUserAgent="DoctorLodgment"
        javaScriptEnabled
        domStorageEnabled={false}
        setSupportMultipleWindows={false}
        allowsLinkPreview={false}
        allowFileAccess={false}
        geolocationEnabled={false}
        mediaPlaybackRequiresUserAction
        bounces={false}
        overScrollMode="never"
        style={styles.web}
        accessibilityLabel={etiqueta}
      />
      {!listo ? (
        <View style={styles.capa} pointerEvents="none">
          {error ? <Text style={styles.error}>{t('No se pudo cargar el mapa.')}</Text> : <ActivityIndicator size="large" color={Colors.primary} />}
        </View>
      ) : null}
    </View>
  );
});

MapaWeb.displayName = 'MapaWeb';

const styles = StyleSheet.create({
  marco: {
    flex: 1,
    backgroundColor: '#E8EBE4',
  },
  web: {
    flex: 1,
    backgroundColor: '#E8EBE4',
  },
  capa: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E8EBE4',
  },
  error: {
    color: Colors.textSecondary,
    fontSize: 15,
  },
});

export default MapaWeb;
