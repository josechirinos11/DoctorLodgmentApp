import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Colors from '../constants/Colors';
import { t } from '../i18n';

// Estado «Próximamente» para las pestañas que aún no tienen función.
// Nunca muestra datos inventados: solo explica qué llegará a esta sección.

type Props = {
  titulo: string; // Título de la cabecera (nombre de la pestaña)
  icono: React.ComponentProps<typeof Ionicons>['name'];
  encabezado: string; // Frase principal, p. ej. «Encuentra alojamiento cerca de tu hospital»
  descripcion: string; // Qué podrá hacer el usuario aquí
  saludo?: string; // Línea opcional encima del bloque (p. ej. «Hola, Ana»)
};

const Proximamente = ({ titulo, icono, encabezado, descripcion, saludo }: Props) => (
  <SafeAreaView style={styles.container} edges={['top']}>
    <StatusBar style="light" />
    <View style={styles.header}>
      <Text style={styles.headerTitle}>{titulo}</Text>
    </View>
    <ScrollView contentContainerStyle={styles.content}>
      {saludo ? <Text style={styles.saludo}>{saludo}</Text> : null}
      <View style={styles.card}>
        <View style={styles.iconCircle}>
          <Ionicons name={icono} size={40} color={Colors.primary} />
        </View>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{t('Próximamente')}</Text>
        </View>
        <Text style={styles.encabezado}>{encabezado}</Text>
        <Text style={styles.descripcion}>{descripcion}</Text>
      </View>
    </ScrollView>
  </SafeAreaView>
);

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.secondary,
  },
  header: {
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.1)',
  },
  headerTitle: {
    color: Colors.textLight,
    fontSize: 18,
    fontWeight: '600',
  },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 24,
  },
  saludo: {
    color: Colors.textLight,
    fontSize: 22,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 24,
  },
  card: {
    alignItems: 'center',
    paddingVertical: 32,
    paddingHorizontal: 24,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
  },
  iconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(139, 195, 74, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  badge: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: Colors.primary,
    marginBottom: 16,
  },
  badgeText: {
    color: Colors.secondary,
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  encabezado: {
    color: Colors.textLight,
    fontSize: 18,
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: 8,
  },
  descripcion: {
    color: Colors.accent,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
});

export default Proximamente;
