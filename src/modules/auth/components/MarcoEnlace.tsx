import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Colors from '../../../constants/Colors';
import { Medidas } from '../../../constants/Medidas';
import { t } from '../../../i18n';

// Marco de las pantallas que abren los enlaces de los correos (F10.03): restablecer la contraseña y
// confirmar el email. Mismo estilo que «Cambiar contraseña». Se llega a ellas desde fuera de la app
// (sin historial): «Volver» lleva al inicio (Inicio o login, según la sesión).

export const volverDeEnlace = () => {
  if (router.canGoBack()) router.back();
  else router.replace('/');
};

export function MarcoEnlace({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.container, { paddingTop: Platform.OS === 'ios' ? insets.top + 5 : insets.top + 10 }]}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={volverDeEnlace} accessibilityRole="button" accessibilityLabel={t('Volver')}>
          <Ionicons name="arrow-back" size={26} color={Colors.neumorphicText} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} accessibilityRole="header">{titulo}</Text>
        <View style={styles.hueco} />
      </View>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          style={styles.content}
          contentContainerStyle={{ paddingBottom: insets.bottom + 48 }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

export function Caja({ tipo, texto }: { tipo: 'info' | 'error' | 'exito'; texto: string }) {
  const color = tipo === 'error' ? Colors.error : tipo === 'exito' ? Colors.success : Colors.neumorphicText;
  const icono = tipo === 'error' ? 'alert-circle-outline' : tipo === 'exito' ? 'checkmark-circle-outline' : 'information-circle-outline';
  return (
    <View
      style={[styles.caja, tipo === 'error' && styles.cajaError, tipo === 'exito' && styles.cajaExito]}
      accessibilityRole={tipo === 'info' ? undefined : 'alert'}
    >
      <Ionicons name={icono} size={20} color={color} />
      <Text style={[styles.textoCaja, { color }]}>{texto}</Text>
    </View>
  );
}

export function Descripcion({ texto }: { texto: string }) {
  return <Text style={estilosEnlace.description}>{texto}</Text>;
}

type PropsBoton = {
  texto: string;
  icono: React.ComponentProps<typeof Ionicons>['name'];
  onPress: () => void;
  secundario?: boolean;
  ocupado?: boolean;
  disabled?: boolean;
};

export function BotonEnlace({ texto, icono, onPress, secundario, ocupado, disabled }: PropsBoton) {
  const inactivo = Boolean(ocupado || disabled);
  const colorTexto = secundario ? Colors.primary : Colors.neumorphicBase;
  return (
    <TouchableOpacity
      style={[secundario ? styles.botonSecundario : styles.botonPrincipal, inactivo && styles.botonInactivo]}
      onPress={onPress}
      disabled={inactivo}
      accessibilityRole="button"
      accessibilityState={{ disabled: inactivo, busy: Boolean(ocupado) }}
    >
      {ocupado ? (
        <ActivityIndicator color={colorTexto} />
      ) : (
        <>
          <Ionicons name={icono} size={22} color={colorTexto} />
          <Text style={[styles.botonTexto, { color: colorTexto }]}>{texto}</Text>
        </>
      )}
    </TouchableOpacity>
  );
}

export const estilosEnlace = StyleSheet.create({
  description: {
    color: Colors.neumorphicTextSecondary,
    fontSize: 16,
    lineHeight: 24,
    marginTop: 16,
    marginBottom: 8,
    textAlign: 'center',
  },
  cargando: {
    alignItems: 'center',
    gap: 12,
    marginTop: 48,
  },
});

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.neumorphicBase,
  },
  flex: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  backButton: {
    width: Medidas.botonIcono,
    height: Medidas.botonIcono,
    borderRadius: Medidas.botonIcono / 2,
    backgroundColor: Colors.neumorphicCard,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: Colors.neumorphicDark,
    shadowOffset: { width: -3, height: -3 },
    shadowOpacity: 0.5,
    shadowRadius: 6,
    elevation: 6,
  },
  hueco: {
    width: Medidas.botonIcono,
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 20,
    fontWeight: '600',
    color: Colors.neumorphicText,
  },
  content: {
    flex: 1,
    paddingHorizontal: 16,
  },
  caja: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 12,
    marginTop: 24,
    backgroundColor: Colors.neumorphicCard,
  },
  cajaError: {
    backgroundColor: 'rgba(244, 67, 54, 0.08)',
  },
  cajaExito: {
    backgroundColor: 'rgba(76, 175, 80, 0.1)',
  },
  textoCaja: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
  },
  botonPrincipal: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primary,
    borderRadius: 12,
    paddingHorizontal: 16,
    minHeight: Medidas.altoControl,
    marginTop: 32,
    gap: 8,
    shadowColor: Colors.primaryDark,
    shadowOffset: { width: 2, height: 2 },
    shadowOpacity: 0.4,
    shadowRadius: 4,
    elevation: 3,
  },
  botonSecundario: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.primary,
    paddingHorizontal: 12,
    minHeight: Medidas.altoControl,
  },
  botonInactivo: {
    opacity: 0.6,
  },
  botonTexto: {
    fontSize: 16,
    fontWeight: '600',
  },
});
