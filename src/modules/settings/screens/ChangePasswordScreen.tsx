import { Ionicons } from '@expo/vector-icons';
import * as NavigationBar from 'expo-navigation-bar';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Colors from '../../../constants/Colors';
import { Medidas } from '../../../constants/Medidas';
import { useAuth } from '../../../context/AuthContext';
import {
  CAMBIO_VACIO,
  esCambioSimultaneo,
  mensajeCambioPassword,
  MIN_PASSWORD,
  validarCambioPassword,
  type FormCambioPassword
} from '../../../utils/perfil';
import { t } from '../../../i18n';

// Cambio de contraseña (F1.15, API F1.06; mismo comportamiento que la web F1.10). La API cierra
// todas las sesiones y devuelve un token nuevo para esta, que AuthContext guarda: aquí se sigue
// dentro y en los demás dispositivos hay que volver a entrar. Las contraseñas solo viven en el
// estado de esta pantalla: nunca se registran.

type PropsCampo = {
  etiqueta: string;
  value: string;
  onChangeText: (texto: string) => void;
  placeholder: string;
  visible: boolean;
  alAlternar: () => void;
  nueva?: boolean;
  editable: boolean;
};

// Fuera del componente: si se define dentro, el teclado se cierra en cada tecla.
function CampoPassword({ etiqueta, value, onChangeText, placeholder, visible, alAlternar, nueva, editable }: PropsCampo) {
  return (
    <View style={styles.inputContainer}>
      <Text style={styles.inputLabel}>{etiqueta}</Text>
      <View style={styles.passwordContainer}>
        <TextInput
          style={styles.passwordInput}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={Colors.neumorphicTextSecondary}
          secureTextEntry={!visible}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete={nueva ? 'new-password' : 'current-password'}
          textContentType={nueva ? 'newPassword' : 'password'}
          editable={editable}
          accessibilityLabel={etiqueta}
        />
        <TouchableOpacity
          style={styles.eyeButton}
          onPress={alAlternar}
          accessibilityRole="button"
          accessibilityLabel={visible ? t('Ocultar contraseña') : t('Mostrar contraseña')}
        >
          <Ionicons name={visible ? 'eye-off-outline' : 'eye-outline'} size={20} color={Colors.primary} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const ChangePassword = () => {
  const insets = useSafeAreaInsets();
  const { user, changePassword, logout } = useAuth();
  const [form, setForm] = useState<FormCambioPassword>(CAMBIO_VACIO);
  const [visibles, setVisibles] = useState({ actual: false, password: false, repassword: false });
  const [cambiando, setCambiando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [simultaneo, setSimultaneo] = useState(false);
  const [hecho, setHecho] = useState(false);

  useEffect(() => {
    const setupNavigationBar = async () => {
      if (Platform.OS === 'android') {
        try {
          await NavigationBar.setBackgroundColorAsync(Colors.neumorphicBase);
          await NavigationBar.setBorderColorAsync(Colors.neumorphicBase);
          await NavigationBar.setButtonStyleAsync('light');
        } catch {
          // Sin barra de navegación configurable: no pasa nada.
        }
      }
    };
    setupNavigationBar();
  }, []);

  const cambiar = (campo: keyof FormCambioPassword) => (texto: string) => {
    setHecho(false);
    setForm((f) => ({ ...f, [campo]: texto }));
  };
  const alternar = (campo: keyof typeof visibles) => () => setVisibles((v) => ({ ...v, [campo]: !v[campo] }));

  const guardar = async () => {
    if (cambiando) return;
    setHecho(false);
    setSimultaneo(false);
    const fallo = validarCambioPassword(form);
    if (fallo) {
      setError(fallo);
      return;
    }
    setError(null);
    setCambiando(true);
    try {
      await changePassword(form.actual, form.password);
      setForm(CAMBIO_VACIO);
      setHecho(true);
    } catch (e) {
      setSimultaneo(esCambioSimultaneo(e));
      setError(mensajeCambioPassword(e));
    } finally {
      setCambiando(false);
    }
  };

  const volverAEntrar = async () => {
    await logout();
    router.replace('/login');
  };

  return (
    <View style={[styles.container, { paddingTop: Platform.OS === 'ios' ? insets.top + 5 : insets.top + 10 }]}>
      <StatusBar style="dark" />

      <View style={styles.header}>
        <View style={styles.backButtonContainer}>
          <TouchableOpacity style={styles.backButton} onPress={() => router.back()} accessibilityRole="button" accessibilityLabel={t('Volver')}>
            <Ionicons name="arrow-back" size={26} color={Colors.neumorphicText} />
          </TouchableOpacity>
        </View>
        <Text style={styles.headerTitle}>{t('Cambiar contraseña')}</Text>
        <View style={{ width: 44 }} />
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          style={styles.content}
          contentContainerStyle={{ paddingBottom: insets.bottom + 100 }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {user?.esDemo ? (
            <View style={styles.caja}>
              <Ionicons name="information-circle-outline" size={22} color={Colors.neumorphicTextSecondary} />
              <Text style={styles.textoCaja}>{t('La contraseña de la cuenta de demostración no se puede cambiar.')}</Text>
            </View>
          ) : (
            <>
              <Text style={styles.description}>
                {t('La nueva debe tener al menos {n} caracteres. Al cambiarla se cerrará la sesión en tus otros dispositivos; en este seguirás dentro.', { n: MIN_PASSWORD })}
              </Text>

              <CampoPassword
                etiqueta={t('Contraseña actual')}
                value={form.actual}
                onChangeText={cambiar('actual')}
                placeholder={t('Tu contraseña actual')}
                visible={visibles.actual}
                alAlternar={alternar('actual')}
                editable={!cambiando}
              />
              <CampoPassword
                etiqueta={t('Contraseña nueva')}
                value={form.password}
                onChangeText={cambiar('password')}
                placeholder={t('Al menos {n} caracteres', { n: MIN_PASSWORD })}
                visible={visibles.password}
                alAlternar={alternar('password')}
                nueva
                editable={!cambiando}
              />
              <CampoPassword
                etiqueta={t('Repite la contraseña nueva')}
                value={form.repassword}
                onChangeText={cambiar('repassword')}
                placeholder={t('Repite la contraseña nueva')}
                visible={visibles.repassword}
                alAlternar={alternar('repassword')}
                nueva
                editable={!cambiando}
              />

              {error ? (
                <View style={[styles.caja, styles.cajaError]} accessibilityRole="alert">
                  <Ionicons name="alert-circle-outline" size={20} color={Colors.error} />
                  <Text style={[styles.textoCaja, { color: Colors.error }]}>{error}</Text>
                </View>
              ) : null}
              {simultaneo ? (
                <TouchableOpacity style={styles.botonSecundario} onPress={volverAEntrar} accessibilityRole="button">
                  <Ionicons name="log-in-outline" size={20} color={Colors.primary} />
                  <Text style={styles.botonSecundarioTexto}>{t('Volver a entrar')}</Text>
                </TouchableOpacity>
              ) : null}
              {hecho ? (
                <View style={[styles.caja, styles.cajaExito]} accessibilityRole="alert">
                  <Ionicons name="checkmark-circle-outline" size={20} color={Colors.success} />
                  <Text style={[styles.textoCaja, { color: Colors.success }]}>
                    {t('Contraseña cambiada. Se ha cerrado la sesión en tus otros dispositivos.')}
                  </Text>
                </View>
              ) : null}

              <TouchableOpacity
                style={[styles.changeButton, cambiando && styles.botonInactivo]}
                onPress={guardar}
                disabled={cambiando}
                accessibilityRole="button"
              >
                {cambiando ? (
                  <ActivityIndicator color={Colors.neumorphicBase} />
                ) : (
                  <>
                    <Ionicons name="key-outline" size={24} color={Colors.neumorphicBase} />
                    <Text style={styles.changeButtonText}>{t('Cambiar contraseña')}</Text>
                  </>
                )}
              </TouchableOpacity>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Bottom overlay for Android navigation bar */}
      {Platform.OS === 'android' && (
        <View style={styles.bottomOverlay} />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  bottomOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: Platform.OS === 'android' ? 45 : 0,
    backgroundColor: '#212121',
  },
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
    shadowOffset: {
      width: -3,
      height: -3,
    },
    shadowOpacity: 0.5,
    shadowRadius: 6,
    elevation: 6,
  },
  backButtonContainer: {
    width: Medidas.botonIcono,
    height: Medidas.botonIcono,
    borderRadius: Medidas.botonIcono / 2,
    backgroundColor: Colors.neumorphicBase,
    // Sombra clara (arriba y izquierda) - efecto neumórfico
    shadowColor: Colors.neumorphicLight,
    shadowOffset: { width: -2, height: -2 },
    shadowOpacity: 0.7,
    shadowRadius: 4,
    elevation: 2,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: Colors.neumorphicText,
  },
  content: {
    flex: 1,
    paddingHorizontal: 16,
  },
  description: {
    color: Colors.neumorphicTextSecondary,
    fontSize: 16,
    lineHeight: 24,
    marginTop: 16,
    marginBottom: 8,
    textAlign: 'center',
  },
  inputContainer: {
    marginTop: 24,
  },
  inputLabel: {
    color: Colors.neumorphicText,
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 8,
  },
  passwordContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.neumorphicCard,
    borderRadius: 12,
    shadowColor: Colors.neumorphicDark,
    shadowOffset: { width: 4, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  passwordInput: {
    flex: 1,
    paddingHorizontal: 16,
    color: Colors.neumorphicText,
    fontSize: 16,
    height: Medidas.altoControl,
  },
  eyeButton: {
    borderRadius: 8,
    width: Medidas.botonIcono,
    height: Medidas.botonIcono,
    alignItems: 'center',
    justifyContent: 'center',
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
    color: Colors.neumorphicText,
    fontSize: 14,
    lineHeight: 20,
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
  botonSecundarioTexto: {
    color: Colors.primary,
    fontSize: 15,
    fontWeight: '600',
  },
  changeButton: {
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
  botonInactivo: {
    opacity: 0.6,
  },
  changeButtonText: {
    color: Colors.neumorphicBase,
    fontSize: 16,
    fontWeight: '600',
  },
});

export default ChangePassword;
