import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Image, PixelRatio, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Colors from '../constants/Colors';
import { t } from '../i18n';
import type { Especialidad, Evento } from '../types';
import {
  especialidadesEvento, lugarEvento, momentoEvento, TEXTO_ESTADO_EVENTO, TEXTO_MODALIDAD, TEXTO_TIPO_EVENTO, textoAsistentes,
  textoFechasEvento,
} from '../utils/eventos';
import { miniatura } from '../utils/galeria';
import { esUrl } from '../utils/perfil';

// Tarjeta de un evento en la pestaña Congresos (F4.09), con los criterios de TarjetaEvento.jsx de
// la web: portada (miniatura de Cloudinary, 16:9), tipo, modalidad, «Cancelado»/«En curso»,
// título, fechas (días UTC), lugar, especialidades (nombres del catálogo) y asistentes (F4.03).
// Sin precio: el producto no lo tiene. `compacta` = en horizontal, para la tarjeta flotante del mapa.
// F4.11 («Mis propuestas»): `propuesta` pone el estado (pendiente, publicado, rechazado...) en lugar
// de los asistentes y `extra` añade contenido debajo (explicación y botones Editar/Retirar).

type Props = {
  evento: Evento;
  ancho: number; // ancho de la tarjeta en dp (para pedir la miniatura justa)
  catalogo: Especialidad[] | null;
  alAbrir: (evento: Evento) => void;
  compacta?: boolean;
  propuesta?: boolean;
  extra?: React.ReactNode;
};

const LADO_COMPACTA = 96;
const PROPORCION = 9 / 16;
const MAX_CHIPS = 3;

const TarjetaEvento = ({ evento: e, ancho, catalogo, alAbrir, compacta = false, propuesta = false, extra }: Props) => {
  const [fallo, setFallo] = useState(false);
  const anchoFoto = compacta ? LADO_COMPACTA : ancho;
  const altoFoto = compacta ? LADO_COMPACTA : Math.round(ancho * PROPORCION);
  const url = esUrl(e.coverImage) && !fallo
    ? miniatura(e.coverImage, PixelRatio.getPixelSizeForLayoutSize(anchoFoto), PixelRatio.getPixelSizeForLayoutSize(altoFoto))
    : null;
  const cancelado = e.status === 'cancelado';
  const momento = momentoEvento(e);
  const enCurso = !cancelado && momento === 'en_curso';
  const textoVoy = momento === 'terminado' ? t('Fuiste') : t('Vas a asistir');
  const tipo = TEXTO_TIPO_EVENTO[e.type] ?? t('Evento');
  const modalidad = e.modality && e.modality !== 'presencial' ? TEXTO_MODALIDAD[e.modality] : '';
  const fechas = textoFechasEvento(e);
  const lugar = lugarEvento(e);
  const especialidades = especialidadesEvento(e, catalogo);
  const asistentes = textoAsistentes(e.attendeesCount);
  const estado = propuesta ? TEXTO_ESTADO_EVENTO[e.status] ?? '' : '';
  const etiqueta = [
    e.title, tipo, modalidad, propuesta ? t('Estado: {estado}', { estado }) : cancelado ? t('Cancelado') : enCurso ? t('En curso') : '', fechas, lugar,
    especialidades.length ? t('Especialidades: {lista}', { lista: especialidades.join(', ') }) : '', propuesta ? '' : asistentes, !propuesta && e.attending ? textoVoy : '',
  ].filter(Boolean).join('. ');

  const tarjeta = (
    <TouchableOpacity
      style={[styles.tarjeta, compacta && styles.tarjetaCompacta, compacta && styles.filaCompacta, extra ? styles.sinBorde : null]}
      onPress={() => alAbrir(e)}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      accessibilityHint={t('Abre el evento')}
    >
      {url ? (
        <Image
          source={{ uri: url }}
          onError={() => setFallo(true)}
          style={[styles.foto, { width: compacta ? LADO_COMPACTA : '100%', height: altoFoto }, compacta && styles.fotoCompacta]}
        />
      ) : (
        <View style={[styles.foto, styles.sinFoto, { width: compacta ? LADO_COMPACTA : '100%', height: altoFoto }, compacta && styles.fotoCompacta]}>
          <Ionicons name="calendar-outline" size={compacta ? 30 : 40} color={Colors.accent} />
        </View>
      )}
      <View style={[styles.cuerpo, compacta && styles.cuerpoCompacta]}>
        <View style={styles.chips}>
          <Text style={styles.chip}>{tipo}</Text>
          {modalidad ? <Text style={[styles.chip, styles.chipNeutro]}>{modalidad}</Text> : null}
          {propuesta && estado ? <Text style={[styles.chip, ESTILO_ESTADO[e.status]]}>{estado}</Text> : null}
          {!propuesta && cancelado ? <Text style={[styles.chip, styles.chipPeligro]}>{t('Cancelado')}</Text> : null}
          {!propuesta && enCurso ? <Text style={[styles.chip, styles.chipPronto]}>{t('En curso')}</Text> : null}
        </View>
        <Text style={styles.titulo} numberOfLines={2}>{e.title}</Text>
        {fechas ? (
          <View style={styles.linea}>
            <Ionicons name="calendar-outline" size={15} color={Colors.textSecondary} />
            <Text style={styles.tenue} numberOfLines={1}>{fechas}</Text>
          </View>
        ) : null}
        {lugar ? (
          <View style={styles.linea}>
            <Ionicons name={e.modality === 'online' ? 'videocam-outline' : 'location-outline'} size={15} color={Colors.textSecondary} />
            <Text style={styles.tenue} numberOfLines={1}>{lugar}</Text>
          </View>
        ) : null}
        {!compacta && especialidades.length > 0 ? (
          <View style={styles.chips}>
            {especialidades.slice(0, MAX_CHIPS).map((nombre) => <Text key={nombre} style={styles.especialidad} numberOfLines={1}>{nombre}</Text>)}
            {especialidades.length > MAX_CHIPS ? <Text style={styles.especialidad}>{`+${especialidades.length - MAX_CHIPS}`}</Text> : null}
          </View>
        ) : null}
        {!compacta && !propuesta ? (
          <View style={styles.pie}>
            <Ionicons name="people-outline" size={16} color={Colors.textSecondary} />
            <Text style={styles.tenue} numberOfLines={1}>{asistentes}</Text>
            {e.attending ? (
              <View style={styles.voy}>
                <Ionicons name="checkmark" size={14} color={Colors.textLight} />
                <Text style={styles.voyTexto}>{textoVoy}</Text>
              </View>
            ) : null}
          </View>
        ) : null}
      </View>
    </TouchableOpacity>
  );
  if (!extra) return tarjeta;
  // El contenido extra (con sus botones) va fuera del botón de la tarjeta.
  return (
    <View style={styles.conExtra}>
      {tarjeta}
      <View style={styles.extra}>{extra}</View>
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
    gap: 5,
  },
  cuerpoCompacta: {
    flex: 1,
    padding: 0,
    justifyContent: 'center',
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    color: Colors.primaryDark,
    fontSize: 12,
    fontWeight: '700',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: 'rgba(139, 195, 74, 0.2)',
  },
  chipNeutro: {
    color: Colors.secondaryLight,
    backgroundColor: Colors.surfaceGray,
  },
  chipPeligro: {
    color: '#B71C1C',
    backgroundColor: 'rgba(244, 67, 54, 0.15)',
  },
  chipPronto: {
    color: '#8A5A00',
    backgroundColor: 'rgba(255, 193, 7, 0.25)',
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
    flexShrink: 1,
    color: Colors.textSecondary,
    fontSize: 14,
  },
  especialidad: {
    maxWidth: '100%',
    color: Colors.text,
    fontSize: 12,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  pie: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: Colors.divider,
  },
  voy: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginLeft: 'auto',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    backgroundColor: Colors.primaryDark,
  },
  voyTexto: {
    color: Colors.textLight,
    fontSize: 12,
    fontWeight: '700',
  },
  sinBorde: {
    borderWidth: 0,
    borderRadius: 0,
  },
  chipPublicado: {
    color: Colors.textLight,
    backgroundColor: Colors.primaryDark,
  },
  conExtra: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.divider,
    overflow: 'hidden',
    backgroundColor: Colors.background,
  },
  extra: {
    paddingHorizontal: 12,
    paddingBottom: 12,
    gap: 10,
  },
});

const ESTILO_ESTADO: Partial<Record<Evento['status'], object>> = {
  pendiente: styles.chipPronto,
  publicado: styles.chipPublicado,
  rechazado: styles.chipPeligro,
  cancelado: styles.chipPeligro,
  retirado: styles.chipNeutro,
};

export default TarjetaEvento;
