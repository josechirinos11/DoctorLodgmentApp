import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { CasillaLegal } from "../../../components/legal/Legal";
import Logo from "../../../components/Logo";
import SelectorEspecialidades from "../../../components/SelectorEspecialidades";
import Colors from "../../../constants/Colors";
import { Medidas } from "../../../constants/Medidas";
import { useAuth } from "../../../context/AuthContext";
import { useInfoLegal } from "../../../hooks/useInfoLegal";
import { t } from '../../../i18n';
import { mensajeDeError } from "../../../services/errores";
import {
  esVersionCambiada,
  mensajeErrorLegal,
  validarAceptacionLegal,
  versionesAceptadas,
} from "../../../utils/legal";
import {
  datosRegistro,
  type FormRegistro,
  MIN_PASSWORD,
  REGISTRO_VACIO,
  validarRegistro,
} from "../../../utils/perfil";

type CampoTexto = Exclude<keyof FormRegistro, "specialties">;

// Registro del médico (F1.12): nombre, apellidos, email, contraseña, ciudad y país (opcionales)
// y hasta 3 especialidades del catálogo. Mismas validaciones que la web (utils/perfil.ts). Tras
// crear la cuenta la API envía el correo para confirmar el email; el aviso con «Reenviar» sale
// encima de las pestañas (components/AvisoEmail.tsx) hasta que se confirma.
// F8.07: casilla obligatoria de los términos de uso y la política de privacidad (enlaces al navegador
// integrado); se envían las versiones de GET /legal que se han mostrado (la API las exige, F8.03).
const SignUp = () => {
  const [datos, setDatos] = useState<FormRegistro>(REGISTRO_VACIO);
  const [showPassword, setShowPassword] = useState(false);
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);

  const { register, isLoading } = useAuth();
  const legal = useInfoLegal();
  const [acepta, setAcepta] = useState(false);

  useEffect(() => {
    const keyboardDidShowListener = Keyboard.addListener(
      "keyboardDidShow",
      () => {
        setIsKeyboardVisible(true);
      }
    );
    const keyboardDidHideListener = Keyboard.addListener(
      "keyboardDidHide",
      () => {
        setIsKeyboardVisible(false);
      }
    );

    return () => {
      keyboardDidHideListener?.remove();
      keyboardDidShowListener?.remove();
    };
  }, []);

  const cambiar = (campo: CampoTexto) => (valor: string) =>
    setDatos((d) => ({ ...d, [campo]: valor }));

  const handleSignUp = async () => {
    if (isLoading) return;
    const fallo = validarRegistro(datos) || validarAceptacionLegal(acepta, legal.info);
    if (fallo) {
      Alert.alert(t('Revisa el formulario'), fallo);
      return;
    }

    try {
      const email = datos.email.trim();
      // Entra directamente (AuthContext navega a las pestañas).
      await register({ ...datosRegistro(datos), legal: versionesAceptadas(legal.info)! });
      Alert.alert(
        t('Cuenta creada'),
        t('Te hemos enviado un correo a {email} para confirmar tu email. Ábrelo y pulsa el enlace; si no llega, revisa el correo no deseado o pide otro con «Reenviar enlace».', { email })
      );
    } catch (error) {
      // Los textos cambiaron mientras se rellenaba el formulario: se cargan los nuevos y se pide
      // aceptar otra vez.
      if (esVersionCambiada(error)) {
        setAcepta(false);
        await legal.recargar();
        Alert.alert(t('Error de registro'), mensajeErrorLegal(error));
        return;
      }
      const errorMessage = mensajeDeError(
        error,
        t('No se pudo completar el registro. Por favor intenta nuevamente.')
      );
      Alert.alert(t('Error de registro'), errorMessage);
    }
  };
  return (
    <View style={styles.rootContainer}>
      <KeyboardAvoidingView
        style={styles.keyboardContainer}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 20}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContainer}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Logo favicon en esquina superior derecha cuando teclado está visible */}
          {isKeyboardVisible && (
            <View style={styles.faviconContainer}>
              <Image
                source={require("../../../../assets/images/logonitido.png")}
                style={styles.faviconImage}
                resizeMode="contain"
              />
            </View>
          )}
          <View style={styles.contentContainer}>
            {/* Logo normal cuando teclado NO está visible */}
            {!isKeyboardVisible && (
              <View style={styles.logoContainer}>
                <Logo size="large" showText={false} />
                <Text style={styles.subtitle}>{t('Únete a Doctor Lodgment')}</Text>
              </View>
            )}

            <View
              style={[
                styles.formContainer,
                isKeyboardVisible
                  ? styles.formContainerKeyboard
                  : styles.formContainerNormal,
              ]}
            >
              <Text style={styles.intro}>
                {t('Crea tu cuenta de médico. Te enviaremos un correo para confirmar tu email.')}
              </Text>

              <Campo
                icono="person-outline"
                placeholder={t('Nombre')}
                value={datos.name}
                onChangeText={cambiar("name")}
                autoComplete="given-name"
                textContentType="givenName"
                autoCapitalize="words"
              />
              <Campo
                icono="person-outline"
                placeholder={t('Apellidos')}
                value={datos.lastName}
                onChangeText={cambiar("lastName")}
                autoComplete="family-name"
                textContentType="familyName"
                autoCapitalize="words"
              />
              <Campo
                icono="mail-outline"
                placeholder={t('Email')}
                value={datos.email}
                onChangeText={cambiar("email")}
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
                textContentType="emailAddress"
              />

              <View style={styles.inputContainer}>
                <Ionicons
                  name="lock-closed-outline"
                  size={22}
                  color={Colors.textSecondary}
                  style={styles.inputIcon}
                />
                <TextInput
                  style={styles.input}
                  placeholder={t('Contraseña (mínimo {n} caracteres)', { n: MIN_PASSWORD })}
                  placeholderTextColor={Colors.textSecondary}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoComplete="new-password"
                  textContentType="newPassword"
                  value={datos.password}
                  onChangeText={cambiar("password")}
                />
                <TouchableOpacity
                  style={styles.passwordToggle}
                  onPress={() => setShowPassword(!showPassword)}
                  accessibilityRole="button"
                  accessibilityLabel={showPassword ? t('Ocultar contraseña') : t('Mostrar contraseña')}
                >
                  <Ionicons
                    name={showPassword ? "eye-off-outline" : "eye-outline"}
                    size={22}
                    color={Colors.textSecondary}
                  />
                </TouchableOpacity>
              </View>

              <Campo
                icono="lock-closed-outline"
                placeholder={t('Repite la contraseña')}
                value={datos.repassword}
                onChangeText={cambiar("repassword")}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoComplete="new-password"
                textContentType="newPassword"
              />
              <Campo
                icono="business-outline"
                placeholder={t('Ciudad (opcional)')}
                value={datos.city}
                onChangeText={cambiar("city")}
                autoComplete="postal-address-locality"
                textContentType="addressCity"
                autoCapitalize="words"
              />
              <Campo
                icono="globe-outline"
                placeholder={t('País (opcional)')}
                value={datos.country}
                onChangeText={cambiar("country")}
                autoComplete="postal-address-country"
                textContentType="countryName"
                autoCapitalize="words"
              />

              <SelectorEspecialidades
                valores={datos.specialties}
                onChange={(specialties) => setDatos((d) => ({ ...d, specialties }))}
                ayuda={t('Puedes cambiarlas después en tu perfil.')}
              />

              <CasillaLegal info={legal.info} marcada={acepta} alCambiar={setAcepta} desactivada={isLoading} />
              {legal.error && !versionesAceptadas(legal.info) ? (
                <Text style={styles.avisoLegal}>
                  {`${t('No se pudieron cargar los textos legales.')} `}
                  <Text style={styles.loginLink} onPress={() => legal.recargar()}>
                    {t('Reintentar')}
                  </Text>
                </Text>
              ) : null}

              <TouchableOpacity
                style={styles.signupButton}
                onPress={handleSignUp}
                disabled={isLoading}
              >
                {isLoading ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.signupButtonText}>{t('Registrarse')}</Text>
                )}
              </TouchableOpacity>
              <View style={styles.loginContainer}>
                <Text style={styles.loginText}>{`${t('¿Ya tienes una cuenta?')} `}</Text>
                <TouchableOpacity onPress={() => router.push("/login")}>
                  <Text style={styles.loginLink}>{t('Inicia sesión')}</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* View absoluto inferior para cubrir la zona de navegación */}
      <View style={styles.bottomOverlay} />
    </View>
  );
};

// Campo de texto con icono, con el estilo del formulario.
const Campo = ({
  icono,
  ...input
}: { icono: React.ComponentProps<typeof Ionicons>["name"] } & React.ComponentProps<typeof TextInput>) => (
  <View style={styles.inputContainer}>
    <Ionicons name={icono} size={22} color={Colors.textSecondary} style={styles.inputIcon} />
    <TextInput style={styles.input} placeholderTextColor={Colors.textSecondary} {...input} />
  </View>
);

const styles = StyleSheet.create({
  rootContainer: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  keyboardContainer: {
    flex: 1,
  },
  scrollContainer: {
    flexGrow: 1,
    padding: 20,
    paddingTop: Platform.OS === "android" ? 60 : 20,
    paddingBottom: Platform.OS === "android" ? 120 : 40, // Más espacio para evitar que el teclado tape los campos
    minHeight: "100%", // Asegura que el contenido pueda centrarse cuando no hay teclado
  },
  contentContainer: {
    flex: 1,
    justifyContent: "center",
  },
  logoContainer: {
    alignItems: "center",
    marginBottom: 0,
  },
  faviconContainer: {
    position: "absolute",
    top: Platform.OS === "android" ? 50 : 50,
    right: 20,
    zIndex: 1000,
  },
  faviconImage: {
    width: 100,
    height: 100,
  },
  subtitle: {
    marginTop: 100,
    fontSize: 16,
    color: Colors.textSecondary,
    textAlign: "center",
    lineHeight: 24,
  },
  formContainer: {
    width: "100%",
  },
  intro: {
    fontSize: 14,
    color: Colors.textSecondary,
    textAlign: "center",
    lineHeight: 20,
    marginBottom: 16,
  },
  formContainerNormal: {
    marginTop: 10,
  },
  formContainerKeyboard: {
    marginTop: 70,
  },
  inputContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.surface,
    borderRadius: 12,
    marginBottom: Medidas.separacionCampos,
    paddingHorizontal: Medidas.rellenoCampo,
    height: Medidas.altoControl,
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  inputIcon: {
    marginRight: 12,
  },
  input: {
    flex: 1,
    fontSize: 16,
    color: Colors.text,
    alignSelf: "stretch",
  },
  passwordToggle: {
    padding: 4,
  },
  signupButton: {
    backgroundColor: Colors.primary,
    borderRadius: Medidas.radioCampo,
    height: Medidas.altoControl,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 24,
    shadowColor: Colors.primary,
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  signupButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
  avisoLegal: {
    fontSize: 13,
    color: Colors.textSecondary,
    marginTop: 8,
  },
  loginContainer: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    marginTop: 32,
  },
  loginText: {
    fontSize: 14,
    color: Colors.textSecondary,
  },
  loginLink: {
    fontSize: 14,
    color: Colors.primary,
    fontWeight: "600",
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

export default SignUp;
