import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Colors from '../../../constants/Colors';
import { Medidas } from '../../../constants/Medidas';
import { t } from '../../../i18n';
import BuscarEventos from '../components/BuscarEventos';
import { MARGEN } from '../components/comunes';
import EventosQueVoy from '../components/EventosQueVoy';
import MisPropuestas from '../components/MisPropuestas';
import { abrirFormEvento, tomarPropuestaNueva } from '../navegacion';

// Pestaña Congresos (F4.09): eventos reales de la API (F4.01) con dos vistas, como la web (F4.06):
// «Todos» (buscar con filtros, lista o mapa) y «A los que voy» (F4.03). El detalle del evento es
// F4.10: ver `../navegacion.ts`. F4.11: «Proponer» (formulario en `screens/EventFormScreen.tsx`) y
// la vista «Mis propuestas» (como `?vista=mias` de la web); tras enviar una propuesta se abre esa vista.

type Vista = 'todos' | 'voy' | 'mias';

const vistas = (): { vista: Vista; texto: string }[] => [
  { vista: 'todos', texto: t('Todos') },
  { vista: 'voy', texto: t('A los que voy') },
  { vista: 'mias', texto: t('Mis propuestas') },
];

const EventsScreen = () => {
  const insets = useSafeAreaInsets();
  const [vista, setVista] = useState<Vista>('todos');

  // Al volver del formulario tras enviar una propuesta nueva, se muestra en «Mis propuestas».
  useFocusEffect(
    useCallback(() => {
      if (tomarPropuestaNueva()) setVista('mias');
    }, []),
  );

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <View style={styles.titulo}>
          <Text style={styles.headerTitle} accessibilityRole="header">{t('Congresos')}</Text>
          <TouchableOpacity
            style={styles.proponer}
            onPress={() => abrirFormEvento()}
            accessibilityRole="button"
            accessibilityLabel={t('Proponer un evento')}
            accessibilityHint={t('Un administrador lo revisará antes de publicarlo')}
          >
            <Ionicons name="add" size={20} color={Colors.textLight} />
            <Text style={styles.proponerTexto}>{t('Proponer')}</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.pestanas} accessibilityRole="tablist">
          {vistas().map((v) => (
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
      {vista === 'mias' ? <MisPropuestas /> : null}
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
  titulo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  proponer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingLeft: 10,
    paddingRight: 14,
    height: Medidas.altoControlSm,
    borderRadius: Medidas.altoControlSm / 2,
    backgroundColor: Colors.primaryDark,
  },
  proponerTexto: {
    color: Colors.textLight,
    fontSize: 15,
    fontWeight: '600',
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
    borderRadius: 17,
    minHeight: Medidas.altoControlSm,
    justifyContent: 'center',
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
    fontSize: 13,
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
