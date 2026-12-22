import { Ionicons } from '@expo/vector-icons';
import * as NavigationBar from 'expo-navigation-bar';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  PixelRatio,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ProgresoSubida from '../../../components/ProgresoSubida';
import Colors from '../../../constants/Colors';
import { Medidas } from '../../../constants/Medidas';
import { useAuth } from '../../../context/AuthContext';
import { useSubidaImagen } from '../../../hooks/useSubidaImagen';
import { mensajeDeError } from '../../../services/errores';
import {
  avisoLote,
  esGaleriaLlena,
  fotosGaleria,
  huecosGaleria,
  MAX_GALERIA,
  mensajeErrorGaleria,
  miniatura,
  repartirSubida,
  textoLote,
} from '../../../utils/galeria';
import { mensajeSubida } from '../../../utils/imagenes';
import { t } from '../../../i18n';

// Mis fotos (F1.16): la galería personal que se ve en el perfil público, con los mismos criterios
// que la web (F1.11): contador n/10, miniaturas, añadir varias (se suben de una en una, con
// progreso y cancelación, y se avisa de las que no caben), borrar con confirmación y, si la API
// dice que la galería está llena (409 GALERIA_LLENA, p. ej. se llenó desde la web), recargar el
// perfil. Al tocar una foto se ve en grande. Reordenar queda fuera (la API no lo permite).

const COLUMNAS = 3;
const HUECO = 8;
const MARGEN = 16;

const mensajeGaleria = (error: unknown) => mensajeErrorGaleria(error, mensajeSubida(error));

type Foto = { url: string; n: number };

// Foto grande (la URL original) con el botón de borrar.
const Visor = ({ foto, total, borrando, cerrar, borrar }: {
  foto: Foto | null;
  total: number;
  borrando: boolean;
  cerrar: () => void;
  borrar: (foto: Foto) => void;
}) => {
  const insets = useSafeAreaInsets();
  const [cargando, setCargando] = useState(true);
  useEffect(() => { setCargando(true); }, [foto?.url]);
  return (
    <Modal visible={Boolean(foto)} transparent animationType="fade" onRequestClose={cerrar} statusBarTranslucent>
      <View style={[styles.visor, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 16 }]}>
        <View style={styles.visorBarra}>
          <TouchableOpacity style={styles.visorBoton} onPress={cerrar} accessibilityRole="button" accessibilityLabel={t('Cerrar')}>
            <Ionicons name="close" size={26} color={Colors.textLight} />
          </TouchableOpacity>
          <Text style={styles.visorTitulo}>{foto ? t('Foto {n} de {total}', { n: foto.n, total }) : ''}</Text>
          <View style={styles.visorBoton} />
        </View>
        <View style={styles.visorCuerpo}>
          {foto ? (
            <Image
              source={{ uri: foto.url }}
              style={styles.visorImagen}
              resizeMode="contain"
              onLoadEnd={() => setCargando(false)}
              accessibilityLabel={t('Foto {n} de tu galería', { n: foto.n })}
            />
          ) : null}
          {cargando ? <ActivityIndicator style={StyleSheet.absoluteFill} size="large" color={Colors.textLight} /> : null}
        </View>
        {foto ? (
          <TouchableOpacity
            style={styles.visorBorrar}
            onPress={() => borrar(foto)}
            disabled={borrando}
            accessibilityRole="button"
            accessibilityLabel={t('Borrar la foto {n}', { n: foto.n })}
          >
            {borrando
              ? <ActivityIndicator size="small" color={Colors.textLight} />
              : <Ionicons name="trash-outline" size={20} color={Colors.textLight} />}
            <Text style={styles.visorBorrarTexto}>{borrando ? t('Borrando…') : t('Borrar foto')}</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </Modal>
  );
};

const MyPhotosScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { user, refreshUser, addGalleryImage, removeGalleryImage } = useAuth();
  const imagen = useSubidaImagen('galeria', mensajeGaleria);
  const [lote, setLote] = useState<{ hecho: number; total: number } | null>(null);
  const [aviso, setAviso] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [borrando, setBorrando] = useState<string | null>(null);
  const [visor, setVisor] = useState<Foto | null>(null);
  const [recargando, setRecargando] = useState(false);

  const fotos = fotosGaleria(user);
  const huecos = huecosGaleria(user);
  const ocupado = Boolean(lote) || imagen.ocupado || Boolean(borrando);
  const lado = Math.floor((width - MARGEN * 2 - HUECO * (COLUMNAS - 1)) / COLUMNAS);
  const ladoPx = PixelRatio.getPixelSizeForLayoutSize(lado);

  useEffect(() => {
    if (Platform.OS === 'android') {
      NavigationBar.setBackgroundColorAsync(Colors.background).catch(() => {});
      NavigationBar.setButtonStyleAsync('dark').catch(() => {});
    }
    // Al abrir, la galería al día (puede haber cambiado desde la web).
    refreshUser().catch(() => {});
  }, [refreshUser]);

  const recargar = async () => {
    setRecargando(true);
    try {
      await refreshUser();
    } catch {
      // Sin conexión: se siguen mostrando las fotos que había.
    } finally {
      setRecargando(false);
    }
  };

  // Elige una o varias fotos (como mucho las que caben) y las sube de una en una.
  const anadir = async () => {
    if (ocupado || huecos <= 0) return;
    setAviso('');
    setError(null);
    const elegidas = await imagen.seleccionarVarias(huecos);
    const { aSubir, sobran } = repartirSubida(elegidas, huecos);
    if (!aSubir.length) return;
    const total = aSubir.length;
    let subidas = 0;
    try {
      for (const foto of aSubir) {
        setLote({ hecho: subidas + 1, total });
        const archivo = await imagen.preparar(foto);
        if (!archivo) break; // no se pudo leer: el motivo queda en imagen.error
        const fallo: { error?: unknown } = {};
        const galeria = await imagen.subir(archivo, async (a, opciones) => {
          try {
            return await addGalleryImage(a, opciones);
          } catch (e) {
            fallo.error = e;
            throw e;
          }
        });
        if (!galeria) {
          // Cancelada o fallida (el motivo queda en imagen.error). Llena desde otro sitio: fotos reales.
          if (esGaleriaLlena(fallo.error)) await refreshUser().catch(() => {});
          break;
        }
        subidas += 1;
      }
    } finally {
      setLote(null);
    }
    setAviso(avisoLote(subidas, total, sobran));
  };

  const borrar = useCallback((foto: Foto) => {
    Alert.alert(
      t('Borrar foto'),
      t('¿Borrar la foto {n} de tu galería? Esta acción no se puede deshacer.', { n: foto.n }),
      [
        { text: t('Cancelar'), style: 'cancel' },
        {
          text: t('Borrar'),
          style: 'destructive',
          onPress: async () => {
            setAviso('');
            setError(null);
            imagen.limpiarError();
            setBorrando(foto.url);
            try {
              await removeGalleryImage(foto.url);
              setVisor(null);
            } catch (e) {
              // 404: ya se había borrado (p. ej. desde la web); el contexto ya recargó el perfil.
              setVisor(null);
              setError(mensajeDeError(e, t('No se pudo borrar la foto. Inténtalo de nuevo.')));
            } finally {
              setBorrando(null);
            }
          },
        },
      ],
    );
  }, [removeGalleryImage, imagen]);

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />

      <View style={styles.header}>
        <TouchableOpacity style={styles.headerBoton} onPress={() => router.back()} accessibilityRole="button" accessibilityLabel={t('Volver')}>
          <Ionicons name="arrow-back" size={24} color={Colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{t('Mis fotos')}</Text>
        <View style={styles.headerHueco} />
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}
        refreshControl={<RefreshControl refreshing={recargando} onRefresh={recargar} tintColor={Colors.primary} colors={[Colors.primary]} />}
      >
        <View style={styles.cabecera}>
          <Text style={styles.contador} accessibilityLabel={t('{n} de {max} fotos', { n: fotos.length, max: MAX_GALERIA })}>
            {`${fotos.length}/${MAX_GALERIA}`}
          </Text>
          <Text style={styles.textoTenue}>
            {t('Aparecen en tu perfil público. Puedes añadir hasta {max} (JPEG, PNG, WebP o HEIC). Toca una foto para verla en grande.', { max: MAX_GALERIA })}
          </Text>
        </View>

        <View style={styles.rejilla}>
          {fotos.map((url, i) => (
            <View key={url} style={[styles.celda, { width: lado, height: lado }]}>
              <TouchableOpacity
                style={styles.flex}
                onPress={() => setVisor({ url, n: i + 1 })}
                activeOpacity={0.85}
                accessibilityRole="imagebutton"
                accessibilityLabel={t('Ver en grande la foto {n}', { n: i + 1 })}
              >
                <Image source={{ uri: miniatura(url, ladoPx, ladoPx) }} style={styles.miniatura} />
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.quitar}
                onPress={() => borrar({ url, n: i + 1 })}
                disabled={ocupado}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel={t('Borrar la foto {n}', { n: i + 1 })}
              >
                {borrando === url
                  ? <ActivityIndicator size="small" color={Colors.textLight} />
                  : <Ionicons name="trash-outline" size={16} color={Colors.textLight} />}
              </TouchableOpacity>
            </View>
          ))}
          {huecos > 0 ? (
            <TouchableOpacity
              style={[styles.celda, styles.anadir, { width: lado, height: lado }, ocupado && styles.desactivado]}
              onPress={anadir}
              disabled={ocupado}
              accessibilityRole="button"
              accessibilityLabel={t('Añadir fotos')}
            >
              <Ionicons name="add" size={30} color={Colors.primaryDark} />
              <Text style={styles.anadirTexto}>{ocupado ? t('Un momento…') : t('Añadir fotos')}</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {!fotos.length ? (
          <Text style={styles.vacio}>{t('Aún no tienes fotos. Añade algunas para que los demás médicos te conozcan mejor.')}</Text>
        ) : null}
        {huecos === 0 ? (
          <Text style={styles.textoTenue}>{t('Has llegado al máximo de {max} fotos. Borra alguna para añadir otras.', { max: MAX_GALERIA })}</Text>
        ) : null}

        <View style={styles.avisos}>
          <ProgresoSubida {...imagen} que={lote ? textoLote(lote.hecho, lote.total) : t('foto')} />
          {aviso ? (
            <View style={styles.aviso}>
              <Ionicons name="information-circle-outline" size={20} color={Colors.info} />
              <Text style={styles.avisoTexto}>{aviso}</Text>
            </View>
          ) : null}
          {error ? (
            <View style={[styles.aviso, styles.avisoError]} accessibilityRole="alert">
              <Ionicons name="alert-circle-outline" size={20} color={Colors.error} />
              <Text style={styles.errorTexto}>{error}</Text>
            </View>
          ) : null}
        </View>
      </ScrollView>

      <Visor foto={visor} total={fotos.length} borrando={Boolean(borrando)} cerrar={() => setVisor(null)} borrar={borrar} />
    </View>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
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
  headerHueco: {
    width: 44,
  },
  headerTitle: {
    color: Colors.text,
    fontSize: 18,
    fontWeight: '700',
  },
  content: {
    padding: MARGEN,
    gap: 16,
  },
  cabecera: {
    gap: 6,
  },
  contador: {
    color: Colors.primaryDark,
    fontSize: 22,
    fontWeight: '700',
  },
  textoTenue: {
    color: Colors.textSecondary,
    fontSize: 14,
    lineHeight: 20,
  },
  rejilla: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: HUECO,
  },
  celda: {
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: Colors.surfaceGray,
  },
  miniatura: {
    width: '100%',
    height: '100%',
  },
  quitar: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: Medidas.botonIconoSm,
    height: Medidas.botonIconoSm,
    borderRadius: Medidas.botonIconoSm / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
  },
  anadir: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: Colors.primary,
    backgroundColor: Colors.surface,
  },
  anadirTexto: {
    color: Colors.primaryDark,
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  desactivado: {
    opacity: 0.5,
  },
  vacio: {
    color: Colors.textSecondary,
    fontSize: 15,
    lineHeight: 21,
    textAlign: 'center',
    paddingHorizontal: 16,
  },
  avisos: {
    gap: 10,
  },
  aviso: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(33, 150, 243, 0.08)',
  },
  avisoTexto: {
    flex: 1,
    color: Colors.text,
    fontSize: 14,
    lineHeight: 20,
  },
  avisoError: {
    backgroundColor: 'rgba(244, 67, 54, 0.08)',
  },
  errorTexto: {
    flex: 1,
    color: Colors.error,
    fontSize: 14,
    lineHeight: 20,
  },
  visor: {
    flex: 1,
    backgroundColor: '#000000',
  },
  visorBarra: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
  },
  visorBoton: {
    width: Medidas.botonIcono,
    height: Medidas.botonIcono,
    alignItems: 'center',
    justifyContent: 'center',
  },
  visorTitulo: {
    color: Colors.textLight,
    fontSize: 16,
    fontWeight: '600',
  },
  visorCuerpo: {
    flex: 1,
    justifyContent: 'center',
  },
  visorImagen: {
    width: '100%',
    height: '100%',
  },
  visorBorrar: {
    flexDirection: 'row',
    alignSelf: 'center',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 20,
    minHeight: Medidas.altoControl,
    borderRadius: Medidas.altoControl / 2,
    backgroundColor: Colors.error,
  },
  visorBorrarTexto: {
    color: Colors.textLight,
    fontSize: 15,
    fontWeight: '600',
  },
});

export default MyPhotosScreen;
