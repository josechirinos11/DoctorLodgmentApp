import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Colors from '../../constants/Colors';
import { Medidas } from '../../constants/Medidas';
import { publicacionesService } from '../../services/publicaciones';
import { t, tn } from '../../i18n';
import type { Publicacion } from '../../types';
import {
  esPublicacionNoDisponible, MAX_TEXTO_PUBLICACION, mensajeErrorEditar, textoPublicacionNoDisponible, validarEdicion,
} from '../../utils/publicaciones';

// Editar el texto de una publicación propia (F5.10, PUT /posts/:id): las fotos, el evento y el grupo
// no cambian (para eso, borrar y volver a publicar). `publicacion` null = cerrado.
// `alGuardar` recibe la publicación actualizada; `alDesaparecer`, el id si la API dice 404 (ya no existe).

type Props = {
  publicacion: Publicacion | null;
  alGuardar: (p: Publicacion) => void;
  alDesaparecer: (id: string) => void;
  alCerrar: () => void;
};

const EditarPublicacion = ({ publicacion, alGuardar, alDesaparecer, alCerrar }: Props) => {
  const [texto, setTexto] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    if (publicacion) {
      setTexto(publicacion.text);
      setError(null);
    }
  }, [publicacion]);

  const guardar = async () => {
    if (!publicacion || ocupado) return;
    const fallo = validarEdicion(texto, publicacion);
    if (fallo) {
      setError(fallo);
      return;
    }
    if (texto.trim() === publicacion.text.trim()) {
      alCerrar();
      return;
    }
    setOcupado(true);
    setError(null);
    try {
      alGuardar(await publicacionesService.editar(publicacion._id, texto.trim()));
    } catch (e) {
      if (esPublicacionNoDisponible(e)) {
        alDesaparecer(publicacion._id);
        setError(textoPublicacionNoDisponible());
      } else {
        setError(mensajeErrorEditar(e));
      }
    } finally {
      setOcupado(false);
    }
  };

  const quedan = MAX_TEXTO_PUBLICACION - texto.trim().length;
  return (
    <Modal visible={publicacion !== null} animationType="slide" onRequestClose={alCerrar}>
      <SafeAreaView style={styles.pantalla} edges={['top', 'bottom']}>
        <View style={styles.cabecera}>
          <TouchableOpacity onPress={alCerrar} style={styles.icono} accessibilityRole="button" accessibilityLabel={t('Cerrar')}>
            <Ionicons name="close" size={26} color={Colors.text} />
          </TouchableOpacity>
          <Text style={styles.cabeceraTitulo} accessibilityRole="header">{t('Editar publicación')}</Text>
          <View style={styles.icono} />
        </View>
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={styles.contenido} keyboardShouldPersistTaps="handled">
            <Text style={styles.tenue}>{t('Solo se puede cambiar el texto. Para cambiar las fotos, el evento o el grupo, bórrala y vuelve a publicar.')}</Text>
            <TextInput
              style={styles.entrada}
              multiline
              maxLength={MAX_TEXTO_PUBLICACION + 200}
              value={texto}
              onChangeText={setTexto}
              accessibilityLabel={t('Texto de la publicación')}
              textAlignVertical="top"
              autoFocus
            />
            {quedan < 300 ? (
              <Text style={[styles.pequeno, quedan < 0 && styles.error]}>
                {quedan < 0 ? tn(-quedan, 'Sobra 1 carácter', 'Sobran {n} caracteres') : tn(quedan, 'Queda 1 carácter', 'Quedan {n} caracteres')}
              </Text>
            ) : null}
            {error ? <Text style={styles.error} accessibilityRole="alert">{error}</Text> : null}
          </ScrollView>
          <View style={styles.pie}>
            <TouchableOpacity
              style={[styles.botonPrincipal, ocupado && styles.inactivo]}
              onPress={guardar}
              disabled={ocupado}
              accessibilityRole="button"
              accessibilityState={{ disabled: ocupado, busy: ocupado }}
            >
              {ocupado ? <ActivityIndicator size="small" color={Colors.textLight} /> : null}
              <Text style={styles.botonPrincipalTexto}>{ocupado ? t('Guardando…') : t('Guardar')}</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pantalla: { flex: 1, backgroundColor: Colors.background },
  cabecera: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
  },
  cabeceraTitulo: { color: Colors.text, fontSize: 18, fontWeight: '700' },
  icono: { width: Medidas.botonIcono, height: Medidas.botonIcono, alignItems: 'center', justifyContent: 'center' },
  contenido: { padding: 16, gap: 12 },
  entrada: {
    minHeight: Medidas.altoMultilineaGrande,
    borderWidth: 1,
    borderColor: Colors.divider,
    borderRadius: 12,
    padding: 12,
    color: Colors.text,
    fontSize: 15,
    lineHeight: 21,
    backgroundColor: Colors.surface,
  },
  pie: { padding: 16, borderTopWidth: 1, borderTopColor: Colors.divider },
  botonPrincipal: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 24,
    backgroundColor: Colors.primaryDark,
    minHeight: Medidas.altoControl,
  },
  botonPrincipalTexto: { color: Colors.textLight, fontSize: 16, fontWeight: '600' },
  inactivo: { opacity: 0.6 },
  error: { color: Colors.error, fontSize: 14 },
  tenue: { color: Colors.textSecondary, fontSize: 14, lineHeight: 20 },
  pequeno: { color: Colors.textSecondary, fontSize: 12 },
});

export default EditarPublicacion;
