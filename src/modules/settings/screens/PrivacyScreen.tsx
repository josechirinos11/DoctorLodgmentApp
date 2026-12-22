import { Ionicons } from '@expo/vector-icons';
import * as NavigationBar from 'expo-navigation-bar';
import { router } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { abrirPaginaLegal, EnlacesLegales } from '../../../components/legal/Legal';
import Colors from '../../../constants/Colors';
import { Medidas } from '../../../constants/Medidas';
import { useInfoLegal } from '../../../hooks/useInfoLegal';
import { cuentaService } from '../../../services/cuenta';
import { mensajeDeError } from '../../../services/errores';
import { mensajeErrorExportacion, TEXTOS_BAJA, TEXTOS_EXPORTACION } from '../../../utils/legal';
import { t } from '../../../i18n';
import { tx } from '../../../i18n/react';

// Privacidad y datos (F8.07, como «Tus datos y tu cuenta» de la web F8.06): descargar una copia de los
// datos (API F8.05, se comparte con el menú del sistema), usuarios bloqueados (F7.09), las páginas
// legales (navegador integrado) y borrar la cuenta (/borrar-cuenta, API F8.04). Sustituye a los
// interruptores de prueba que no hacían nada.
const Privacy: React.FC = () => {
  const insets = useSafeAreaInsets();
  const { info } = useInfoLegal();
  const [descargando, setDescargando] = useState(false);
  const [hecho, setHecho] = useState(false);

  useEffect(() => {
    const setupNavigationBar = async () => {
      if (Platform.OS === 'android') {
        try {
          await NavigationBar.setBackgroundColorAsync(Colors.neumorphicBase);
          await NavigationBar.setBorderColorAsync(Colors.neumorphicBase);
          await NavigationBar.setButtonStyleAsync('light');
        } catch (error) {
          console.warn('Error setting navigation bar:', error);
        }
      }
    };
    setupNavigationBar();
  }, []);

  // El fichero se guarda en el caché de la app y se ofrece con el menú de compartir del sistema
  // (guardar en Archivos/Drive, enviarlo por correo...). 429 → el mensaje de la API con la espera.
  const descargar = async () => {
    if (descargando) return;
    setDescargando(true);
    setHecho(false);
    try {
      if (!(await Sharing.isAvailableAsync())) {
        Alert.alert(t('Descargar mis datos'), t('Este dispositivo no permite compartir ficheros. Descarga tus datos desde la web.'));
        return;
      }
      const { uri } = await cuentaService.descargarDatos();
      await Sharing.shareAsync(uri, { mimeType: 'application/json', dialogTitle: t('Guardar mis datos'), UTI: 'public.json' });
      setHecho(true);
    } catch (error) {
      Alert.alert(t('Descargar mis datos'), mensajeErrorExportacion({ message: mensajeDeError(error, '') }));
    } finally {
      setDescargando(false);
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar style="dark" backgroundColor={Colors.neumorphicBase} />

      {/* Header */}
      <View style={[styles.header, { paddingTop: Platform.OS === 'ios' ? 10 : 20 }]}>
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()} accessibilityRole="button" accessibilityLabel={t('Volver')}>
          <Ionicons name="arrow-back" size={24} color={Colors.neumorphicText} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} accessibilityRole="header">{t('Privacidad y datos')}</Text>
        <View style={{ width: 44 }} />
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.description}>
          {tx('Cómo tratamos tus datos y tus derechos: {enlace}.', {
            enlace: (
              <Text style={styles.enlace} onPress={() => abrirPaginaLegal(info.documents.privacy.url)} accessibilityRole="link">
                {t('política de privacidad')}
              </Text>
            ),
          })}
        </Text>

        <View style={styles.group}>
          <Text style={styles.groupTitle}>{t('Tus datos')}</Text>

          <TouchableOpacity
            style={styles.actionButton}
            onPress={descargar}
            disabled={descargando}
            accessibilityRole="button"
            accessibilityLabel={t('Descargar mis datos')}
            accessibilityState={{ busy: descargando }}
            testID="descargar-datos"
          >
            <View style={[styles.actionIcon, { backgroundColor: Colors.primary }]}>
              {descargando
                ? <ActivityIndicator color={Colors.neumorphicLight} />
                : <Ionicons name="download-outline" size={20} color={Colors.neumorphicLight} />}
            </View>
            <View style={styles.actionContent}>
              <Text style={styles.actionTitle}>{descargando ? t('Preparando…') : t('Descargar mis datos')}</Text>
              <Text style={styles.actionSubtitle}>{TEXTOS_EXPORTACION.texto}</Text>
              {hecho ? <Text style={styles.ok}>{TEXTOS_EXPORTACION.lista}</Text> : null}
            </View>
          </TouchableOpacity>

          <TouchableOpacity style={styles.actionButton} onPress={() => router.push('/bloqueados')} accessibilityRole="button">
            <View style={[styles.actionIcon, { backgroundColor: Colors.secondaryLight }]}>
              <Ionicons name="ban-outline" size={20} color={Colors.neumorphicLight} />
            </View>
            <View style={styles.actionContent}>
              <Text style={styles.actionTitle}>{t('Usuarios bloqueados')}</Text>
              <Text style={styles.actionSubtitle}>{t('Ver y desbloquear a quien has bloqueado')}</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={Colors.neumorphicTextSecondary} />
          </TouchableOpacity>
        </View>

        <View style={styles.group}>
          <Text style={styles.groupTitle}>{t('Documentos legales')}</Text>
          <EnlacesLegales info={info} />
        </View>

        <View style={styles.group}>
          <Text style={styles.groupTitle}>{t('Tu cuenta')}</Text>
          <TouchableOpacity
            style={styles.actionButton}
            onPress={() => router.push('/borrar-cuenta')}
            accessibilityRole="button"
            testID="abrir-borrar-cuenta"
          >
            <View style={[styles.actionIcon, { backgroundColor: Colors.error }]}>
              <Ionicons name="trash-outline" size={20} color={Colors.neumorphicLight} />
            </View>
            <View style={styles.actionContent}>
              <Text style={[styles.actionTitle, { color: Colors.error }]}>{t('Borrar mi cuenta')}</Text>
              <Text style={styles.actionSubtitle}>{t('Borra tu cuenta y tus datos de DoctorLodgment. {avisoIrreversible}', { avisoIrreversible: TEXTOS_BAJA.avisoIrreversible })}</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={Colors.neumorphicTextSecondary} />
          </TouchableOpacity>
        </View>

        <View style={{ height: 100 }} />
      </ScrollView>

      {/* Bottom Overlay para Android */}
      {Platform.OS === 'android' && (
        <View style={styles.bottomOverlay} />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.neumorphicBase,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 20,
    backgroundColor: Colors.neumorphicBase,
  },
  backButton: {
    width: Medidas.botonIcono,
    height: Medidas.botonIcono,
    borderRadius: Medidas.botonIcono / 2,
    backgroundColor: Colors.neumorphicCard,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: Colors.neumorphicDark,
    shadowOffset: {
      width: -3,
      height: -3,
    },
    shadowOpacity: 0.5,
    shadowRadius: 6,
    elevation: 6,
  },
  headerTitle: {
    color: Colors.neumorphicText,
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
  },
  description: {
    color: Colors.neumorphicTextSecondary,
    fontSize: 16,
    lineHeight: 24,
    marginTop: 8,
    marginBottom: 8,
    textAlign: 'center',
    fontWeight: '400',
  },
  enlace: {
    color: Colors.primaryDark,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
  group: {
    marginTop: 24,
  },
  groupTitle: {
    color: Colors.neumorphicText,
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 16,
    letterSpacing: 0.3,
  },
  actionButton: { // medida-libre: fila de menú (icono, título y descripción), no un botón de formulario
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.neumorphicCard,
    borderRadius: 20,
    padding: 18,
    marginBottom: 12,
    shadowColor: Colors.neumorphicDark,
    shadowOffset: {
      width: -4,
      height: -4,
    },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  actionIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 16,
    shadowColor: 'rgba(0, 0, 0, 0.2)',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 3,
  },
  actionContent: {
    flex: 1,
  },
  actionTitle: {
    color: Colors.neumorphicText,
    fontSize: 16,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  actionSubtitle: {
    color: Colors.neumorphicTextSecondary,
    fontSize: 14,
    marginTop: 4,
    lineHeight: 18,
  },
  ok: {
    color: Colors.primaryDark,
    fontSize: 13,
    fontWeight: '600',
    marginTop: 6,
  },
  bottomOverlay: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: Platform.OS === "android" ? 45 : 0, // Franja más delgada para cubrir zona de navegación
    backgroundColor: "#212121", // Negro para coincidir con la barra de navegación
  },
});

export default Privacy;
