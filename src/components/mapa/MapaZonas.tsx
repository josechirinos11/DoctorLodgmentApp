import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Linking, StyleSheet, Text, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import Colors from '../../constants/Colors';
import {
  configTeselas,
  leerMensajeMapa,
  type MensajeAlMapa,
  type Punto,
  type PuntoMapa,
  RADIO_ZONA_M,
  VISTA_INICIAL,
  ZOOM_ZONAS,
} from '../../utils/mapa';
import { LEAFLET_CSS, LEAFLET_JS } from './leaflet.generado';
import { paginaMapa } from './paginaMapa';

// Mapa de zonas aproximadas (F2.09) con Leaflet y OpenStreetMap dentro de un WebView: sin clave
// de Google Maps ni módulo nativo nuevo (react-native-webview ya va en la app). Ver la decisión en
// el plan de F2.09. Proveedor de teselas configurable con EXPO_PUBLIC_MAPA_TESELAS y
// EXPO_PUBLIC_MAPA_ATRIBUCION (por defecto OSM, con su atribución visible).

const TESELAS = configTeselas({
  teselas: process.env.EXPO_PUBLIC_MAPA_TESELAS,
  atribucion: process.env.EXPO_PUBLIC_MAPA_ATRIBUCION,
});

// Origen de la página: las teselas se piden con este Referer (la política de OSM pide
// identificar la app) y el User-Agent lleva «DoctorLodgment» al final.
const ORIGEN = 'https://doctorlodgment.com/';

type Props = {
  puntos: PuntoMapa[];
  // Rectángulo buscado ('oeste,sur,este,norte') o null para encuadrar los resultados.
  encuadre: string | null;
  // Posición del usuario con «cerca de mí» (se pinta como un punto azul).
  cerca: Punto | null;
  // Cambia cuando hay una búsqueda nueva (no al cargar más páginas): entonces se re-encuadra.
  claveBusqueda: string;
  seleccionado: string | null;
  alSeleccionar: (id: string | null) => void;
  // El usuario ha movido o acercado el mapa: bbox visible (para «Buscar en esta zona»).
  alMover: (bbox: string) => void;
  // Mapa fijo, sin arrastrar ni seleccionar (detalle del alojamiento: ver MapaZona.tsx).
  estatico?: boolean;
  etiqueta?: string;
};

const ETIQUETA = 'Mapa de los alojamientos encontrados (zonas aproximadas)';

const MapaZonas = ({
  puntos, encuadre, cerca, claveBusqueda, seleccionado, alSeleccionar, alMover, estatico = false, etiqueta = ETIQUETA,
}: Props) => {
  const web = useRef<WebView>(null);
  const [listo, setListo] = useState(false);
  const [error, setError] = useState(false);
  const encuadrada = useRef<string | null>(null);
  const cb = useRef({ alSeleccionar, alMover });
  cb.current = { alSeleccionar, alMover };

  const html = useMemo(
    () =>
      paginaMapa({
        leafletJs: LEAFLET_JS,
        leafletCss: LEAFLET_CSS,
        teselas: TESELAS,
        radioZonaM: RADIO_ZONA_M,
        zoomZonas: ZOOM_ZONAS,
        vistaInicial: VISTA_INICIAL,
        colores: { relleno: Colors.primary, borde: Colors.primaryDark, bordeActivo: Colors.secondary, tu: Colors.info },
        estatico,
        etiqueta,
      }),
    [estatico, etiqueta],
  );

  const mandar = useCallback((m: MensajeAlMapa) => {
    web.current?.injectJavaScript(`window.dl && window.dl.recibir(${JSON.stringify(m)}); true;`);
  }, []);

  // Zonas: en cada cambio de resultados; el encuadre, solo con una búsqueda nueva.
  useEffect(() => {
    if (!listo) return;
    const encuadrar = encuadrada.current !== claveBusqueda;
    encuadrada.current = claveBusqueda;
    mandar({ tipo: 'zonas', puntos, encuadre, cerca, encuadrar });
  }, [listo, puntos, encuadre, cerca, claveBusqueda, mandar]);

  useEffect(() => {
    if (listo) mandar({ tipo: 'seleccion', id: seleccionado });
  }, [listo, seleccionado, mandar]);

  const alMensaje = useCallback((e: WebViewMessageEvent) => {
    const m = leerMensajeMapa(e.nativeEvent.data);
    if (!m) return;
    if (m.tipo === 'listo') {
      encuadrada.current = null;
      setListo(true);
      setError(false);
    } else if (m.tipo === 'movido') cb.current.alMover(m.bbox);
    else if (m.tipo === 'seleccion') cb.current.alSeleccionar(m.id);
    else if (m.tipo === 'enlace') Linking.openURL(m.url).catch(() => {});
    else if (m.tipo === 'error' && __DEV__) console.warn('[mapa]', m.mensaje);
  }, []);

  // La página no navega nunca: cualquier enlace se abre fuera.
  const permitirCarga = useCallback(({ url }: { url: string }) => {
    if (url === 'about:blank' || url.startsWith(ORIGEN) || url.startsWith('data:')) return true;
    if (/^https:\/\//.test(url)) Linking.openURL(url).catch(() => {});
    return false;
  }, []);

  return (
    <View style={styles.marco}>
      <WebView
        ref={web}
        source={{ html, baseUrl: ORIGEN }}
        originWhitelist={['https://*', 'about:*', 'data:*']}
        onMessage={alMensaje}
        onShouldStartLoadWithRequest={permitirCarga}
        onLoadStart={() => setListo(false)}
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
          {error ? <Text style={styles.error}>No se pudo cargar el mapa.</Text> : <ActivityIndicator size="large" color={Colors.primary} />}
        </View>
      ) : null}
    </View>
  );
};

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
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E8EBE4',
  },
  error: {
    color: Colors.textSecondary,
    fontSize: 15,
  },
});

export default MapaZonas;
