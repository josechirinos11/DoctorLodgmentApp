import { Ionicons } from '@expo/vector-icons';
import * as NavigationBar from 'expo-navigation-bar';
import { router, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  PixelRatio,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AvisoVerificacion from '../../../components/AvisoVerificacion';
import Colors from '../../../constants/Colors';
import { Medidas } from '../../../constants/Medidas';
import { useAuth } from '../../../context/AuthContext';
import { alojamientosService } from '../../../services/alojamientos';
import { mensajeDeError } from '../../../services/errores';
import type { AlojamientoPropio } from '../../../types';
import { esBorradoBloqueado, fotosValidas, textoEstado, textoFotos } from '../../../utils/anfitrion';
import { miniatura } from '../../../utils/galeria';
import { estadoVerificacion } from '../../../utils/perfil';
import { lugarDe, textoTipoAlojamiento } from '../../../utils/perfilPublico';
import { rutaAlojamiento } from '../../search/navegacion';
import { t } from '../../../i18n';

// «Mis alojamientos» (F2.11), como la página «Anfitrión» de la web (F2.07): los alojamientos del
// médico (activos y desactivados) con editar, ver el anuncio, activar/desactivar y borrar, y el
// botón para publicar uno nuevo. Solo para médicos con la colegiación verificada (la API exige el
// título para publicar): los demás ven el aviso con el enlace a la verificación.
// Se llega desde Perfil → «Mis alojamientos». La lista se recarga al volver del formulario.

export const rutaMisAlojamientos = '/mis-alojamientos';
export const rutaFormularioAlojamiento = (id: string | 'nuevo') => `/mis-alojamientos/${id}`;

const LADO_FOTO = 88;

const Tarjeta = ({ alojamiento: a, ocupado, alEditar, alVer, alAlternar, alBorrar }: {
  alojamiento: AlojamientoPropio;
  ocupado: boolean;
  alEditar: () => void;
  alVer: () => void;
  alAlternar: () => void;
  alBorrar: () => void;
}) => {
  const fotos = fotosValidas(a);
  const lado = PixelRatio.getPixelSizeForLayoutSize(LADO_FOTO);
  const lugar = lugarDe(a);
  return (
    <View style={[styles.tarjeta, !a.isActive && styles.tarjetaInactiva]}>
      <TouchableOpacity
        style={styles.tarjetaFila}
        onPress={alEditar}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel={`${a.title || t('Alojamiento sin título')}. ${textoEstado(a)}. ${lugar}`}
        accessibilityHint={t('Abre el formulario para editarlo')}
      >
        {fotos[0] ? (
          <Image source={{ uri: miniatura(fotos[0], lado, lado) }} style={styles.foto} />
        ) : (
          <View style={[styles.foto, styles.sinFoto]}>
            <Ionicons name="home-outline" size={30} color={Colors.accent} />
          </View>
        )}
        <View style={styles.tarjetaCuerpo}>
          <Text style={[styles.chip, a.isActive ? styles.chipActivo : styles.chipInactivo]}>{textoEstado(a)}</Text>
          <Text style={styles.titulo} numberOfLines={2}>{a.title || t('Sin título')}</Text>
          {lugar ? <Text style={styles.textoTenue} numberOfLines={1}>{lugar}</Text> : null}
          <Text style={styles.textoPequeno}>{[textoTipoAlojamiento(a.type), textoFotos(fotos.length)].filter(Boolean).join(' · ')}</Text>
        </View>
      </TouchableOpacity>
      {!a.isActive ? <Text style={styles.textoPequeno}>{t('No sale en la búsqueda ni se puede solicitar.')}</Text> : null}
      <View style={styles.acciones}>
        <TouchableOpacity style={styles.accion} onPress={alEditar} disabled={ocupado} accessibilityRole="button">
          <Ionicons name="create-outline" size={18} color={Colors.primaryDark} />
          <Text style={styles.accionTexto}>{t('Editar')}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.accion} onPress={alVer} disabled={ocupado} accessibilityRole="button" accessibilityLabel={t('Ver el anuncio')}>
          <Ionicons name="eye-outline" size={18} color={Colors.primaryDark} />
          <Text style={styles.accionTexto}>{t('Ver')}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.accion} onPress={alAlternar} disabled={ocupado} accessibilityRole="button">
          {ocupado ? (
            <ActivityIndicator size="small" color={Colors.primaryDark} />
          ) : (
            <Ionicons name={a.isActive ? 'pause-circle-outline' : 'play-circle-outline'} size={18} color={Colors.primaryDark} />
          )}
          <Text style={styles.accionTexto}>{a.isActive ? t('Desactivar') : t('Activar')}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.accion} onPress={alBorrar} disabled={ocupado} accessibilityRole="button">
          <Ionicons name="trash-outline" size={18} color={Colors.error} />
          <Text style={[styles.accionTexto, { color: Colors.error }]}>{t('Borrar')}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const MyListingsScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const { user, isLoading, isAuthenticated } = useAuth();
  const verificado = estadoVerificacion(user) === 'verificado';
  const [lista, setLista] = useState<AlojamientoPropio[] | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recargando, setRecargando] = useState(false);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const peticion = useRef<AbortController | null>(null);

  // Abierta por deep link sin sesión: al login.
  useEffect(() => {
    if (!isLoading && !isAuthenticated) router.replace('/login');
  }, [isLoading, isAuthenticated]);

  useEffect(() => {
    if (Platform.OS === 'android') {
      NavigationBar.setBackgroundColorAsync(Colors.background).catch(() => {});
      NavigationBar.setButtonStyleAsync('dark').catch(() => {});
    }
    return () => peticion.current?.abort();
  }, []);

  const cargar = useCallback(async () => {
    peticion.current?.abort();
    const actual = new AbortController();
    peticion.current = actual;
    setCargando(true);
    try {
      const datos = await alojamientosService.mios(actual.signal);
      if (actual.signal.aborted) return;
      setLista(datos);
      setError(null);
    } catch (e) {
      if (!actual.signal.aborted) setError(mensajeDeError(e, t('No se pudieron cargar tus alojamientos.')));
    } finally {
      if (peticion.current === actual) setCargando(false);
    }
  }, []);

  // Al abrir y al volver del formulario (fotos, cambios o uno nuevo).
  useFocusEffect(
    useCallback(() => {
      if (verificado && isAuthenticated) cargar();
    }, [verificado, isAuthenticated, cargar]),
  );

  const recargar = async () => {
    setRecargando(true);
    try {
      await cargar();
    } finally {
      setRecargando(false);
    }
  };

  const sustituir = (nuevo: AlojamientoPropio) => setLista((l) => (l ?? []).map((a) => (a._id === nuevo._id ? nuevo : a)));

  const cambiarActivo = async (a: AlojamientoPropio) => {
    setOcupado(a._id);
    try {
      sustituir(await alojamientosService.editar(a._id, { isActive: !a.isActive }));
    } catch (e) {
      Alert.alert(t('No se pudo cambiar'), mensajeDeError(e, t('Inténtalo de nuevo.')));
    } finally {
      setOcupado(null);
    }
  };

  const alternar = (a: AlojamientoPropio) => {
    if (!a.isActive) {
      cambiarActivo(a);
      return;
    }
    Alert.alert(
      t('Desactivar alojamiento'),
      t('Dejará de salir en la búsqueda y nadie podrá solicitarlo. Las estancias ya aceptadas se mantienen. Puedes volver a activarlo cuando quieras.'),
      [
        { text: t('Cancelar'), style: 'cancel' },
        { text: t('Desactivar'), onPress: () => cambiarActivo(a) },
      ],
    );
  };

  const borrar = (a: AlojamientoPropio) => {
    Alert.alert(
      t('Borrar alojamiento'),
      t('¿Borrar «{titulo}»? Se borran también sus fotos y se cancelan las solicitudes pendientes. Esta acción no se puede deshacer.', { titulo: a.title || t('Sin título') }),
      [
        { text: t('Cancelar'), style: 'cancel' },
        {
          text: t('Borrar'),
          style: 'destructive',
          onPress: async () => {
            setOcupado(a._id);
            try {
              await alojamientosService.borrar(a._id);
              setLista((l) => (l ?? []).filter((x) => x._id !== a._id));
            } catch (e) {
              if (esBorradoBloqueado(e)) {
                // Tiene estancias aceptadas que aún no han terminado: se ofrece desactivarlo.
                Alert.alert(
                  t('No se puede borrar'),
                  a.isActive
                    ? t('Tiene estancias aceptadas que aún no han terminado. Puedes desactivarlo para que no salga en la búsqueda.')
                    : t('Tiene estancias aceptadas que aún no han terminado. Podrás borrarlo cuando terminen.'),
                  a.isActive
                    ? [{ text: t('Cerrar'), style: 'cancel' }, { text: t('Desactivar'), onPress: () => cambiarActivo(a) }]
                    : [{ text: t('Cerrar'), style: 'cancel' }],
                );
              } else {
                Alert.alert(t('No se pudo borrar'), mensajeDeError(e, t('Inténtalo de nuevo.')));
                if ((e as { status?: number })?.status === 404) cargar();
              }
            } finally {
              setOcupado(null);
            }
          },
        },
      ],
    );
  };

  const nuevo = () => router.push(rutaFormularioAlojamiento('nuevo') as never);

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />

      <View style={styles.header}>
        <TouchableOpacity style={styles.headerBoton} onPress={() => router.back()} accessibilityRole="button" accessibilityLabel={t('Volver')}>
          <Ionicons name="arrow-back" size={24} color={Colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{t('Mis alojamientos')}</Text>
        {verificado ? (
          <TouchableOpacity style={[styles.headerBoton, styles.headerBotonPrincipal]} onPress={nuevo} accessibilityRole="button" accessibilityLabel={t('Nuevo alojamiento')}>
            <Ionicons name="add" size={26} color={Colors.textLight} />
          </TouchableOpacity>
        ) : (
          <View style={styles.headerHueco} />
        )}
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}
        refreshControl={verificado
          ? <RefreshControl refreshing={recargando} onRefresh={recargar} tintColor={Colors.primary} colors={[Colors.primary]} />
          : undefined}
      >
        {!verificado ? (
          <View style={styles.bloqueo}>
            <Ionicons name="home-outline" size={48} color={Colors.accent} />
            <Text style={styles.bloqueoTitulo}>{t('Verifica tu colegiación para ser anfitrión')}</Text>
            <Text style={[styles.textoTenue, styles.textoCentrado]}>
              {t('Solo los médicos con la colegiación verificada pueden publicar alojamientos. Así todos los huéspedes saben que se alojan con un colega.')}
            </Text>
            <View style={styles.aviso}>
              <AvisoVerificacion accion={t('publicar un alojamiento')} />
            </View>
          </View>
        ) : lista === null ? (
          cargando ? (
            <ActivityIndicator style={styles.cargando} size="large" color={Colors.primary} />
          ) : (
            <View style={styles.bloqueo}>
              <Ionicons name="cloud-offline-outline" size={44} color={Colors.accent} />
              <Text style={[styles.textoTenue, styles.textoCentrado]}>{error ?? t('No se pudieron cargar tus alojamientos.')}</Text>
              <TouchableOpacity style={styles.botonPrincipal} onPress={cargar} accessibilityRole="button">
                <Text style={styles.botonPrincipalTexto}>{t('Reintentar')}</Text>
              </TouchableOpacity>
            </View>
          )
        ) : lista.length === 0 ? (
          <View style={styles.bloqueo}>
            <Ionicons name="home-outline" size={48} color={Colors.accent} />
            <Text style={styles.bloqueoTitulo}>{t('Aún no ofreces alojamiento')}</Text>
            <Text style={[styles.textoTenue, styles.textoCentrado]}>{t('Abre tu casa a colegas que vienen a tu ciudad para un congreso o una rotación.')}</Text>
            <TouchableOpacity style={styles.botonPrincipal} onPress={nuevo} accessibilityRole="button">
              <Text style={styles.botonPrincipalTexto}>{t('Publicar mi primer alojamiento')}</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            {error ? <Text style={styles.error}>{error}</Text> : null}
            {lista.map((a) => (
              <Tarjeta
                key={a._id}
                alojamiento={a}
                ocupado={ocupado === a._id}
                alEditar={() => router.push(rutaFormularioAlojamiento(a._id) as never)}
                alVer={() => router.push(rutaAlojamiento(a._id) as never)}
                alAlternar={() => alternar(a)}
                alBorrar={() => borrar(a)}
              />
            ))}
            <TouchableOpacity style={styles.botonSecundario} onPress={nuevo} accessibilityRole="button">
              <Ionicons name="add" size={20} color={Colors.primaryDark} />
              <Text style={styles.botonSecundarioTexto}>{t('Nuevo alojamiento')}</Text>
            </TouchableOpacity>
          </>
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
  },
  headerBoton: {
    width: Medidas.botonIcono,
    height: Medidas.botonIcono,
    borderRadius: Medidas.botonIcono / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surface,
  },
  headerBotonPrincipal: {
    backgroundColor: Colors.primaryDark,
  },
  headerHueco: {
    width: 44,
  },
  headerTitle: {
    color: Colors.text,
    fontSize: 18,
    fontWeight: '700',
  },
  content: {
    padding: 16,
    gap: 14,
  },
  cargando: {
    marginTop: 48,
  },
  bloqueo: {
    alignItems: 'center',
    gap: 12,
    paddingTop: 32,
    paddingHorizontal: 8,
  },
  bloqueoTitulo: {
    color: Colors.text,
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
  aviso: {
    alignSelf: 'stretch',
    marginTop: 8,
  },
  tarjeta: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.divider,
    backgroundColor: Colors.surface,
    padding: 12,
    gap: 10,
  },
  tarjetaInactiva: {
    backgroundColor: Colors.surfaceGray,
  },
  tarjetaFila: {
    flexDirection: 'row',
    gap: 12,
  },
  foto: {
    width: LADO_FOTO,
    height: LADO_FOTO,
    borderRadius: 10,
    backgroundColor: Colors.surfaceGray,
  },
  sinFoto: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  tarjetaCuerpo: {
    flex: 1,
    gap: 3,
    alignItems: 'flex-start',
  },
  chip: {
    fontSize: 11,
    fontWeight: '700',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    overflow: 'hidden',
  },
  chipActivo: { backgroundColor: 'rgba(139, 195, 74, 0.2)', color: Colors.primaryDark },
  chipInactivo: { backgroundColor: 'rgba(0, 0, 0, 0.08)', color: Colors.textSecondary },
  titulo: {
    color: Colors.text,
    fontSize: 16,
    fontWeight: '700',
  },
  textoTenue: {
    color: Colors.textSecondary,
    fontSize: 14,
    lineHeight: 20,
  },
  textoCentrado: {
    textAlign: 'center',
  },
  textoPequeno: {
    color: Colors.textSecondary,
    fontSize: 12,
    lineHeight: 17,
  },
  acciones: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: Colors.divider,
    paddingTop: 8,
  },
  accion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: Medidas.altoControlSm,
    paddingHorizontal: 4,
  },
  accionTexto: {
    color: Colors.primaryDark,
    fontSize: 13,
    fontWeight: '600',
  },
  error: {
    color: Colors.error,
    fontSize: 14,
  },
  botonPrincipal: {
    marginTop: 8,
    paddingHorizontal: 24,
    height: Medidas.altoControl,
    borderRadius: Medidas.altoControl / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primaryDark,
  },
  botonPrincipalTexto: {
    color: Colors.textLight,
    fontSize: 16,
    fontWeight: '600',
  },
  botonSecundario: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: Medidas.altoControl,
    borderRadius: Medidas.altoControl / 2,
    borderWidth: 1,
    borderColor: Colors.primaryDark,
  },
  botonSecundarioTexto: {
    color: Colors.primaryDark,
    fontSize: 15,
    fontWeight: '600',
  },
});

export default MyListingsScreen;
