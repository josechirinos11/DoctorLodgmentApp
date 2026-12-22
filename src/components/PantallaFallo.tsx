import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Colors from '../constants/Colors';
import { Medidas } from '../constants/Medidas';
import { t } from '../i18n';
import { capturarError } from '../services/capturaErrores';

// Pantalla para un fallo al pintar (F9.10): la usa el ErrorBoundary de `app/_layout.tsx` en lugar de
// la pantalla roja o el cierre de la app. Envía el error a Sentry (si la captura está activa) y
// muestra su referencia para que el usuario pueda darla a soporte. No depende de la sesión, la
// navegación ni ningún contexto: se pinta aunque hayan fallado. Los textos van con `t()` (F9.11): el
// idioma es una variable del módulo de idiomas (no un contexto), así que también sale traducida.

type Props = {
  error: Error;
  retry: () => void | Promise<void>;
};

export default function PantallaFallo({ error, retry }: Props) {
  const [referencia, setReferencia] = useState<string | null>(null);

  useEffect(() => {
    const id = capturarError(error, 'react');
    setReferencia(id ? id.slice(0, 8) : null);
  }, [error]);

  return (
    <SafeAreaView style={styles.contenedor}>
      <View style={styles.tarjeta}>
        <Ionicons name="alert-circle-outline" size={56} color={Colors.primary} />
        <Text style={styles.titulo}>{t('Algo ha fallado')}</Text>
        <Text style={styles.texto}>
          {referencia
            ? t('La app ha tenido un problema inesperado y nos ha llegado el aviso. Puedes intentarlo de nuevo.')
            : t('La app ha tenido un problema inesperado. Puedes intentarlo de nuevo.')}
        </Text>
        {referencia ? <Text style={styles.referencia}>{t('Referencia del error: {referencia}', { referencia })}</Text> : null}
        <TouchableOpacity style={styles.boton} onPress={() => { void retry(); }} accessibilityRole="button">
          <Text style={styles.textoBoton}>{t('Reintentar')}</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  contenedor: {
    flex: 1,
    backgroundColor: Colors.secondary,
    justifyContent: 'center',
    padding: 24,
  },
  tarjeta: {
    alignItems: 'center',
    paddingVertical: 32,
    paddingHorizontal: 24,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
  },
  titulo: {
    color: Colors.textLight,
    fontSize: 22,
    fontWeight: '700',
    marginTop: 16,
    marginBottom: 8,
    textAlign: 'center',
  },
  texto: {
    color: Colors.accent,
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
  },
  referencia: {
    color: Colors.accent,
    fontSize: 13,
    marginTop: 12,
  },
  boton: {
    marginTop: 24,
    backgroundColor: Colors.primary,
    borderRadius: 12,
    paddingHorizontal: 32,
    minHeight: Medidas.altoControl,
    justifyContent: 'center',
  },
  textoBoton: {
    color: Colors.secondary,
    fontSize: 16,
    fontWeight: '600',
  },
});
