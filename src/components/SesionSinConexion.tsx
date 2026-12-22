import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Colors from '../constants/Colors';
import { Medidas } from '../constants/Medidas';
import { useAuth } from '../context/AuthContext';
import { t } from '../i18n';

// Hay sesión guardada pero al arrancar no se pudo comprobar (sin conexión, API caída o lenta): en vez
// de mandar al login, se ofrece reintentar. «Usar otra cuenta» va al login (el token guardado se
// sustituye al entrar). Mismo aspecto que PantallaFallo.
export default function SesionSinConexion() {
  const { reintentarSesion } = useAuth();

  return (
    <SafeAreaView style={styles.contenedor}>
      <View style={styles.tarjeta}>
        <Ionicons name="cloud-offline-outline" size={56} color={Colors.primary} />
        <Text style={styles.titulo}>{t('No se pudo conectar con DoctorLodgment')}</Text>
        <Text style={styles.texto}>
          {t('Revisa tu conexión a internet. Tu sesión sigue guardada en este dispositivo.')}
        </Text>
        <TouchableOpacity style={styles.boton} onPress={reintentarSesion} accessibilityRole="button">
          <Text style={styles.textoBoton}>{t('Reintentar')}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.botonSecundario} onPress={() => router.replace('/login')} accessibilityRole="button">
          <Text style={styles.textoSecundario}>{t('Usar otra cuenta')}</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  contenedor: { flex: 1, backgroundColor: Colors.secondary, justifyContent: 'center', padding: 24 },
  tarjeta: {
    alignItems: 'center',
    paddingVertical: 32,
    paddingHorizontal: 24,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
  },
  titulo: { color: Colors.textLight, fontSize: 22, fontWeight: '700', marginTop: 16, marginBottom: 8, textAlign: 'center' },
  texto: { color: Colors.accent, fontSize: 15, lineHeight: 22, textAlign: 'center' },
  boton: {
    marginTop: 24,
    backgroundColor: Colors.primary,
    borderRadius: 12,
    paddingHorizontal: 32,
    minHeight: Medidas.altoControl,
    justifyContent: 'center',
  },
  textoBoton: { color: Colors.secondary, fontSize: 16, fontWeight: '600' },
  botonSecundario: { marginTop: 12, paddingHorizontal: 16, minHeight: Medidas.altoControl, justifyContent: 'center' },
  textoSecundario: { color: Colors.accent, fontSize: 15, textDecorationLine: 'underline' },
});
