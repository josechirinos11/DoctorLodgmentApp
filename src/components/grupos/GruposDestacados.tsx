import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import Colors from '../../constants/Colors';
import { AREA_TOQUE_SM, Medidas } from '../../constants/Medidas';
import { abrirGrupo, abrirGrupos, useCambiosGrupos } from '../../modules/groups/navegacion';
import { gruposService } from '../../services/grupos';
import { t } from '../../i18n';
import type { Grupo, Usuario } from '../../types';
import { destacadosInicio, motivoSinUnirse, nombreGrupo } from '../../utils/grupos';

// Bloque «Tus grupos» de Inicio (F5.13; como GruposDestacados de la web, F5.09): los grupos de los que
// soy miembro en una fila deslizable, con acceso al listado. Se recarga al volver si me he unido o
// salido de alguno en otra pantalla. Si falla la carga no se pinta (el feed sigue funcionando).

type Props = { usuario: Usuario | null };

const GruposDestacados = ({ usuario }: Props) => {
  const [datos, setDatos] = useState<{ resultados: Grupo[]; total: number } | null>(null);
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    const control = new AbortController();
    gruposService
      .mios(1, control.signal)
      .then((r) => !control.signal.aborted && setDatos(r))
      .catch(() => !control.signal.aborted && setDatos(null));
    return () => control.abort();
  }, [usuario?._id, intento]);

  useCambiosGrupos(useCallback(() => setIntento((n) => n + 1), []));

  if (!datos) return null;
  const { grupos, resto } = destacadosInicio(datos);
  const motivo = motivoSinUnirse(usuario);

  return (
    <View style={styles.bloque}>
      <View style={styles.cabecera}>
        <Ionicons name="people-outline" size={20} color={Colors.primaryDark} />
        <Text style={styles.titulo} accessibilityRole="header">{t('Tus grupos')}</Text>
        <TouchableOpacity onPress={() => abrirGrupos()} hitSlop={8} accessibilityRole="button">
          <Text style={styles.enlace}>{grupos.length ? t('Ver todos') : t('Explorar grupos')}</Text>
        </TouchableOpacity>
      </View>
      {grupos.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {grupos.map((g) => (
            <TouchableOpacity
              key={g._id}
              style={styles.chip}
              hitSlop={AREA_TOQUE_SM}
              onPress={() => abrirGrupo(g._id, g)}
              accessibilityRole="button"
              accessibilityLabel={t('Grupo {nombre}', { nombre: nombreGrupo(g) })}
            >
              <Text style={styles.chipTexto} numberOfLines={1}>{nombreGrupo(g)}</Text>
            </TouchableOpacity>
          ))}
          {resto > 0 ? (
            <TouchableOpacity hitSlop={AREA_TOQUE_SM} style={[styles.chip, styles.chipNeutro]} onPress={() => abrirGrupos({ soloMios: true })} accessibilityRole="button">
              <Text style={[styles.chipTexto, styles.chipTextoNeutro]}>{t('y {n} más', { n: resto })}</Text>
            </TouchableOpacity>
          ) : null}
        </ScrollView>
      ) : (
        <Text style={styles.texto}>
          {motivo
            ? t('Aún no estás en ningún grupo. {motivo}', { motivo })
            : t('Aún no estás en ningún grupo. Únete a los de tu especialidad para ver y compartir casos con colegas.')}
        </Text>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  bloque: {
    gap: 8,
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.divider,
    backgroundColor: Colors.background,
  },
  cabecera: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  titulo: {
    flex: 1,
    color: Colors.text,
    fontSize: 16,
    fontWeight: '700',
  },
  enlace: {
    color: Colors.primaryDark,
    fontSize: 14,
    fontWeight: '600',
  },
  chips: {
    gap: 8,
  },
  chip: {
    maxWidth: 260,
    paddingHorizontal: 12,
    borderRadius: 16,
    backgroundColor: 'rgba(139, 195, 74, 0.2)',
    minHeight: Medidas.altoChip,
    justifyContent: 'center',
  },
  chipNeutro: {
    backgroundColor: Colors.surfaceGray,
  },
  chipTexto: {
    color: Colors.primaryDark,
    fontSize: 14,
    fontWeight: '600',
  },
  chipTextoNeutro: {
    color: Colors.textSecondary,
  },
  texto: {
    color: Colors.textSecondary,
    fontSize: 14,
    lineHeight: 20,
  },
});

export default GruposDestacados;
