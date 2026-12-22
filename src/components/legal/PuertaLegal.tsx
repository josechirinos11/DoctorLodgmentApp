import { Ionicons } from '@expo/vector-icons';
import { router, usePathname } from 'expo-router';
import React, { useState } from 'react';
import { ActivityIndicator, BackHandler, Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Colors from '../../constants/Colors';
import { Medidas } from '../../constants/Medidas';
import { useAuth } from '../../context/AuthContext';
import { useInfoLegal } from '../../hooks/useInfoLegal';
import { t } from '../../i18n';
import {
  documentosPendientes, esVersionCambiada, mensajeErrorLegal, necesitaAceptarLegal, validarAceptacionLegal, versionesAceptadas,
} from '../../utils/legal';
import { abrirPaginaLegal, CasillaLegal } from './Legal';

// Pantalla obligatoria (F8.07, como `paginas/AceptarLegal.jsx` de la web) cuando el perfil dice
// `legal.pending` (F8.03): cuentas anteriores a la aceptación en el registro o textos que han cambiado
// de versión. La API no bloquea nada: es la app la que tapa todo (va encima del Stack en
// app/_layout.tsx, así el navegador sigue montado) hasta que acepta o cierra sesión. Como en la web,
// no tapa las pantallas de los enlaces de los correos (restablecer la contraseña y confirmar el
// email, F10.03).
const SIN_PUERTA = ['/restablecer', '/verificar-email'];

export default function PuertaLegal() {
  const { user, isAuthenticated } = useAuth();
  const pathname = usePathname();
  if (!isAuthenticated || !necesitaAceptarLegal(user) || SIN_PUERTA.includes(pathname)) return null;
  return <AceptarLegal />;
}

function AceptarLegal() {
  const insets = useSafeAreaInsets();
  const { user, aceptarLegal, refreshUser, logout } = useAuth();
  const legal = useInfoLegal();
  const [acepta, setAcepta] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pendientes = documentosPendientes(user?.legal, legal.info);
  const nuevos = pendientes.every((d) => d.nuevo);

  // El botón atrás de Android no deja ver lo que hay debajo.
  React.useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, []);

  const enviar = async () => {
    if (enviando) return;
    const fallo = validarAceptacionLegal(acepta, legal.info, { registro: false });
    if (fallo) {
      setError(fallo);
      return;
    }
    setEnviando(true);
    setError(null);
    try {
      await aceptarLegal(versionesAceptadas(legal.info)!);
    } catch (err) {
      if (esVersionCambiada(err)) {
        // Han vuelto a cambiar: textos y estado nuevos, y se pide otra vez.
        setAcepta(false);
        await Promise.all([legal.recargar(), refreshUser().catch(() => null)]);
      }
      setError(mensajeErrorLegal(err));
    } finally {
      setEnviando(false);
    }
  };

  const salir = async () => {
    await logout();
    router.replace('/login');
  };

  return (
    <View style={[styles.capa, { paddingTop: insets.top, paddingBottom: insets.bottom }]} testID="puerta-legal">
      <ScrollView contentContainerStyle={styles.contenido} keyboardShouldPersistTaps="handled">
        <View style={styles.logo}>
          <Image source={require('../../../assets/images/marca/monograma.png')} style={styles.monograma} resizeMode="contain" accessibilityIgnoresInvertColors />
        </View>
        <Text style={styles.antetitulo}>{nuevos ? t('Antes de seguir') : t('Hemos actualizado nuestros textos')}</Text>
        <Text style={styles.titulo} accessibilityRole="header">
          {nuevos ? t('Acepta los términos y la privacidad') : t('Revisa los cambios')}
        </Text>
        <Text style={styles.sub}>
          {nuevos
            ? t('Para seguir usando DoctorLodgment necesitamos que leas y aceptes estos documentos.')
            : t('Hemos cambiado algunos documentos legales. Léelos y acéptalos para seguir usando DoctorLodgment.')}
        </Text>

        {pendientes.map((d) => (
          <TouchableOpacity key={d.clave} style={styles.documento} onPress={() => abrirPaginaLegal(d.url)} accessibilityRole="link">
            <Ionicons name="shield-checkmark-outline" size={22} color={Colors.primaryDark} />
            <View style={styles.flex}>
              <Text style={styles.documentoTitulo}>{d.titulo}</Text>
              {d.version ? <Text style={styles.pequeno}>{d.nuevo ? t('Versión {version}', { version: d.version }) : t('Versión {version} (nueva)', { version: d.version })}</Text> : null}
            </View>
            <Ionicons name="open-outline" size={18} color={Colors.textSecondary} />
          </TouchableOpacity>
        ))}

        <CasillaLegal info={legal.info} marcada={acepta} alCambiar={(v) => { setAcepta(v); setError(null); }} desactivada={enviando} />
        {legal.error && !versionesAceptadas(legal.info) ? (
          <Text style={styles.pequeno}>
            {`${t('No se pudieron cargar los textos legales.')} `}
            <Text style={styles.enlace} onPress={() => legal.recargar()}>{t('Reintentar')}</Text>
          </Text>
        ) : null}
        {error ? <Text style={styles.error} accessibilityRole="alert">{error}</Text> : null}

        <TouchableOpacity
          style={[styles.boton, enviando && styles.inactivo]}
          onPress={enviar}
          disabled={enviando}
          accessibilityRole="button"
          accessibilityState={{ busy: enviando }}
        >
          {enviando ? <ActivityIndicator color={Colors.textLight} /> : <Text style={styles.botonTexto}>{t('Aceptar y continuar')}</Text>}
        </TouchableOpacity>
        <TouchableOpacity style={styles.salir} onPress={salir} disabled={enviando} accessibilityRole="button">
          <Text style={styles.salirTexto}>{t('Cerrar sesión')}</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  capa: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: Colors.background,
    zIndex: 1000,
    elevation: 1000,
  },
  contenido: {
    padding: 24,
    paddingTop: 32,
  },
  logo: {
    alignItems: 'center',
    marginBottom: 16,
  },
  monograma: {
    width: 72,
    height: 72,
  },
  flex: {
    flex: 1,
  },
  antetitulo: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.primaryDark,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    textAlign: 'center',
  },
  titulo: {
    fontSize: 22,
    fontWeight: '700',
    color: Colors.text,
    textAlign: 'center',
    marginTop: 6,
  },
  sub: {
    fontSize: 15,
    lineHeight: 22,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginTop: 10,
    marginBottom: 20,
  },
  documento: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: Colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.divider,
    padding: 14,
    marginBottom: 10,
  },
  documentoTitulo: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.text,
  },
  pequeno: {
    fontSize: 13,
    color: Colors.textSecondary,
    marginTop: 4,
  },
  enlace: {
    color: Colors.primaryDark,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
  error: {
    color: Colors.error,
    fontSize: 14,
    marginTop: 12,
  },
  boton: {
    backgroundColor: Colors.primary,
    borderRadius: 12,
    height: Medidas.altoControl,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 20,
  },
  inactivo: {
    opacity: 0.6,
  },
  botonTexto: {
    color: Colors.textLight,
    fontSize: 16,
    fontWeight: '600',
  },
  salir: {
    alignItems: 'center',
    paddingVertical: 16,
  },
  salirTexto: {
    color: Colors.textSecondary,
    fontSize: 15,
    fontWeight: '600',
  },
});
