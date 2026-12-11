import { StatusBar } from 'expo-status-bar';
import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Colors from '../../../constants/Colors';
import BuscarEventos from '../components/BuscarEventos';
import { MARGEN } from '../components/comunes';
import EventosQueVoy from '../components/EventosQueVoy';

// Pestaña Congresos (F4.09): eventos reales de la API (F4.01) con dos vistas, como la web (F4.06):
// «Todos» (buscar con filtros, lista o mapa) y «A los que voy» (F4.03). El detalle del evento es
// F4.10: ver `../navegacion.ts`. Proponer eventos desde la app es F4.11.

type Vista = 'todos' | 'voy';

const VISTAS: { vista: Vista; texto: string }[] = [
  { vista: 'todos', texto: 'Todos' },
  { vista: 'voy', texto: 'A los que voy' },
];

const EventsScreen = () => {
  const insets = useSafeAreaInsets();
  const [vista, setVista] = useState<Vista>('todos');

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <Text style={styles.headerTitle} accessibilityRole="header">Congresos</Text>
        <View style={styles.pestanas} accessibilityRole="tablist">
          {VISTAS.map((v) => (
            <TouchableOpacity
              key={v.vista}
              style={[styles.pestana, vista === v.vista && styles.pestanaActiva]}
              onPress={() => setVista(v.vista)}
              accessibilityRole="tab"
              accessibilityState={{ selected: vista === v.vista }}
            >
              <Text style={[styles.pestanaTexto, vista === v.vista && styles.pestanaTextoActiva]}>{v.texto}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* La búsqueda se queda montada (conserva filtros y mapa); «A los que voy» se recarga al abrirla. */}
      <View style={[styles.cuerpo, vista !== 'todos' && styles.oculto]}>
        <BuscarEventos />
      </View>
      {vista === 'voy' ? <EventosQueVoy alVerTodos={() => setVista('todos')} /> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    paddingHorizontal: MARGEN,
    paddingTop: 12,
    paddingBottom: 4,
    gap: 10,
  },
  headerTitle: {
    color: Colors.text,
    fontSize: 26,
    fontWeight: '700',
  },
  pestanas: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: 20,
    backgroundColor: Colors.surfaceGray,
  },
  pestana: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 17,
  },
  pestanaActiva: {
    backgroundColor: Colors.background,
    elevation: 2,
    shadowColor: '#000000',
    shadowOpacity: 0.12,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
  },
  pestanaTexto: {
    color: Colors.textSecondary,
    fontSize: 14,
    fontWeight: '600',
  },
  pestanaTextoActiva: {
    color: Colors.text,
  },
  cuerpo: {
    flex: 1,
  },
  oculto: {
    display: 'none',
  },
});

export default EventsScreen;
