import { useRouter } from 'expo-router';
import React, { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import Colors from '../src/constants/Colors';
import SesionSinConexion from '../src/components/SesionSinConexion';
import { useAuth } from '../src/context/AuthContext';
import { t } from '../src/i18n';

export default function Index() {
  const router = useRouter();
  const { isLoading, isAuthenticated, sinConexion } = useAuth();

  useEffect(() => {
    // Sesión guardada sin comprobar (sin conexión): se queda aquí con «Reintentar».
    if (!isLoading && !sinConexion) {
      if (isAuthenticated) {
        router.replace('/home');
      } else {
        router.replace('/login');
      }
    }
  }, [isLoading, isAuthenticated, sinConexion, router]);

  if (!isLoading && sinConexion) return <SesionSinConexion />;
  
  // Mientras se carga el contexto de autenticación, mostrar un loader
  return (
    <View style={styles.container}>
      <ActivityIndicator size="large" color={Colors.primary} />
      <Text style={styles.loadingText}>{t('Cargando…')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.background,
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: Colors.text,
  },
});
