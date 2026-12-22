import React, { useMemo } from 'react';
import { bboxDeZona, type Punto, RADIO_ZONA_M } from '../../utils/mapa';
import { t } from '../../i18n';
import MapaZonas from './MapaZonas';

// Zona aproximada de UN alojamiento (detalle, F2.10): un círculo de RADIO_ZONA_M, nunca una
// chincheta (la API solo publica una posición aproximada; la dirección exacta se comparte al
// confirmar la estancia). Es MapaZonas en modo fijo: no se arrastra (no roba el desplazamiento
// de la pantalla), solo tiene los botones de zoom.

type Props = {
  id: string;
  punto: Punto;
  titulo: string;
};

const nada = () => {};

const MapaZona = ({ id, punto: { lat, lng }, titulo }: Props) => {
  const puntos = useMemo(() => [{ id, titulo, lat, lng }], [id, titulo, lat, lng]);
  const encuadre = useMemo(() => bboxDeZona({ lat, lng }, RADIO_ZONA_M) || null, [lat, lng]);
  return (
    <MapaZonas
      puntos={puntos}
      encuadre={encuadre}
      cerca={null}
      claveBusqueda={`${id}:${encuadre}`}
      seleccionado={null}
      alSeleccionar={nada}
      alMover={nada}
      estatico
      etiqueta={t('Mapa con la zona aproximada del alojamiento')}
    />
  );
};

export default MapaZona;
