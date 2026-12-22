import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';

import Colors from '../constants/Colors';
import { Medidas } from '../constants/Medidas';
import { t } from '../i18n';

// Campo de contraseña con etiqueta y botón de mostrar/ocultar (cambiar la contraseña F1.15 y
// restablecerla con el enlace del correo F10.03). Las contraseñas solo viven en el estado de la
// pantalla: nunca se registran.

type Props = {
  etiqueta: string;
  value: string;
  onChangeText: (texto: string) => void;
  placeholder: string;
  visible: boolean;
  alAlternar: () => void;
  nueva?: boolean;
  editable: boolean;
};

// Componente propio (no definido dentro de la pantalla): si no, el teclado se cierra en cada tecla.
export default function CampoPassword({ etiqueta, value, onChangeText, placeholder, visible, alAlternar, nueva, editable }: Props) {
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

const styles = StyleSheet.create({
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
});
