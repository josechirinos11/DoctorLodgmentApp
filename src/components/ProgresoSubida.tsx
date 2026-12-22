import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import Colors from '../constants/Colors';
import type { EstadoSubida } from '../hooks/useSubidaImagen';
import { t } from '../i18n';

// Estado de una subida de imagen (F0.13): «Preparando…», barra de progreso con botón
// Cancelar, o el error. Se le pasa lo que devuelve useSubidaImagen: <ProgresoSubida {...imagen} />.
// No ocupa nada si no hay subida ni error.

type Props = {
  estado: EstadoSubida;
  progreso: number; // 0-1
  error: string | null;
  cancelar: () => void;
  limpiarError?: () => void;
  // Qué se sube, para el texto «Subiendo …» (por defecto, «imagen»). Ya traducido (t()).
  que?: string;
};

const ProgresoSubida = ({ estado, progreso, error, cancelar, limpiarError, que }: Props) => {
  if (estado === 'inactivo') {
    if (!error) return null;
    return (
      <View style={[styles.caja, styles.cajaError]} accessibilityRole="alert">
        <Ionicons name="alert-circle-outline" size={20} color={Colors.error} />
        <Text style={styles.textoError}>{error}</Text>
        {limpiarError ? (
          <Pressable onPress={limpiarError} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('Cerrar aviso')}>
            <Ionicons name="close" size={20} color={Colors.textSecondary} />
          </Pressable>
        ) : null}
      </View>
    );
  }

  if (estado === 'preparando') {
    return (
      <View style={styles.caja}>
        <ActivityIndicator size="small" color={Colors.primary} />
        <Text style={styles.texto}>{t('Preparando la imagen…')}</Text>
      </View>
    );
  }

  const porcentaje = Math.round(Math.min(1, Math.max(0, progreso)) * 100);
  return (
    <View style={styles.caja}>
      <View style={styles.cuerpo}>
        <Text style={styles.texto}>{porcentaje < 100 ? t('Subiendo {que}… {porcentaje} %', { que: que ?? t('imagen'), porcentaje }) : t('Procesando…')}</Text>
        <View
          style={styles.barra}
          accessibilityRole="progressbar"
          accessibilityValue={{ min: 0, max: 100, now: porcentaje }}
        >
          <View style={[styles.relleno, { width: `${porcentaje}%` }]} />
        </View>
      </View>
      <Pressable onPress={cancelar} hitSlop={8} style={styles.boton} accessibilityRole="button">
        <Text style={styles.textoBoton}>{t('Cancelar')}</Text>
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  caja: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: Colors.surface,
  },
  cajaError: {
    backgroundColor: 'rgba(244, 67, 54, 0.08)',
  },
  cuerpo: {
    flex: 1,
    gap: 8,
  },
  texto: {
    color: Colors.text,
    fontSize: 14,
  },
  textoError: {
    flex: 1,
    color: Colors.error,
    fontSize: 14,
  },
  barra: {
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
    backgroundColor: Colors.surfaceGray,
  },
  relleno: {
    height: '100%',
    backgroundColor: Colors.primary,
  },
  boton: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  textoBoton: {
    color: Colors.error,
    fontSize: 14,
    fontWeight: '600',
  },
});

export default ProgresoSubida;
