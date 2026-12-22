import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Colors from '../../constants/Colors';
import { t } from '../../i18n';
import { type MensajeDelMapa, type Punto, type PuntoMapa, RADIO_ZONA_M, VISTA_INICIAL, ZOOM_ZONAS } from '../../utils/mapa';
import { LEAFLET_CSS, LEAFLET_JS } from './leaflet.generado';
import MapaWeb, { type MapaWebRef, TESELAS } from './MapaWeb';
import { paginaMapa } from './paginaMapa';

// Mapa de zonas aproximadas (F2.09) con Leaflet y OpenStreetMap dentro de un WebView (MapaWeb):
// sin clave de Google Maps ni módulo nativo nuevo (react-native-webview ya va en la app). Ver la
// decisión en el plan de F2.09.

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
  // Puntos exactos en lugar de zonas aproximadas (F4.09: la sede de los eventos es pública).
  exactos?: boolean;
  // Sede de un evento (F4.10): chincheta fija junto a las zonas (entra en el encuadre).
  sede?: Punto | null;
};

const MapaZonas = ({
  puntos, encuadre, cerca, claveBusqueda, seleccionado, alSeleccionar, alMover, estatico = false, etiqueta: propia, exactos = false, sede = null,
}: Props) => {
  const etiqueta = propia ?? t('Mapa de los alojamientos encontrados (zonas aproximadas)');
  const web = useRef<MapaWebRef>(null);
  const [listo, setListo] = useState(false);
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
        exactos,
      }),
    [estatico, etiqueta, exactos],
  );

  const mandar = useCallback<MapaWebRef['mandar']>((m) => web.current?.mandar(m), []);

  // Zonas: en cada cambio de resultados; el encuadre, solo con una búsqueda nueva.
  useEffect(() => {
    if (!listo) return;
    const encuadrar = encuadrada.current !== claveBusqueda;
    encuadrada.current = claveBusqueda;
    mandar({ tipo: 'zonas', puntos, encuadre, cerca, encuadrar, sede });
  }, [listo, puntos, encuadre, cerca, claveBusqueda, mandar, sede]);

  useEffect(() => {
    if (listo) mandar({ tipo: 'seleccion', id: seleccionado });
  }, [listo, seleccionado, mandar]);

  const alCambiarListo = useCallback((v: boolean) => {
    if (v) encuadrada.current = null;
    setListo(v);
  }, []);

  const alMensaje = useCallback((m: MensajeDelMapa) => {
    if (m.tipo === 'movido') cb.current.alMover(m.bbox);
    else if (m.tipo === 'seleccion') cb.current.alSeleccionar(m.id);
  }, []);

  return <MapaWeb ref={web} html={html} etiqueta={etiqueta} alCambiarListo={alCambiarListo} alMensaje={alMensaje} />;
};

export default MapaZonas;
