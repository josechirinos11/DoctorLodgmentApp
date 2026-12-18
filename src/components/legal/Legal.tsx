import { Ionicons } from '@expo/vector-icons';
import * as WebBrowser from 'expo-web-browser';
import React from 'react';
import { Linking, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import Colors from '../../constants/Colors';
import type { InfoLegal } from '../../types';
import { enlacesLegales, type ClaveEnlaceLegal } from '../../utils/legal';

// Piezas legales de la app (F8.07), como `componentes/legal.jsx` de la web (F8.06):
// - abrirPaginaLegal(url): abre la página en el navegador integrado (sin salir de la app).
// - <CasillaLegal info marcada alCambiar [texto] />: casilla obligatoria con enlaces a los términos y
//   a la política de privacidad (registro y pantalla de aceptación).
// - <EnlacesLegales info />: filas con las cinco páginas legales (Ajustes y Privacidad).

export function abrirPaginaLegal(url: string) {
  WebBrowser.openBrowserAsync(url).catch(() => {
    // Sin navegador integrado (raro): el del sistema.
    Linking.openURL(url).catch(() => {});
  });
}

export function CasillaLegal({
  info, marcada, alCambiar, texto = 'He leído y acepto los', desactivada,
}: {
  info: InfoLegal;
  marcada: boolean;
  alCambiar: (marcada: boolean) => void;
  texto?: string;
  desactivada?: boolean;
}) {
  const { terms, privacy } = info.documents;
  return (
    <View style={styles.casilla}>
      <Pressable
        onPress={() => alCambiar(!marcada)}
        disabled={desactivada}
        hitSlop={10}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: marcada, disabled: desactivada }}
        accessibilityLabel={`${texto} ${terms.title.toLowerCase()} y la ${privacy.title.toLowerCase()}`}
        testID="casilla-legal"
      >
        <Ionicons name={marcada ? 'checkbox' : 'square-outline'} size={26} color={marcada ? Colors.primaryDark : Colors.textSecondary} />
      </Pressable>
      <Text style={styles.casillaTexto}>
        <Text onPress={() => alCambiar(!marcada)}>{`${texto} `}</Text>
        <Text style={styles.enlace} onPress={() => abrirPaginaLegal(terms.url)} accessibilityRole="link">
          {terms.title.toLowerCase()}
        </Text>
        <Text onPress={() => alCambiar(!marcada)}> y la </Text>
        <Text style={styles.enlace} onPress={() => abrirPaginaLegal(privacy.url)} accessibilityRole="link">
          {privacy.title.toLowerCase()}
        </Text>
        <Text>.</Text>
      </Text>
    </View>
  );
}

const ICONOS: Record<ClaveEnlaceLegal, keyof typeof Ionicons.glyphMap> = {
  terms: 'document-text-outline',
  privacy: 'shield-checkmark-outline',
  legalNotice: 'business-outline',
  cookies: 'information-circle-outline',
  communityRules: 'people-outline',
};

export function EnlacesLegales({ info, estilo }: { info: InfoLegal; estilo?: object }) {
  return (
    <View style={[styles.lista, estilo]}>
      {enlacesLegales(info).map((e, i) => (
        <TouchableOpacity
          key={e.clave}
          style={[styles.fila, i > 0 && styles.filaBorde]}
          onPress={() => abrirPaginaLegal(e.url)}
          accessibilityRole="link"
          accessibilityHint="Se abre en el navegador"
        >
          <Ionicons name={ICONOS[e.clave]} size={22} color={Colors.primaryDark} />
          <Text style={styles.filaTexto}>{e.texto}</Text>
          <Ionicons name="open-outline" size={18} color={Colors.textSecondary} />
        </TouchableOpacity>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  casilla: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginTop: 8,
  },
  casillaTexto: {
    flex: 1,
    fontSize: 14,
    lineHeight: 21,
    color: Colors.text,
    paddingTop: 2,
  },
  enlace: {
    color: Colors.primaryDark,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
  lista: {
    backgroundColor: Colors.neumorphicCard,
    borderRadius: 20,
    overflow: 'hidden',
  },
  fila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 15,
    paddingHorizontal: 16,
  },
  filaBorde: {
    borderTopWidth: 1,
    borderTopColor: Colors.neumorphicDark,
  },
  filaTexto: {
    flex: 1,
    fontSize: 16,
    fontWeight: '500',
    color: Colors.neumorphicText,
  },
});
