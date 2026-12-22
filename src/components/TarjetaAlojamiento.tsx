import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Image, PixelRatio, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Colors from '../constants/Colors';
import { t } from '../i18n';
import type { AlojamientoConAnfitrion } from '../types';
import { textoDistancia } from '../utils/busqueda';
import { miniatura } from '../utils/galeria';
import { esUrl, nombreCompleto } from '../utils/perfil';
import { lugarDe, textoHuespedes, textoTipoAlojamiento } from '../utils/perfilPublico';
import { mediasAlojamiento } from '../utils/valoraciones';
import AvatarUsuario from './AvatarUsuario';
import { LineaValoracion } from './Valoraciones';

// Tarjeta de un alojamiento en la búsqueda (F2.09): foto de portada (photos[0], miniatura de
// Cloudinary), tipo, título, valoración media (F3.10), zona, huéspedes, distancia («cerca de mí») y anfitrión. `compacta`
// = en horizontal, para la tarjeta flotante del mapa. Reutilizable en otros listados (F2.x).

type Props = {
  alojamiento: AlojamientoConAnfitrion;
  ancho: number; // ancho de la tarjeta en dp (para pedir la miniatura justa)
  alAbrir: (alojamiento: AlojamientoConAnfitrion) => void;
  alAbrirAnfitrion?: (id: string) => void;
  compacta?: boolean;
  // Texto de la distancia en lugar del de «cerca de mí» (F4.10: «A 1,2 km de la sede»).
  distancia?: string;
};

const LADO_COMPACTA = 96;
const PROPORCION = 0.56; // ~16:9

const TarjetaAlojamiento = ({ alojamiento: a, ancho, alAbrir, alAbrirAnfitrion, compacta = false, distancia }: Props) => {
  const foto = (a.photos ?? []).find(esUrl);
  const ladoFoto = compacta ? LADO_COMPACTA : ancho;
  const altoFoto = compacta ? LADO_COMPACTA : Math.round(ancho * PROPORCION);
  const url = foto
    ? miniatura(foto, PixelRatio.getPixelSizeForLayoutSize(ladoFoto), PixelRatio.getPixelSizeForLayoutSize(altoFoto))
    : null;
  const tipo = textoTipoAlojamiento(a.type);
  const lugar = lugarDe(a);
  const detalles = [textoHuespedes(a.maxGuests) && t('Hasta {huespedes}', { huespedes: textoHuespedes(a.maxGuests) }), distancia ?? textoDistancia(a.distanceKm)].filter(Boolean).join(' · ');
  const host = typeof a.host === 'object' && a.host ? a.host : null;
  const anfitrion = host ? nombreCompleto(host) || t('Médico sin nombre') : '';

  const medias = mediasAlojamiento(a.rating);
  const etiqueta = [a.title, tipo, medias && t('Valoración {valoracion}', { valoracion: medias.texto }), lugar, detalles, anfitrion && t('Anfitrión: {nombre}', { nombre: anfitrion })].filter(Boolean).join('. ');

  return (
    <View style={[styles.tarjeta, compacta && styles.tarjetaCompacta]}>
      <TouchableOpacity
        style={compacta ? styles.filaCompacta : undefined}
        onPress={() => alAbrir(a)}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel={etiqueta}
        accessibilityHint={t('Abre el alojamiento')}
      >
        {url ? (
          <Image source={{ uri: url }} style={[styles.foto, { width: compacta ? LADO_COMPACTA : '100%', height: altoFoto }, compacta && styles.fotoCompacta]} />
        ) : (
          <View style={[styles.foto, styles.sinFoto, { width: compacta ? LADO_COMPACTA : '100%', height: altoFoto }, compacta && styles.fotoCompacta]}>
            <Ionicons name="home-outline" size={compacta ? 30 : 40} color={Colors.accent} />
          </View>
        )}
        <View style={[styles.cuerpo, compacta && styles.cuerpoCompacta]}>
          {tipo ? <Text style={styles.chip}>{tipo}</Text> : null}
          <Text style={styles.titulo} numberOfLines={2}>{a.title}</Text>
          {medias ? <LineaValoracion media={medias.media} texto={medias.texto} /> : null}
          {lugar ? (
            <View style={styles.linea}>
              <Ionicons name="location-outline" size={15} color={Colors.textSecondary} />
              <Text style={styles.tenue} numberOfLines={1}>{lugar}</Text>
            </View>
          ) : null}
          {detalles ? (
            <View style={styles.linea}>
              <Ionicons name="people-outline" size={15} color={Colors.textSecondary} />
              <Text style={styles.tenue} numberOfLines={1}>{detalles}</Text>
            </View>
          ) : null}
        </View>
      </TouchableOpacity>
      {host && !compacta ? (
        <TouchableOpacity
          style={styles.anfitrion}
          onPress={alAbrirAnfitrion ? () => alAbrirAnfitrion(host._id) : undefined}
          disabled={!alAbrirAnfitrion}
          accessibilityRole="button"
          accessibilityLabel={t('Ver el perfil de {nombre}, anfitrión', { nombre: anfitrion })}
        >
          <AvatarUsuario usuario={host} tamano={30} />
          <Text style={styles.anfitrionNombre} numberOfLines={1}>{anfitrion}</Text>
          {host.isActive ? <Ionicons name="shield-checkmark" size={15} color={Colors.primaryDark} accessibilityLabel={t('Título verificado')} /> : null}
        </TouchableOpacity>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  tarjeta: {
    borderRadius: 14,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.divider,
    overflow: 'hidden',
  },
  tarjetaCompacta: {
    padding: 10,
    shadowColor: '#000000',
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 6,
  },
  filaCompacta: {
    flexDirection: 'row',
    gap: 12,
  },
  foto: {
    backgroundColor: Colors.surfaceGray,
  },
  fotoCompacta: {
    borderRadius: 10,
  },
  sinFoto: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  cuerpo: {
    padding: 12,
    gap: 4,
  },
  cuerpoCompacta: {
    flex: 1,
    padding: 0,
    justifyContent: 'center',
  },
  chip: {
    alignSelf: 'flex-start',
    color: Colors.primaryDark,
    fontSize: 12,
    fontWeight: '700',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: 'rgba(139, 195, 74, 0.2)',
  },
  titulo: {
    color: Colors.text,
    fontSize: 16,
    fontWeight: '700',
  },
  linea: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  tenue: {
    flex: 1,
    color: Colors.textSecondary,
    fontSize: 14,
  },
  anfitrion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.divider,
  },
  anfitrionNombre: {
    flexShrink: 1,
    color: Colors.text,
    fontSize: 14,
    fontWeight: '600',
  },
});

export default TarjetaAlojamiento;
