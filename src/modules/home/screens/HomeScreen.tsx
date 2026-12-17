import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator, Alert, FlatList, type ListRenderItem, Pressable, RefreshControl, StyleSheet, Text, TouchableOpacity,
  useWindowDimensions, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AvatarUsuario from '../../../components/AvatarUsuario';
import AvisoVerificacion from '../../../components/AvisoVerificacion';
import EditarPublicacion from '../../../components/publicaciones/EditarPublicacion';
import TarjetaPublicacion from '../../../components/publicaciones/TarjetaPublicacion';
import VisorFotos from '../../../components/VisorFotos';
import Colors from '../../../constants/Colors';
import { useAuth } from '../../../context/AuthContext';
import { useEspecialidades } from '../../../hooks/useEspecialidades';
import { useFeed } from '../../../hooks/useFeed';
import { publicacionesService } from '../../../services/publicaciones';
import type { Publicacion } from '../../../types';
import { nombreCompleto } from '../../../utils/perfil';
import {
  esPublicacionNoDisponible, mensajeErrorBorrar, motivoSinPublicar, PUBLICACION_NO_DISPONIBLE, puedeBorrarPublicacion,
  puedeEditarPublicacion,
} from '../../../utils/publicaciones';
import { abrirMedicos } from '../../doctors/navegacion';
import { BotonSecundario, Estado, MARGEN, Separador } from '../../events/components/comunes';
import { rutaEvento } from '../../events/navegacion';
import { abrirPublicacion, abrirPublicar, useRecibirCambiosPublicaciones, useRecibirPublicacion } from '../navegacion';

// Pestaña Inicio (F5.10): el feed real (GET /feed, F5.05) con scroll infinito por cursor y «tirar
// para refrescar», como /inicio de la web (F5.06). Publicaciones propias, de los médicos que sigo y
// de mis grupos; con `descubrimiento` (no sigo a nadie) se avisa de que el feed se personaliza al
// seguir a otros médicos. Publicar abre la pantalla modal `NewPostScreen` (ruta /publicar); la
// publicación nueva se pone arriba sin recargar. Editar (solo el texto) y borrar las propias
// (borrar también un administrador) desde el menú «…» de la tarjeta. «Me gusta» en la propia tarjeta
// y comentarios en el detalle de la publicación (F5.11, ruta /publicacion/<id>), cuyos cambios se
// aplican al volver sin recargar. El aviso de descubrimiento y el botón «Médicos» de la cabecera
// abren el directorio de colegas para seguirlos (F5.12, ruta /medicos).

type Visor = { fotos: string[]; inicio: number; titulo: string } | null;

const abrirAutor = (id: string) => router.push(`/medico/${encodeURIComponent(id)}`);
const abrirEventoDePublicacion = (id: string) => router.push(rutaEvento(id));
// Sin comentarios, el detalle se abre con el teclado listo para escribir.
const abrirComentarios = (p: Publicacion) => abrirPublicacion(p, { comentar: !(p.commentsCount > 0) });

const HomeScreen = () => {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { user } = useAuth();
  const especialidades = useEspecialidades();
  const feed = useFeed();
  const [visor, setVisor] = useState<Visor>(null);
  const [editando, setEditando] = useState<Publicacion | null>(null);
  const [borrando, setBorrando] = useState<string | null>(null);

  const { insertar, actualizar, quitar, modificar } = feed;
  useRecibirPublicacion(insertar);
  useRecibirCambiosPublicaciones(actualizar, quitar);

  const motivo = motivoSinPublicar(user);
  const anchoTarjeta = width - MARGEN * 2;
  const catalogo = especialidades.lista;

  const abrirFoto = useCallback((p: Publicacion, indice: number) => {
    setVisor({ fotos: p.images.map((i) => i.url), inicio: indice, titulo: `la publicación de ${nombreCompleto(p.author) || 'un médico'}` });
  }, []);

  const borrar = useCallback(async (p: Publicacion) => {
    setBorrando(p._id);
    try {
      await publicacionesService.borrar(p._id);
      quitar(p._id);
    } catch (e) {
      if (esPublicacionNoDisponible(e)) {
        quitar(p._id);
        Alert.alert('Publicación', PUBLICACION_NO_DISPONIBLE);
      } else {
        Alert.alert('No se pudo borrar', mensajeErrorBorrar(e));
      }
    } finally {
      setBorrando(null);
    }
  }, [quitar]);

  const opciones = useCallback((p: Publicacion) => {
    const acciones: { text: string; style?: 'cancel' | 'destructive'; onPress?: () => void }[] = [];
    if (puedeEditarPublicacion(p, user)) acciones.push({ text: 'Editar el texto', onPress: () => setEditando(p) });
    if (puedeBorrarPublicacion(p, user)) {
      acciones.push({
        text: 'Borrar',
        style: 'destructive',
        onPress: () => Alert.alert(
          'Borrar la publicación',
          'Se borrará con sus fotos, «me gusta» y comentarios. No se puede deshacer.',
          [
            { text: 'Cancelar', style: 'cancel' },
            { text: 'Borrar', style: 'destructive', onPress: () => { borrar(p); } },
          ],
        ),
      });
    }
    acciones.push({ text: 'Cancelar', style: 'cancel' });
    Alert.alert('Publicación', undefined, acciones, { cancelable: true });
  }, [user, borrar]);

  const renderItem: ListRenderItem<Publicacion> = useCallback(
    ({ item }) => (
      <View style={borrando === item._id ? styles.borrando : null}>
        <TarjetaPublicacion
          publicacion={item}
          ancho={anchoTarjeta}
          catalogo={catalogo}
          alAbrirAutor={abrirAutor}
          alAbrirEvento={abrirEventoDePublicacion}
          alAbrirFoto={abrirFoto}
          alOpciones={puedeBorrarPublicacion(item, user) ? opciones : undefined}
          usuario={user}
          alCambiar={modificar}
          alComentar={abrirComentarios}
        />
      </View>
    ),
    [anchoTarjeta, catalogo, abrirFoto, opciones, user, borrando, modificar],
  );

  const cabecera = (
    <View style={styles.cabecera}>
      {motivo ? (
        <AvisoVerificacion accion="publicar en el feed" />
      ) : (
        <Pressable
          style={styles.publicar}
          onPress={() => abrirPublicar()}
          accessibilityRole="button"
          accessibilityLabel="Publicar"
          accessibilityHint="Abre el formulario para escribir y añadir fotos"
        >
          <AvatarUsuario usuario={user} tamano={40} />
          <Text style={styles.publicarTexto} numberOfLines={1}>¿Qué quieres compartir?</Text>
          <Ionicons name="images-outline" size={22} color={Colors.primaryDark} />
        </Pressable>
      )}
      {feed.descubrimiento && feed.publicaciones.length > 0 ? (
        <View style={styles.descubrimiento} accessibilityRole="summary">
          <Ionicons name="compass-outline" size={22} color={Colors.primaryDark} />
          <View style={styles.flex}>
            <Text style={styles.descubrimientoTexto}>
              Todavía no sigues a nadie: te mostramos publicaciones de colegas de tus especialidades. Sigue a otros médicos para personalizar tu feed.
            </Text>
            <TouchableOpacity onPress={() => abrirMedicos({ especialidad: user?.specialties?.[0] })} accessibilityRole="button" hitSlop={6}>
              <Text style={styles.enlace}>Buscar médicos</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : null}
      {feed.aviso ? <Text style={styles.aviso} accessibilityLiveRegion="polite">{feed.aviso}</Text> : null}
      {feed.error && feed.cargada ? <Text style={styles.errorBarra} accessibilityRole="alert">{feed.error}</Text> : null}
    </View>
  );

  let vacio: React.ReactElement | null = null;
  if (feed.cargando && !feed.cargada) vacio = <Estado icono="newspaper-outline" titulo="Cargando publicaciones…" cargando />;
  else if (feed.error && !feed.cargada) {
    vacio = <Estado icono="cloud-offline-outline" titulo="No se pudo cargar el feed" texto={feed.error} accion={{ texto: 'Reintentar', onPress: feed.reintentar }} />;
  } else if (feed.cargada) {
    vacio = (
      <Estado
        icono="newspaper-outline"
        titulo="Todavía no hay publicaciones"
        texto={motivo
          ? 'Aquí verás lo que comparten los médicos que sigas y tus grupos por especialidad.'
          : 'Comparte un caso, una duda o el próximo congreso al que vas: tus colegas lo verán aquí.'}
        accion={motivo ? undefined : { texto: 'Publicar', onPress: () => abrirPublicar() }}
      />
    );
  }

  let pie: React.ReactElement | null = null;
  if (feed.masCargando) pie = <ActivityIndicator style={styles.pie} color={Colors.primary} />;
  else if (feed.errorMas) {
    pie = (
      <View style={styles.pie}>
        <Text style={styles.errorTexto}>{feed.errorMas}</Text>
        <BotonSecundario texto="Reintentar" onPress={() => feed.pedirMas(true)} />
      </View>
    );
  } else if (feed.cargada && !feed.hayMas && feed.publicaciones.length > 0) {
    pie = <Text style={[styles.pie, styles.tenue]}>No hay más publicaciones.</Text>;
  }

  const nombre = user?.name?.trim();
  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />
      <View style={styles.titulo}>
        <View style={styles.flex}>
          <Text style={styles.tituloTexto} accessibilityRole="header">Inicio</Text>
          <Text style={styles.saludo} numberOfLines={1}>{nombre ? `Hola, ${nombre}` : 'Hola'}</Text>
        </View>
        <TouchableOpacity
          style={styles.botonMedicos}
          onPress={() => abrirMedicos()}
          accessibilityRole="button"
          accessibilityLabel="Médicos"
          accessibilityHint="Busca colegas y síguelos"
        >
          <Ionicons name="people-outline" size={22} color={Colors.primaryDark} />
        </TouchableOpacity>
        {!motivo ? (
          <TouchableOpacity style={styles.botonPublicar} onPress={() => abrirPublicar()} accessibilityRole="button" accessibilityLabel="Nueva publicación">
            <Ionicons name="add" size={20} color={Colors.textLight} />
            <Text style={styles.botonPublicarTexto}>Publicar</Text>
          </TouchableOpacity>
        ) : null}
      </View>
      <FlatList
        data={feed.publicaciones}
        keyExtractor={(p) => p._id}
        renderItem={renderItem}
        ListHeaderComponent={cabecera}
        ListEmptyComponent={vacio}
        ListFooterComponent={pie}
        ItemSeparatorComponent={Separador}
        contentContainerStyle={[styles.contenido, feed.cargando && feed.cargada && !feed.recargando ? styles.recargando : null]}
        onEndReached={() => feed.pedirMas(false)}
        onEndReachedThreshold={0.6}
        initialNumToRender={4}
        windowSize={7}
        refreshControl={<RefreshControl refreshing={feed.recargando} onRefresh={feed.recargar} tintColor={Colors.primary} colors={[Colors.primary]} />}
      />
      <VisorFotos fotos={visor?.fotos ?? []} inicio={visor?.inicio ?? null} titulo={visor?.titulo ?? ''} cerrar={() => setVisor(null)} />
      <EditarPublicacion
        publicacion={editando}
        alGuardar={(p) => {
          actualizar(p);
          setEditando(null);
        }}
        alDesaparecer={quitar}
        alCerrar={() => setEditando(null)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.surface,
  },
  flex: {
    flex: 1,
  },
  titulo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: MARGEN,
    paddingTop: 12,
    paddingBottom: 10,
    backgroundColor: Colors.background,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
  },
  tituloTexto: {
    color: Colors.text,
    fontSize: 26,
    fontWeight: '700',
  },
  saludo: {
    color: Colors.textSecondary,
    fontSize: 14,
  },
  botonMedicos: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surface,
  },
  botonPublicar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingLeft: 10,
    paddingRight: 14,
    height: 38,
    borderRadius: 19,
    backgroundColor: Colors.primaryDark,
  },
  botonPublicarTexto: {
    color: Colors.textLight,
    fontSize: 15,
    fontWeight: '600',
  },
  contenido: {
    padding: MARGEN,
    flexGrow: 1,
  },
  recargando: {
    opacity: 0.5,
  },
  cabecera: {
    gap: 12,
    marginBottom: 14,
  },
  publicar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.divider,
    backgroundColor: Colors.background,
  },
  publicarTexto: {
    flex: 1,
    color: Colors.textSecondary,
    fontSize: 16,
  },
  descubrimiento: {
    flexDirection: 'row',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(139, 195, 74, 0.12)',
  },
  descubrimientoTexto: {
    color: Colors.text,
    fontSize: 14,
    lineHeight: 20,
  },
  enlace: {
    marginTop: 6,
    color: Colors.primaryDark,
    fontSize: 14,
    fontWeight: '600',
  },
  aviso: {
    color: Colors.textSecondary,
    fontSize: 14,
    textAlign: 'center',
  },
  errorBarra: {
    color: Colors.error,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  borrando: {
    opacity: 0.4,
  },
  pie: {
    paddingVertical: 20,
    alignItems: 'center',
    textAlign: 'center',
    gap: 10,
  },
  tenue: {
    color: Colors.textSecondary,
    fontSize: 14,
  },
  errorTexto: {
    color: Colors.error,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
});

export default HomeScreen;
