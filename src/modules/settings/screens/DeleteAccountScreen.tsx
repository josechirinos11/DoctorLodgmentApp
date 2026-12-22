import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Colors from '../../../constants/Colors';
import { Medidas } from '../../../constants/Medidas';
import { useAuth } from '../../../context/AuthContext';
import {
  mensajeErrorBaja, QUE_SE_ANONIMIZA, QUE_SE_BORRA, TEXTOS_BAJA,
  validarBaja,
} from '../../../utils/legal';
import { t } from '../../../i18n';

// Borrar mi cuenta (F8.07; API F8.04 DELETE /users/me { password }), con los mismos textos que la web
// (F8.06): qué se borra, qué se anonimiza y qué se conserva, contraseña y casilla de confirmación. Tras
// 200/202 AuthContext olvida la sesión local sin /auth/logout (el token ya no vale; la API ya dio de
// baja el push) y se vuelve a la entrada con el mensaje de despedida. Ruta: /borrar-cuenta.
const DeleteAccount = () => {
  const insets = useSafeAreaInsets();
  const { borrarCuenta } = useAuth();
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [entiendo, setEntiendo] = useState(false);
  const [borrando, setBorrando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const borrar = async () => {
    if (borrando) return;
    const fallo = validarBaja({ password, entiendo });
    if (fallo) {
      setError(fallo);
      return;
    }
    setBorrando(true);
    setError(null);
    let despedida: string;
    try {
      despedida = await borrarCuenta(password);
    } catch (err) {
      setError(mensajeErrorBaja(err));
      setBorrando(false);
      return;
    }
    // Fuera de los modales (Ajustes/Privacidad) y a la entrada.
    if (router.canDismiss()) router.dismissAll();
    router.replace('/login');
    Alert.alert(t('Cuenta borrada'), despedida);
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()} disabled={borrando} accessibilityRole="button" accessibilityLabel={t('Volver')}>
          <Ionicons name="arrow-back" size={24} color={Colors.neumorphicText} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} accessibilityRole="header">{t('Borrar mi cuenta')}</Text>
        <View style={{ width: 44 }} />
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 40 }]} keyboardShouldPersistTaps="handled">
          <View style={styles.aviso}>
            <Ionicons name="warning-outline" size={22} color={Colors.error} />
            <Text style={styles.avisoTexto}>{TEXTOS_BAJA.avisoIrreversible}</Text>
          </View>

          <Text style={styles.seccion}>{t('Se borra')}</Text>
          {QUE_SE_BORRA.map((texto) => <Punto key={texto} texto={texto} />)}
          <Text style={styles.seccion}>{t('Se anonimiza')}</Text>
          {QUE_SE_ANONIMIZA.map((texto) => <Punto key={texto} texto={texto} />)}
          <Text style={styles.seccion}>{t('Se conserva')}</Text>
          <Text style={styles.parrafo}>{TEXTOS_BAJA.queSeConserva}</Text>
          <Text style={[styles.parrafo, styles.tenue]}>{TEXTOS_BAJA.antesDeBorrar}</Text>

          <Text style={styles.etiqueta}>{t('Tu contraseña')}</Text>
          <View style={styles.campo}>
            <TextInput
              style={styles.entrada}
              value={password}
              onChangeText={(texto) => { setPassword(texto); setError(null); }}
              placeholder={t('Escribe tu contraseña')}
              placeholderTextColor={Colors.neumorphicTextSecondary}
              secureTextEntry={!visible}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="current-password"
              textContentType="password"
              editable={!borrando}
              accessibilityLabel={t('Tu contraseña')}
              testID="baja-password"
            />
            <TouchableOpacity
              onPress={() => setVisible((v) => !v)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={visible ? t('Ocultar contraseña') : t('Mostrar contraseña')}
            >
              <Ionicons name={visible ? 'eye-off-outline' : 'eye-outline'} size={20} color={Colors.primaryDark} />
            </TouchableOpacity>
          </View>

          <Pressable
            style={styles.casilla}
            onPress={() => { setEntiendo((v) => !v); setError(null); }}
            disabled={borrando}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: entiendo, disabled: borrando }}
            testID="baja-entiendo"
          >
            <Ionicons name={entiendo ? 'checkbox' : 'square-outline'} size={26} color={entiendo ? Colors.error : Colors.textSecondary} />
            <Text style={styles.casillaTexto}>{TEXTOS_BAJA.entiendo}</Text>
          </Pressable>

          {error ? <Text style={styles.error} accessibilityRole="alert">{error}</Text> : null}

          <TouchableOpacity
            style={[styles.botonPeligro, borrando && styles.inactivo]}
            onPress={borrar}
            disabled={borrando}
            accessibilityRole="button"
            accessibilityState={{ busy: borrando }}
            testID="baja-confirmar"
          >
            {borrando ? <ActivityIndicator color={Colors.textLight} /> : <Text style={styles.botonTexto}>{t('Borrar mi cuenta para siempre')}</Text>}
          </TouchableOpacity>
          <TouchableOpacity style={styles.cancelar} onPress={() => router.back()} disabled={borrando} accessibilityRole="button">
            <Text style={styles.cancelarTexto}>{t('Cancelar')}</Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
};

const Punto = ({ texto }: { texto: string }) => (
  <View style={styles.punto}>
    <Text style={styles.vineta}>•</Text>
    <Text style={styles.puntoTexto}>{texto}</Text>
  </View>
);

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
    paddingHorizontal: 20,
    paddingTop: Platform.OS === 'ios' ? 10 : 20,
    paddingBottom: 16,
  },
  backButton: {
    width: Medidas.botonIcono,
    height: Medidas.botonIcono,
    borderRadius: Medidas.botonIcono / 2,
    backgroundColor: Colors.neumorphicCard,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
  },
  headerTitle: {
    color: Colors.neumorphicText,
    fontSize: 20,
    fontWeight: '700',
  },
  content: {
    paddingHorizontal: 20,
  },
  aviso: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FDECEA',
    borderRadius: 14,
    padding: 14,
  },
  avisoTexto: {
    flex: 1,
    color: Colors.error,
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 21,
  },
  seccion: {
    color: Colors.neumorphicText,
    fontSize: 16,
    fontWeight: '700',
    marginTop: 18,
    marginBottom: 6,
  },
  punto: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 4,
  },
  vineta: {
    color: Colors.neumorphicTextSecondary,
    fontSize: 15,
    lineHeight: 21,
  },
  puntoTexto: {
    flex: 1,
    color: Colors.neumorphicText,
    fontSize: 15,
    lineHeight: 21,
  },
  parrafo: {
    color: Colors.neumorphicText,
    fontSize: 15,
    lineHeight: 21,
  },
  tenue: {
    color: Colors.neumorphicTextSecondary,
    marginTop: 14,
  },
  etiqueta: {
    color: Colors.neumorphicText,
    fontSize: 15,
    fontWeight: '600',
    marginTop: 22,
    marginBottom: 8,
  },
  campo: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.neumorphicCard,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: Medidas.altoControl,
    borderWidth: 1,
    borderColor: Colors.neumorphicDark,
  },
  entrada: {
    flex: 1,
    fontSize: 16,
    color: Colors.neumorphicText,
  },
  casilla: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 16,
  },
  casillaTexto: {
    flex: 1,
    color: Colors.neumorphicText,
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 21,
  },
  error: {
    color: Colors.error,
    fontSize: 14,
    marginTop: 14,
  },
  botonPeligro: {
    backgroundColor: Colors.error,
    borderRadius: 14,
    height: Medidas.altoControl,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 22,
  },
  inactivo: {
    opacity: 0.6,
  },
  botonTexto: {
    color: Colors.textLight,
    fontSize: 16,
    fontWeight: '700',
  },
  cancelar: {
    alignItems: 'center',
    paddingVertical: 16,
  },
  cancelarTexto: {
    color: Colors.neumorphicTextSecondary,
    fontSize: 15,
    fontWeight: '600',
  },
});

export default DeleteAccount;
