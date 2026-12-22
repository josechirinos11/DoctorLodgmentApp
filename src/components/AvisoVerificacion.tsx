import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import Colors from '../constants/Colors';
import { useAuth } from '../context/AuthContext';
import { t } from '../i18n';
import { estadoVerificacion } from '../utils/perfil';
import { textoNoVerificado } from '../utils/verificacion';

// Aviso para las acciones que exigen la colegiación verificada (F1.14): publicar alojamientos
// (F2.x), solicitar estancias (F3.x)... Explica por qué no están disponibles y lleva a la pantalla
// de verificación. No ocupa nada si la cuenta está verificada.
//
//   <AvisoVerificacion accion={t('publicar un alojamiento')} />
//
// Si la API responde 403 con `error.code === 'NO_VERIFICADO'` (el perfil cargado estaba
// desfasado), basta con `refreshUser()`: el aviso aparece solo.

type Props = {
  // «Para <accion> necesitas…»: ya traducida (t()), en infinitivo (en inglés, sin «to»).
  accion?: string;
};

const AvisoVerificacion = ({ accion }: Props) => {
  const { user } = useAuth();
  const estado = estadoVerificacion(user);
  const texto = textoNoVerificado(estado, accion);
  if (!texto) return null;

  return (
    <View style={styles.caja} accessibilityRole="summary">
      <Ionicons name={estado === 'pendiente' ? 'time-outline' : 'shield-outline'} size={22} color={Colors.primaryDark} />
      <View style={styles.cuerpo}>
        <Text style={styles.texto}>{texto}</Text>
        <TouchableOpacity onPress={() => router.push('/verification')} accessibilityRole="button" hitSlop={8}>
          <Text style={styles.enlace}>{estado === 'pendiente' ? t('Ver el estado') : t('Verificar mi cuenta')}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  caja: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    padding: 14,
    borderRadius: 12,
    backgroundColor: 'rgba(139, 195, 74, 0.12)',
  },
  cuerpo: {
    flex: 1,
    gap: 8,
  },
  texto: {
    color: Colors.text,
    fontSize: 14,
    lineHeight: 20,
  },
  enlace: {
    color: Colors.primaryDark,
    fontSize: 15,
    fontWeight: '700',
  },
});

export default AvisoVerificacion;
