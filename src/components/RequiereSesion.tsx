import { router } from 'expo-router';
import React, { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import Colors from '../constants/Colors';
import { useAuth } from '../context/AuthContext';
import SesionSinConexion from './SesionSinConexion';

// Pantallas que solo tienen sentido con sesión (pestañas, una publicación, una conversación).
// Abiertas por un enlace sin sesión, van al login en vez de llamar a la API sin token y quedarse
// en un error; el enlace ya quedó guardado (services/enlaces.ts) y se abre tras entrar.
// Con sesión se pintan tal cual: un `isLoading` posterior (login, recarga) no las desmonta.
export default function RequiereSesion({ children }: { children: React.ReactNode }) {
  const { isLoading, isAuthenticated, sinConexion } = useAuth();

  useEffect(() => {
    if (!isLoading && !isAuthenticated && !sinConexion) router.replace('/login');
  }, [isLoading, isAuthenticated, sinConexion]);

  if (isAuthenticated) return <>{children}</>;
  // Sesión guardada sin comprobar (p. ej. al cambiar de idioma sin conexión): reintentar, no login.
  if (!isLoading && sinConexion) return <SesionSinConexion />;
  return (
    <View style={styles.centro}>
      <ActivityIndicator size="large" color={Colors.primary} />
    </View>
  );
}

const styles = StyleSheet.create({
  centro: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: Colors.background },
});
