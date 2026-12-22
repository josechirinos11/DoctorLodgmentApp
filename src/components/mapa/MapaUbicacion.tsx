import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Colors from '../../constants/Colors';
import { t } from '../../i18n';
import { type MensajeDelMapa, type Punto, RADIO_ZONA_M, VISTA_INICIAL, ZOOM_CHINCHETA, ZOOM_ZONAS } from '../../utils/mapa';
import { LEAFLET_CSS, LEAFLET_JS } from './leaflet.generado';
import MapaWeb, { type MapaWebRef, TESELAS } from './MapaWeb';
import { paginaMapa } from './paginaMapa';

// Mapa del anfitrión para la posición EXACTA de su alojamiento (F2.12, como MapaUbicacion de la
// web en F2.07): una chincheta (aquí sí, porque solo la ve él) que se arrastra, o se pone tocando
// el mapa, y la zona pública guardada como círculo discontinuo (lo que ven los demás).
// `fijo`: vista previa sin gestos (dentro del formulario, para no robar el desplazamiento).

type Props = {
  punto: Punto | null;
  // Posición pública (aproximada) que tiene guardada ahora el alojamiento.
  zona: Punto | null;
  alCambiar?: (p: Punto) => void;
  fijo?: boolean;
  // Etiqueta de accesibilidad (por defecto, la del alojamiento; F4.11: la sede de un evento).
  etiqueta?: string;
};

const MapaUbicacion = ({ punto, zona, alCambiar, fijo = false, etiqueta: propia }: Props) => {
  const web = useRef<MapaWebRef>(null);
  const [listo, setListo] = useState(false);
  const cb = useRef(alCambiar);
  cb.current = alCambiar;
  const etiqueta = propia ?? (fijo
    ? t('Vista previa de la posición exacta del alojamiento')
    : t('Mapa para marcar la posición exacta del alojamiento: toca el mapa o arrastra la chincheta'));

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
        estatico: fijo,
        etiqueta,
        chincheta: true,
        zoomChincheta: ZOOM_CHINCHETA,
      }),
    [fijo, etiqueta],
  );

  const lat = punto?.lat;
  const lng = punto?.lng;
  const zLat = zona?.lat;
  const zLng = zona?.lng;
  useEffect(() => {
    if (!listo) return;
    web.current?.mandar({
      tipo: 'ubicacion',
      punto: lat !== undefined && lng !== undefined ? { lat, lng } : null,
      zona: zLat !== undefined && zLng !== undefined ? { lat: zLat, lng: zLng } : null,
    });
  }, [listo, lat, lng, zLat, zLng]);

  const alMensaje = useCallback((m: MensajeDelMapa) => {
    if (m.tipo === 'punto') cb.current?.({ lat: m.lat, lng: m.lng });
  }, []);

  return <MapaWeb ref={web} html={html} etiqueta={etiqueta} alCambiarListo={setListo} alMensaje={alMensaje} />;
};

export default MapaUbicacion;
