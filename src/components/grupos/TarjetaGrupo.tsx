import { Ionicons } from '@expo/vector-icons';
import React, { memo } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import Colors from '../../constants/Colors';
import { t } from '../../i18n';
import type { Grupo } from '../../types';
import { nombreGrupo, textoMiembros } from '../../utils/grupos';
import BotonGrupo from './BotonGrupo';

// Fila de un grupo en los listados (F5.13; como TarjetaGrupo de la web, F5.09): nombre (hasta dos
// líneas: hay especialidades con nombres largos), miembros, «Eres miembro» o «De tu especialidad» y el
// botón unirse/salir. Toda la fila salvo el botón abre la página del grupo.

type Props = {
  grupo: Grupo;
  alAbrir: (grupo: Grupo) => void;
  alCambiar: (nuevo: Grupo) => void;
};

const TarjetaGrupo = ({ grupo: g, alAbrir, alCambiar }: Props) => {
  const nombre = nombreGrupo(g);
  const estado = g.member ? t('Eres miembro') : g.suggested ? t('De tu especialidad') : '';
  return (
    <View style={styles.fila}>
      <TouchableOpacity
        style={styles.principal}
        onPress={() => alAbrir(g)}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel={[nombre, textoMiembros(g.membersCount), estado].filter(Boolean).join('. ')}
        accessibilityHint={t('Abre el grupo')}
      >
        <View style={styles.icono}>
          <Ionicons name="people" size={22} color={Colors.primaryDark} />
        </View>
        <View style={styles.textos}>
          <Text style={styles.nombre} numberOfLines={2}>{nombre}</Text>
          <View style={styles.linea}>
            <Text style={styles.miembros}>{textoMiembros(g.membersCount)}</Text>
            {g.member ? (
              <View style={[styles.chip, styles.chipMiembro]}>
                <Ionicons name="checkmark" size={12} color={Colors.primaryDark} />
                <Text style={styles.chipTexto}>{t('Eres miembro')}</Text>
              </View>
            ) : g.suggested ? (
              <View style={styles.chip}>
                <Text style={[styles.chipTexto, styles.chipTextoNeutro]}>{t('De tu especialidad')}</Text>
              </View>
            ) : null}
          </View>
        </View>
      </TouchableOpacity>
      <BotonGrupo grupo={g} alCambiar={alCambiar} compacto />
    </View>
  );
};

const styles = StyleSheet.create({
  fila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
  },
  principal: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  icono: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(139, 195, 74, 0.15)',
  },
  textos: {
    flex: 1,
    gap: 4,
  },
  nombre: {
    color: Colors.text,
    fontSize: 16,
    fontWeight: '600',
    lineHeight: 21,
  },
  linea: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  miembros: {
    color: Colors.textSecondary,
    fontSize: 13,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    backgroundColor: Colors.surfaceGray,
  },
  chipMiembro: {
    backgroundColor: 'rgba(139, 195, 74, 0.2)',
  },
  chipTexto: {
    color: Colors.primaryDark,
    fontSize: 12,
    fontWeight: '600',
  },
  chipTextoNeutro: {
    color: Colors.textSecondary,
  },
});

export default memo(TarjetaGrupo);
