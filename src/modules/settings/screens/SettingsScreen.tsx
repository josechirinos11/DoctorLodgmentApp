import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import {
  Alert,
  Platform,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View
} from 'react-native';
import { EnlacesLegales } from '../../../components/legal/Legal';
import Colors from '../../../constants/Colors';
import { Medidas } from '../../../constants/Medidas';
import { usePush } from '../../../context/PushContext';
import { useIdioma } from '../../../context/IdiomaContext';
import { useInfoLegal } from '../../../hooks/useInfoLegal';
import { IDIOMAS, NOMBRES_IDIOMA, t } from '../../../i18n';
import { abrirEnNavegador } from '../../../services/enlaces';
import { URL_SOPORTE } from '../../../utils/legal';
import { abrirPreferenciasNotificacion } from '../../notifications/navegacion';
import { textoEstadoPush } from '../../../utils/push';

// Ajustes. Solo opciones reales (F8.07 quitó las de prueba: ubicación, modo oscuro, idioma, biometría,
// 2FA, respaldo, almacenamiento, ayuda y contacto, que no hacían nada): notificaciones (F6.10/F6.11),
// contraseña (F1.15), bloqueados (F7.09), privacidad y datos (descargar/borrar, F8.07), ayuda y soporte
// (F10.05) y las páginas legales en el navegador integrado.
type Opcion = {
  id: string;
  title: string;
  subtitle: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  peligro?: boolean;
};

const VERSION = Constants.expoConfig?.version ?? '1.0.0';

const Settings = () => {
  // Notificaciones push (F6.10): estado real del permiso de este dispositivo. Si aún no se ha
  // pedido, se pide aquí; si ya se concedió o denegó, se cambia en los ajustes del teléfono.
  const push = usePush();
  const { info } = useInfoLegal();
  const pulsarNotificaciones = () => {
    if (!push.disponible) {
      Alert.alert(t('Notificaciones'), t('Esta versión de la app todavía no puede recibir notificaciones.'));
    } else if (push.estado === 'preguntar') {
      push.activar();
    } else {
      push.abrirAjustesSistema();
    }
  };

  // Idioma de la app (F9.11): por defecto el del móvil; el elegido aquí se guarda y la app se vuelve a
  // pintar entera en el nuevo idioma.
  const { idioma, cambiarIdioma } = useIdioma();
  const pulsarIdioma = () => {
    Alert.alert(t('Idioma'), t('Elige el idioma de la app.'), [
      ...IDIOMAS.map((opcion) => ({
        text: opcion === idioma ? `${NOMBRES_IDIOMA[opcion]} ✓` : NOMBRES_IDIOMA[opcion],
        onPress: () => { if (opcion !== idioma) void cambiarIdioma(opcion); },
      })),
      { text: t('Cancelar'), style: 'cancel' as const },
    ]);
  };

  const settingsGroups: { title: string; items: Opcion[] }[] = [
    {
      title: t('Idioma'),
      items: [
        {
          id: 'language',
          title: t('Idioma'),
          subtitle: NOMBRES_IDIOMA[idioma],
          icon: 'language-outline',
          onPress: pulsarIdioma,
        },
      ]
    },
    {
      title: t('Notificaciones'),
      items: [
        {
          id: 'notifications',
          title: t('Notificaciones'),
          subtitle: textoEstadoPush(push.estado, push.disponible),
          icon: 'notifications-outline',
          onPress: pulsarNotificaciones,
        },
        {
          // Qué avisos llegan por móvil y por correo, por tipo (F6.11).
          id: 'notification-types',
          title: t('Tipos de aviso'),
          subtitle: t('Elige qué te avisamos por móvil y por correo'),
          icon: 'options-outline',
          onPress: abrirPreferenciasNotificacion,
        },
      ]
    },
    {
      title: t('Cuenta y seguridad'),
      items: [
        {
          id: 'password',
          title: t('Cambiar contraseña'),
          subtitle: t('Actualizar tu contraseña'),
          icon: 'key-outline',
          onPress: () => router.push('/change-password')
        },
        {
          // Usuarios que he bloqueado, para desbloquearlos (F7.09).
          id: 'blocked-users',
          title: t('Usuarios bloqueados'),
          subtitle: t('Ver y desbloquear a quien has bloqueado'),
          icon: 'ban-outline',
          onPress: () => router.push('/bloqueados')
        },
        {
          id: 'privacy',
          title: t('Privacidad y datos'),
          subtitle: t('Descarga una copia de tus datos'),
          icon: 'shield-outline',
          onPress: () => router.push('/privacy')
        },
        {
          id: 'delete-account',
          title: t('Borrar mi cuenta'),
          subtitle: t('Borra tu cuenta y tus datos para siempre'),
          icon: 'trash-outline',
          peligro: true,
          onPress: () => router.push('/borrar-cuenta')
        },
      ]
    },
    {
      title: t('Ayuda'),
      items: [
        {
          // Página pública de soporte (F10.05, VPS): preguntas frecuentes y contacto, en el
          // navegador integrado (mismo helper que los enlaces de la web, F10.03).
          id: 'help',
          title: t('Ayuda y soporte'),
          subtitle: t('Preguntas frecuentes y contacto'),
          icon: 'help-circle-outline',
          onPress: () => { void abrirEnNavegador(URL_SOPORTE); },
        },
      ]
    },
  ];

  const renderSettingItem = (item: Opcion) => {
    return (
      <TouchableOpacity
        key={item.id}
        style={styles.settingItem}
        onPress={item.onPress}
        activeOpacity={0.7}
        accessibilityRole="button"
      >
        <View style={[styles.settingIcon, { backgroundColor: item.peligro ? Colors.error : Colors.primary }]}>
          <Ionicons name={item.icon} size={24} color={Colors.neumorphicBase} />
        </View>
        <View style={styles.settingContent}>
          <Text style={[styles.settingTitle, item.peligro && { color: Colors.error }]}>{item.title}</Text>
          <Text style={styles.settingSubtitle}>{item.subtitle}</Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={Colors.primary} />
      </TouchableOpacity>
    );
  };
  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />
      
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color={Colors.neumorphicText} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{t('Configuración')}</Text>
        <View style={styles.placeholder} />
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {settingsGroups.map((group, groupIndex) => (
          <View key={groupIndex} style={styles.settingGroup}>
            <Text style={styles.groupTitle}>{group.title}</Text>
            <View style={styles.groupContainer}>
              {group.items.map(renderSettingItem)}
            </View>
          </View>
        ))}

        {/* Páginas legales (F8.01), en el navegador integrado. */}
        <View style={styles.settingGroup}>
          <Text style={styles.groupTitle}>{t('Información legal')}</Text>
          <EnlacesLegales info={info} estilo={styles.groupContainer} />
        </View>

        {/* App Info */}
        <View style={styles.appInfo}>
          <Text style={styles.appInfoText}>
            DoctorLodgment
          </Text>
          <Text style={styles.appVersion}>
            {t('Versión {version}', { version: VERSION })}
          </Text>
        </View>
      </ScrollView>
       <View style={styles.bottomOverlay} />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
   bottomOverlay: {
      position: "absolute",
      bottom: 0,
      left: 0,
      right: 0,
      height: Platform.OS === "android" ? 45 : 0, // Franja más delgada para cubrir zona de navegación
      backgroundColor: "#212121", // Negro para coincidir con la barra de navegación
    },
  container: {
    flex: 1,
    backgroundColor: Colors.neumorphicBase,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: Platform.OS === 'ios' ? 60 : 40,
    paddingBottom: 20,
  },
  backButton: {
    width: Medidas.botonIcono,
    height: Medidas.botonIcono,
    borderRadius: Medidas.botonIcono / 2,
    backgroundColor: Colors.neumorphicCard,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: Colors.neumorphicDark,
    shadowOffset: { width: -4, height: -4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: Colors.neumorphicText,
  },
  placeholder: {
    width: 44,
  },
  content: {
    flex: 1,
  },
  settingGroup: {
    marginBottom: 32,
  },
  groupTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: Colors.neumorphicText,
    paddingHorizontal: 16,    marginBottom: 12,
  },
  groupContainer: {
    backgroundColor: Colors.neumorphicCard,
    marginHorizontal: 16,
    borderRadius: 20,
    overflow: 'hidden',
    shadowColor: Colors.neumorphicDark,
    shadowOffset: { width: 6, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 6,
  },
  settingItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: Colors.neumorphicDark,
  },
  settingIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 16,
    shadowColor: Colors.primaryDark,
    shadowOffset: { width: 2, height: 2 },
    shadowOpacity: 0.4,
    shadowRadius: 4,
    elevation: 3,
  },
  settingContent: {
    flex: 1,
  },
  settingTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.neumorphicText,
    marginBottom: 2,
  },
  settingSubtitle: {
    fontSize: 14,
    color: Colors.neumorphicTextSecondary,
  },
  appInfo: {
    alignItems: 'center',
    paddingVertical: 32,
    paddingHorizontal: 16,
    backgroundColor: Colors.neumorphicCard,
    marginHorizontal: 16,
    marginBottom: 24,
    borderRadius: 20,
    shadowColor: Colors.neumorphicDark,
    shadowOffset: { width: 4, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  appInfoText: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.primary,
    marginBottom: 4,
  },
  appVersion: {
    fontSize: 14,
    color: Colors.neumorphicTextSecondary,
  },
});

export default Settings;
