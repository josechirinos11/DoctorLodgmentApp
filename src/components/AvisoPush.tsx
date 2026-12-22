import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import Colors from '../constants/Colors';
import { Medidas } from '../constants/Medidas';
import { usePush } from '../context/PushContext';
import { t } from '../i18n';

// «Activa las notificaciones» (F6.10): explica para qué sirven ANTES de mostrar el diálogo del
// sistema, que solo sale al pulsar «Activar». Se ve en Inicio con sesión mientras el permiso no se
// haya pedido; «Ahora no» lo esconde DIAS_POSPONER_AVISO_PUSH días. Si el usuario lo deniega, ya
// solo se puede activar desde Ajustes (que lleva a los ajustes del teléfono).
const AvisoPush = () => {
  const { mostrarAviso, activar, posponerAviso } = usePush();
  const [enCurso, setEnCurso] = useState(false);
  if (!mostrarAviso) return null;

  const pulsarActivar = async () => {
    if (enCurso) return;
    setEnCurso(true);
    try {
      await activar();
    } finally {
      setEnCurso(false);
    }
  };

  return (
    <View style={styles.caja} accessibilityRole="summary">
      <Ionicons name="notifications-outline" size={22} color={Colors.primaryDark} />
      <View style={styles.cuerpo}>
        <Text style={styles.titulo}>{t('Activa las notificaciones')}</Text>
        <Text style={styles.texto}>
          {t('Te avisaremos de los mensajes nuevos, de las solicitudes y cambios de tus estancias, de tus eventos y de quién comenta tus publicaciones, aunque no tengas la app abierta.')}
        </Text>
        <View style={styles.acciones}>
          <TouchableOpacity
            style={[styles.boton, styles.botonPrincipal]}
            onPress={pulsarActivar}
            disabled={enCurso}
            accessibilityRole="button"
            accessibilityLabel={t('Activar las notificaciones')}
          >
            {enCurso ? <ActivityIndicator size="small" color={Colors.secondary} /> : <Text style={styles.botonTexto}>{t('Activar')}</Text>}
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.boton, styles.botonSecundario]}
            onPress={posponerAviso}
            disabled={enCurso}
            accessibilityRole="button"
          >
            <Text style={styles.botonTexto}>{t('Ahora no')}</Text>
          </TouchableOpacity>
        </View>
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
  cuerpo: { flex: 1, gap: 8 },
  titulo: { color: Colors.text, fontSize: 15, fontWeight: '700' },
  texto: { color: Colors.text, fontSize: 14, lineHeight: 20 },
  acciones: { flexDirection: 'row', gap: 8 },
  boton: { flex: 1, height: Medidas.altoControlSm, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  botonPrincipal: { backgroundColor: Colors.primary },
  botonSecundario: { backgroundColor: Colors.surfaceGray },
  botonTexto: { fontSize: 13, fontWeight: '600', color: Colors.secondary },
});

export default AvisoPush;
