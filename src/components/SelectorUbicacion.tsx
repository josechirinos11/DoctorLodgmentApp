import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { ActivityIndicator, Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Colors from '../constants/Colors';
import { Medidas } from '../constants/Medidas';
import { ubicacionActual } from '../hooks/ubicacionActual';
import { t } from '../i18n';
import type { Lugar } from '../types';
import { mismoPunto, type Punto, redondearPunto, textoPunto } from '../utils/anfitrion';
import BuscadorLugar from './BuscadorLugar';
import MapaUbicacion from './mapa/MapaUbicacion';

// Posición exacta del alojamiento en el formulario del anfitrión (F2.12, como SelectorUbicacion de
// la web en F2.07). Solo la ve él; los demás ven una zona aproximada que la API calcula al guardar
// (F2.01). En el formulario hay una vista previa fija; para marcarla se abre el mapa a pantalla
// completa (un mapa arrastrable dentro del formulario le robaría el desplazamiento), con el
// buscador de direcciones (F2.02; si la API no lo tiene configurado, no sale), «Mi ubicación» y la
// chincheta, que se arrastra o se pone tocando el mapa. Se guarda con «Guardar cambios»/«Publicar».
// F4.11: la sede de un evento propuesto (pública, sin zona) lo usa con `textos`, `nota` y
// `alElegirLugar` (el lugar del buscador rellena la sede y el país si están vacíos).

export type TextosUbicacion = {
  etiqueta: string;
  info: string; // explicación de quién ve el punto
  iconoInfo: keyof typeof Ionicons.glyphMap;
  sinPunto: string;
  tituloModal: string;
  placeholder: string;
  quitar: string;
  mapa?: { fijo: string; editable: string }; // etiquetas de accesibilidad del mapa
};

// Funciones (no constantes): los textos salen en el idioma activo (F9.11).
const textosAlojamiento = (): TextosUbicacion => ({
  etiqueta: t('Ubicación en el mapa'),
  info: t('Solo tú ves el punto exacto. En la búsqueda y en el anuncio los demás solo verán una zona aproximada (un círculo de unos 600 m); el punto exacto y la dirección solo los ve el huésped con la estancia confirmada.'),
  iconoInfo: 'eye-off-outline',
  sinPunto: t('Sin ubicación: el alojamiento sale al buscar por ciudad, pero no en el mapa ni al buscar cerca de un sitio.'),
  tituloModal: t('Ubicación exacta'),
  placeholder: t('Busca la dirección o un lugar cercano…'),
  quitar: t('Quitar ubicación'),
});

type Props = {
  valor: Punto | null; // la del formulario
  guardada: Punto | null; // la que tiene guardada el alojamiento (o el evento)
  zona: Punto | null; // posición pública (aproximada) guardada; null sin zona (eventos)
  alCambiar: (p: Punto | null) => void;
  textos?: TextosUbicacion;
  // Sustituye al texto bajo la vista previa (punto marcado / pendiente de guardar).
  nota?: string;
  // Lugar elegido en el buscador, al pulsar «Usar este punto» (si se eligió alguno).
  alElegirLugar?: (lugar: Lugar) => void;
};

const textoSinPosicion = (motivo: 'permiso' | 'servicio' | 'fallo'): string => ({
  permiso: t('Para usar tu ubicación, permite que DoctorLodgment acceda a ella. También puedes buscar la dirección o tocar el mapa.'),
  servicio: t('La ubicación del teléfono está desactivada. Actívala, busca la dirección o toca el mapa.'),
  fallo: t('No se pudo saber dónde estás. Inténtalo de nuevo, busca la dirección o toca el mapa.'),
})[motivo];

const SelectorUbicacion = ({ valor, guardada, zona, alCambiar, textos: propios, nota, alElegirLugar }: Props) => {
  const textos = propios ?? textosAlojamiento();
  const [abierto, setAbierto] = useState(false);
  const [borrador, setBorrador] = useState<Punto | null>(null);
  const [lugar, setLugar] = useState<Lugar | null>(null);
  const [localizando, setLocalizando] = useState(false);
  const [aviso, setAviso] = useState('');
  const pendiente = !mismoPunto(valor, guardada);

  const abrir = () => {
    setBorrador(valor);
    setLugar(null);
    setAviso('');
    setAbierto(true);
  };

  const poner = (p: { lat: number; lng: number } | null | undefined) => {
    const punto = redondearPunto(p);
    if (punto) {
      setBorrador(punto);
      setAviso('');
    }
  };

  const miUbicacion = async () => {
    if (localizando) return;
    setLocalizando(true);
    setAviso('');
    const r = await ubicacionActual();
    setLocalizando(false);
    if (r.ok) poner(r);
    else setAviso(textoSinPosicion(r.motivo));
  };

  const usar = () => {
    if (!borrador) return;
    alCambiar(borrador);
    if (lugar) alElegirLugar?.(lugar);
    setAbierto(false);
  };

  const botonUbicacion = (
    <TouchableOpacity
      style={styles.botonUbicacion}
      onPress={miUbicacion}
      disabled={localizando}
      accessibilityRole="button"
      accessibilityLabel={t('Usar mi ubicación actual')}
    >
      {localizando ? <ActivityIndicator size="small" color={Colors.primaryDark} /> : <Ionicons name="locate" size={20} color={Colors.primaryDark} />}
      <Text style={styles.botonUbicacionTexto}>{t('Mi ubicación')}</Text>
    </TouchableOpacity>
  );

  return (
    <View style={styles.bloque}>
      <Text style={styles.etiqueta}>{textos.etiqueta}</Text>
      <View style={styles.info} accessibilityRole="text">
        <Ionicons name={textos.iconoInfo} size={20} color={Colors.info} />
        <Text style={styles.infoTexto}>{textos.info}</Text>
      </View>

      {valor ? (
        <View style={styles.vistaPrevia}>
          {/* Se desmonta con el mapa grande abierto: un solo WebView a la vez (memoria). */}
          {!abierto ? <MapaUbicacion punto={valor} zona={zona} fijo etiqueta={textos.mapa?.fijo} /> : null}
        </View>
      ) : null}

      <Text style={styles.ayuda} accessibilityLiveRegion="polite">
        {nota ?? (valor ? t('Punto marcado: {punto}.', { punto: textoPunto(valor) }) : textos.sinPunto)}
        {nota !== undefined || !pendiente ? '' : ` ${valor
          ? (zona ? t('Guarda los cambios para actualizar la zona pública (círculo discontinuo).') : t('Guarda los cambios para actualizar la zona pública.'))
          : t('Guarda los cambios para quitarla también de la búsqueda.')}`}
      </Text>

      <View style={styles.botones}>
        <TouchableOpacity style={styles.botonPrincipal} onPress={abrir} accessibilityRole="button">
          <Ionicons name="location-outline" size={18} color={Colors.textLight} />
          <Text style={styles.botonPrincipalTexto}>{valor ? t('Cambiar en el mapa') : t('Marcar en el mapa')}</Text>
        </TouchableOpacity>
        {valor ? (
          <TouchableOpacity style={styles.botonSecundario} onPress={() => alCambiar(null)} accessibilityRole="button">
            <Text style={styles.botonSecundarioTexto}>{textos.quitar}</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      <Modal visible={abierto} animationType="slide" onRequestClose={() => setAbierto(false)}>
        <SafeAreaView style={styles.pantalla} edges={['top', 'bottom']}>
          <View style={styles.cabecera}>
            <TouchableOpacity onPress={() => setAbierto(false)} style={styles.icono} accessibilityRole="button" accessibilityLabel={t('Cerrar sin cambiar')}>
              <Ionicons name="close" size={26} color={Colors.text} />
            </TouchableOpacity>
            <Text style={styles.titulo}>{textos.tituloModal}</Text>
            <View style={styles.icono} />
          </View>

          <View style={styles.buscador}>
            <BuscadorLugar
              texto=""
              soloLugares
              placeholder={textos.placeholder}
              alElegir={(l) => {
                setLugar(l);
                poner(l);
              }}
              alBuscarCiudad={() => {}}
              alLimpiar={() => {}}
              accesorio={botonUbicacion}
            />
            {aviso ? <Text style={styles.error} accessibilityLiveRegion="polite">{aviso}</Text> : null}
          </View>

          <View style={styles.mapa}>
            <MapaUbicacion punto={borrador} zona={zona} alCambiar={poner} etiqueta={textos.mapa?.editable} />
          </View>

          <View style={styles.pie}>
            <Text style={styles.ayuda} accessibilityLiveRegion="polite">
              {borrador
                ? t('Punto: {punto}. Arrastra la chincheta o toca el mapa para ajustarlo.', { punto: textoPunto(borrador) })
                : t('Busca la dirección, usa tu ubicación o toca el mapa para poner la chincheta.')}
            </Text>
            <View style={styles.botones}>
              <TouchableOpacity style={styles.botonSecundario} onPress={() => setAbierto(false)} accessibilityRole="button">
                <Text style={styles.botonSecundarioTexto}>{t('Cancelar')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.botonPrincipal, !borrador && styles.inactivo]}
                onPress={usar}
                disabled={!borrador}
                accessibilityRole="button"
              >
                <Text style={styles.botonPrincipalTexto}>{t('Usar este punto')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </SafeAreaView>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  bloque: {
    marginTop: 18,
    gap: 8,
  },
  etiqueta: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.text,
  },
  info: {
    flexDirection: 'row',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(33, 150, 243, 0.08)',
  },
  infoTexto: {
    flex: 1,
    color: Colors.text,
    fontSize: 13,
    lineHeight: 19,
  },
  vistaPrevia: {
    height: 190,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#E8EBE4',
  },
  ayuda: {
    fontSize: 13,
    color: Colors.textSecondary,
    lineHeight: 18,
  },
  error: {
    color: Colors.error,
    fontSize: 13,
    lineHeight: 18,
  },
  botones: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  botonPrincipal: {
    flexGrow: 1,
    flexDirection: 'row',
    gap: 6,
    minHeight: Medidas.altoControl,
    paddingHorizontal: 18,
    borderRadius: Medidas.altoControl / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primaryDark,
  },
  botonPrincipalTexto: {
    color: Colors.textLight,
    fontSize: 15,
    fontWeight: '600',
  },
  botonSecundario: {
    minHeight: Medidas.altoControl,
    paddingHorizontal: 18,
    borderRadius: Medidas.altoControl / 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.primaryDark,
  },
  botonSecundarioTexto: {
    color: Colors.primaryDark,
    fontSize: 15,
    fontWeight: '600',
  },
  inactivo: {
    opacity: 0.45,
  },
  pantalla: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  cabecera: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
  },
  titulo: {
    color: Colors.text,
    fontSize: 18,
    fontWeight: '700',
  },
  icono: {
    width: Medidas.botonIcono,
    height: Medidas.botonIcono,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buscador: { // medida-libre: contenedor del BuscadorLugar, no un campo
    padding: 12,
    gap: 6,
  },
  botonUbicacion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: Medidas.altoControl,
    paddingHorizontal: 12,
    borderRadius: Medidas.altoControl / 2,
    borderWidth: 1,
    borderColor: Colors.primaryDark,
  },
  botonUbicacionTexto: {
    color: Colors.primaryDark,
    fontSize: 14,
    fontWeight: '600',
  },
  mapa: {
    flex: 1,
  },
  pie: {
    padding: 12,
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.divider,
  },
});

export default SelectorUbicacion;
