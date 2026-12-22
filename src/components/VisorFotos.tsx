import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import React, { useEffect, useState } from 'react';
import { FlatList, Modal, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Colors from '../constants/Colors';
import { Medidas } from '../constants/Medidas';
import { t } from '../i18n';

// Fotos en grande (URL original), deslizando entre ellas (F5.10; mismo visor que el detalle del
// alojamiento, F2.10). `inicio` null = cerrado.
//   <VisorFotos fotos={urls} inicio={indice} titulo="Publicación de Ana" cerrar={() => setIndice(null)} />

type Props = { fotos: string[]; inicio: number | null; titulo: string; cerrar: () => void };

const VisorFotos = ({ fotos, inicio, titulo, cerrar }: Props) => {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [actual, setActual] = useState(0);
  useEffect(() => {
    if (inicio !== null) setActual(inicio);
  }, [inicio]);

  return (
    <Modal visible={inicio !== null} transparent animationType="fade" onRequestClose={cerrar} statusBarTranslucent>
      <View style={[styles.visor, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 16 }]}>
        <View style={styles.barra}>
          <TouchableOpacity style={styles.boton} onPress={cerrar} accessibilityRole="button" accessibilityLabel={t('Cerrar')}>
            <Ionicons name="close" size={26} color={Colors.textLight} />
          </TouchableOpacity>
          <Text style={styles.titulo}>{fotos.length > 1 ? t('Foto {n} de {total}', { n: actual + 1, total: fotos.length }) : t('Foto')}</Text>
          <View style={styles.boton} />
        </View>
        {inicio !== null ? (
          <FlatList
            data={fotos}
            style={styles.lista}
            keyExtractor={(u, i) => `${i}-${u}`}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            initialScrollIndex={Math.min(inicio, Math.max(0, fotos.length - 1))}
            getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
            onMomentumScrollEnd={(e) => setActual(width > 0 ? Math.round(e.nativeEvent.contentOffset.x / width) : 0)}
            renderItem={({ item, index }) => (
              <Image
                source={{ uri: item }}
                style={{ width, height: '100%' }}
                contentFit="contain"
                transition={150}
                accessibilityLabel={t('Foto {n} de {titulo}', { n: index + 1, titulo })}
              />
            )}
          />
        ) : null}
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  visor: {
    flex: 1,
    backgroundColor: '#000000',
  },
  barra: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
  },
  boton: {
    width: Medidas.botonIcono,
    height: Medidas.botonIcono,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lista: {
    flex: 1,
  },
  titulo: {
    color: Colors.textLight,
    fontSize: 16,
    fontWeight: '600',
  },
});

export default VisorFotos;
