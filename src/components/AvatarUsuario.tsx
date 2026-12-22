import React, { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

import Colors from '../constants/Colors';
import { t } from '../i18n';
import { esUrl, iniciales } from '../utils/perfil';

// Foto de perfil redonda o, si no hay (o no carga), las iniciales del usuario (F1.13).
// La API ya guarda el avatar recortado a 512 px: se usa la URL tal cual.

type Props = {
  usuario: { name?: string; lastName?: string; profileImage?: string } | null | undefined;
  tamano?: number;
};

const AvatarUsuario = ({ usuario, tamano = 80 }: Props) => {
  const url = usuario?.profileImage;
  // URL que no se pudo cargar (si cambia la foto, se vuelve a intentar).
  const [fallida, setFallida] = useState<string | null>(null);
  const forma = { width: tamano, height: tamano, borderRadius: tamano / 2 };

  if (esUrl(url) && fallida !== url) {
    return (
      <Image
        source={{ uri: url }}
        style={[styles.base, forma]}
        onError={() => setFallida(url)}
        accessibilityLabel={t('Foto de perfil')}
      />
    );
  }
  return (
    <View style={[styles.base, styles.vacio, forma]} accessibilityLabel={t('Sin foto de perfil')}>
      <Text style={[styles.iniciales, { fontSize: Math.round(tamano / 3) }]}>{iniciales(usuario)}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  base: { backgroundColor: Colors.secondaryLight },
  vacio: { alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: Colors.primary },
  iniciales: { color: Colors.textLight, fontWeight: '700' },
});

export default AvatarUsuario;
