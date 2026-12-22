import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Colors from '../../../constants/Colors';
import { Medidas } from '../../../constants/Medidas';
import { t } from '../../../i18n';

// Piezas comunes de las listas de la pestaña Congresos (F4.09): estados de carga, vacío y error,
// y el pie de la lista paginada.

export const MARGEN = 16;

export const Estado = ({ icono, titulo, texto, accion, cargando }: {
  icono: keyof typeof Ionicons.glyphMap;
  titulo: string;
  texto?: string;
  accion?: { texto: string; onPress: () => void };
  cargando?: boolean;
}) => (
  <View style={styles.estado}>
    {cargando ? <ActivityIndicator size="large" color={Colors.primary} /> : <Ionicons name={icono} size={48} color={Colors.accent} />}
    <Text style={styles.estadoTitulo}>{titulo}</Text>
    {texto ? <Text style={styles.estadoTexto}>{texto}</Text> : null}
    {accion ? <BotonSecundario texto={accion.texto} onPress={accion.onPress} /> : null}
  </View>
);

export const BotonSecundario = ({ texto, onPress }: { texto: string; onPress: () => void }) => (
  <TouchableOpacity style={styles.botonSecundario} onPress={onPress} accessibilityRole="button">
    <Text style={styles.botonSecundarioTexto}>{texto}</Text>
  </TouchableOpacity>
);

export const Separador = () => <View style={styles.separador} />;

// Pie de la lista: cargando más, error al cargar más (con «Reintentar») o «No hay más».
export function PieLista({ masCargando, errorMas, alReintentar, fin, textoFin }: {
  masCargando: boolean;
  errorMas: string | null;
  alReintentar: () => void;
  fin: boolean;
  textoFin?: string;
}): React.ReactElement | null {
  if (masCargando) return <ActivityIndicator style={styles.pie} color={Colors.primary} />;
  if (errorMas) {
    return (
      <View style={styles.pie}>
        <Text style={styles.errorTexto}>{errorMas}</Text>
        <BotonSecundario texto={t('Reintentar')} onPress={alReintentar} />
      </View>
    );
  }
  if (fin) return <Text style={[styles.pie, styles.textoTenue]}>{textoFin ?? t('No hay más eventos.')}</Text>;
  return null;
}

export const estilosLista = StyleSheet.create({
  contenido: {
    padding: MARGEN,
    flexGrow: 1,
  },
  recargando: {
    opacity: 0.5,
  },
  errorBarra: {
    color: Colors.error,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    paddingHorizontal: MARGEN,
    paddingVertical: 6,
  },
  total: {
    flexShrink: 1,
    color: Colors.textSecondary,
    fontSize: 14,
    fontWeight: '600',
  },
  conmutador: {
    flexDirection: 'row',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.divider,
    overflow: 'hidden',
  },
  conmutadorBoton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 14,
    minHeight: Medidas.altoChip,
    justifyContent: 'center',
  },
  conmutadorActivo: {
    backgroundColor: Colors.primaryDark,
  },
  conmutadorTexto: {
    color: Colors.text,
    fontSize: 14,
    fontWeight: '500',
  },
  conmutadorTextoActivo: {
    color: Colors.textLight,
    fontWeight: '600',
  },
  barra: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: MARGEN,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
  },
});

const styles = StyleSheet.create({
  estado: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    gap: 12,
  },
  estadoTitulo: {
    color: Colors.text,
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
  estadoTexto: {
    color: Colors.textSecondary,
    fontSize: 15,
    lineHeight: 21,
    textAlign: 'center',
  },
  botonSecundario: {
    paddingHorizontal: 20,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: Colors.primaryDark,
    minHeight: Medidas.altoControlSm,
    justifyContent: 'center',
  },
  botonSecundarioTexto: {
    color: Colors.primaryDark,
    fontSize: 15,
    fontWeight: '600',
  },
  separador: {
    height: 14,
  },
  pie: {
    paddingVertical: 20,
    alignItems: 'center',
    textAlign: 'center',
    gap: 10,
  },
  textoTenue: {
    color: Colors.textSecondary,
    fontSize: 14,
  },
  errorTexto: {
    color: Colors.error,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
});
