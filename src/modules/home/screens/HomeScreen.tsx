import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator, FlatList, type ListRenderItem, Pressable, RefreshControl, StyleSheet, Text, TouchableOpacity, useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AvatarUsuario from '../../../components/AvatarUsuario';
import AvisoPush from '../../../components/AvisoPush';
import AvisoVerificacion from '../../../components/AvisoVerificacion';
import GruposDestacados from '../../../components/grupos/GruposDestacados';
import EditarPublicacion from '../../../components/publicaciones/EditarPublicacion';
import TarjetaPublicacion from '../../../components/publicaciones/TarjetaPublicacion';
import VisorFotos from '../../../components/VisorFotos';
import Colors from '../../../constants/Colors';
import { Medidas } from '../../../constants/Medidas';
import { useAuth } from '../../../context/AuthContext';
import { useNotificaciones } from '../../../context/NotificacionesContext';
import { useEspecialidades } from '../../../hooks/useEspecialidades';
import { useFeed } from '../../../hooks/useFeed';
import { useOpcionesPublicacion } from '../../../hooks/useOpcionesPublicacion';
import { t } from '../../../i18n';
import type { Publicacion } from '../../../types';
import { textoGlobo } from '../../../utils/chat';
import { etiquetaNotificaciones } from '../../../utils/notificaciones';
import { nombreCompleto } from '../../../utils/perfil';
import { motivoSinPublicar, puedeBorrarPublicacion } from '../../../utils/publicaciones';
import { abrirMedicos } from '../../doctors/navegacion';
import { BotonSecundario, Estado, MARGEN, Separador } from '../../events/components/comunes';
import { rutaEvento } from '../../events/navegacion';
import { abrirGrupo, abrirGrupos } from '../../groups/navegacion';
import { abrirNotificaciones } from '../../notifications/navegacion';
import { abrirPublicacion, abrirPublicar, useRecibirCambiosPublicaciones, useRecibirPublicacion } from '../navegacion';

// Pestaña Inicio (F5.10): el feed real (GET /feed, F5.05) con scroll infinito por cursor y «tirar
// para refrescar», como /inicio de la web (F5.06). Publicaciones propias, de los médicos que sigo y
// de mis grupos; con `descubrimiento` (no sigo a nadie) se avisa de que el feed se personaliza al
// seguir a otros médicos. Publicar abre la pantalla modal `NewPostScreen` (ruta /publicar); la
// publicación nueva se pone arriba sin recargar. Editar (solo el texto) y borrar las propias
// (borrar también un administrador) desde el menú «…» de la tarjeta. «Me gusta» en la propia tarjeta
// y comentarios en el detalle de la publicación (F5.11, ruta /publicacion/<id>), cuyos cambios se
// aplican al volver sin recargar. El aviso de descubrimiento y el botón «Médicos» de la cabecera
// abren el directorio de colegas para seguirlos (F5.12, ruta /medicos). Arriba, «Tus grupos» y el botón
// «Grupos» de la cabecera llevan a los grupos por especialidad (F5.13, ruta /grupos); el chip de grupo
// de cada publicación abre su página. La campana de la cabecera lleva el total real de notificaciones
// sin leer y abre el centro de notificaciones (F6.11, ruta /notificaciones).

type Visor = { fotos: string[]; inicio: number; titulo: string } | null;

const abrirAutor = (id: string) => router.push(`/medico/${encodeURIComponent(id)}`);
const abrirEventoDePublicacion = (id: string) => router.push(rutaEvento(id));
const abrirGrupoDePublicacion = (id: string) => abrirGrupo(id);
// Sin comentarios, el detalle se abre con el teclado listo para escribir.
const abrirComentarios = (p: Publicacion) => abrirPublicacion(p, { comentar: !(p.commentsCount > 0) });

const HomeScreen = () => {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { user } = useAuth();
  const especialidades = useEspecialidades();
  const feed = useFeed();
  const { noLeidas } = useNotificaciones();
  const [visor, setVisor] = useState<Visor>(null);

  const { insertar, actualizar, quitar, modificar } = feed;
  const { opciones, borrando, editando, cerrarEdicion } = useOpcionesPublicacion(user, quitar);
  useRecibirPublicacion(insertar);
  useRecibirCambiosPublicaciones(actualizar, quitar);

  const motivo = motivoSinPublicar(user);
  const anchoTarjeta = width - MARGEN * 2;
  const catalogo = especialidades.lista;

  const abrirFoto = useCallback((p: Publicacion, indice: number) => {
    setVisor({ fotos: p.images.map((i) => i.url), inicio: indice, titulo: t('la publicación de {nombre}', { nombre: nombreCompleto(p.author) || t('un médico') }) });
  }, []);

  const renderItem: ListRenderItem<Publicacion> = useCallback(
    ({ item }) => (
      <View style={borrando === item._id ? styles.borrando : null}>
        <TarjetaPublicacion
          publicacion={item}
          ancho={anchoTarjeta}
          catalogo={catalogo}
          alAbrirAutor={abrirAutor}
          alAbrirEvento={abrirEventoDePublicacion}
          alAbrirGrupo={abrirGrupoDePublicacion}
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
      {/* Pide el permiso de notificaciones explicando para qué (F6.10). */}
      <AvisoPush />
      {motivo ? (
        <AvisoVerificacion accion={t('publicar en el feed')} />
      ) : (
        <Pressable
          style={styles.publicar}
          onPress={() => abrirPublicar()}
          accessibilityRole="button"
          accessibilityLabel={t('Publicar')}
          accessibilityHint={t('Abre el formulario para escribir y añadir fotos')}
        >
          <AvatarUsuario usuario={user} tamano={40} />
          <Text style={styles.publicarTexto} numberOfLines={1}>{t('¿Qué quieres compartir?')}</Text>
          <Ionicons name="images-outline" size={22} color={Colors.primaryDark} />
        </Pressable>
      )}
      <GruposDestacados usuario={user} />
      {feed.descubrimiento && feed.publicaciones.length > 0 ? (
        <View style={styles.descubrimiento} accessibilityRole="summary">
          <Ionicons name="compass-outline" size={22} color={Colors.primaryDark} />
          <View style={styles.flex}>
            <Text style={styles.descubrimientoTexto}>
              {t('Todavía no sigues a nadie: te mostramos publicaciones de colegas de tus especialidades. Sigue a otros médicos para personalizar tu feed.')}
            </Text>
            <TouchableOpacity onPress={() => abrirMedicos({ especialidad: user?.specialties?.[0] })} accessibilityRole="button" hitSlop={6}>
              <Text style={styles.enlace}>{t('Buscar médicos')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : null}
      {feed.aviso ? <Text style={styles.aviso} accessibilityLiveRegion="polite">{feed.aviso}</Text> : null}
      {feed.error && feed.cargada ? <Text style={styles.errorBarra} accessibilityRole="alert">{feed.error}</Text> : null}
    </View>
  );

  let vacio: React.ReactElement | null = null;
  if (feed.cargando && !feed.cargada) vacio = <Estado icono="newspaper-outline" titulo={t('Cargando publicaciones…')} cargando />;
  else if (feed.error && !feed.cargada) {
    vacio = <Estado icono="cloud-offline-outline" titulo={t('No se pudo cargar el feed')} texto={feed.error} accion={{ texto: t('Reintentar'), onPress: feed.reintentar }} />;
  } else if (feed.cargada) {
    vacio = (
      <Estado
        icono="newspaper-outline"
        titulo={t('Todavía no hay publicaciones')}
        texto={motivo
          ? t('Aquí verás lo que comparten los médicos que sigas y tus grupos por especialidad.')
          : t('Comparte un caso, una duda o el próximo congreso al que vas: tus colegas lo verán aquí.')}
        accion={motivo ? undefined : { texto: t('Publicar'), onPress: () => abrirPublicar() }}
      />
    );
  }

  let pie: React.ReactElement | null = null;
  if (feed.masCargando) pie = <ActivityIndicator style={styles.pie} color={Colors.primary} />;
  else if (feed.errorMas) {
    pie = (
      <View style={styles.pie}>
        <Text style={styles.errorTexto}>{feed.errorMas}</Text>
        <BotonSecundario texto={t('Reintentar')} onPress={() => feed.pedirMas(true)} />
      </View>
    );
  } else if (feed.cargada && !feed.hayMas && feed.publicaciones.length > 0) {
    pie = <Text style={[styles.pie, styles.tenue]}>{t('No hay más publicaciones.')}</Text>;
  }

  const nombre = user?.name?.trim();
  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />
      <View style={styles.titulo}>
        <View style={styles.flex}>
          <Text style={styles.tituloTexto} accessibilityRole="header">{t('Inicio')}</Text>
          <Text style={styles.saludo} numberOfLines={1}>{nombre ? t('Hola, {nombre}', { nombre }) : t('Hola')}</Text>
        </View>
        <TouchableOpacity
          style={styles.botonMedicos}
          onPress={() => abrirNotificaciones()}
          accessibilityRole="button"
          accessibilityLabel={noLeidas > 0 ? t('Notificaciones, {pendientes}', { pendientes: etiquetaNotificaciones(noLeidas) }) : t('Notificaciones')}
          accessibilityHint={t('Abre tus notificaciones')}
        >
          <Ionicons name={noLeidas > 0 ? 'notifications' : 'notifications-outline'} size={22} color={Colors.primaryDark} />
          {noLeidas > 0 ? (
            <View style={styles.globo} pointerEvents="none">
              <Text style={styles.globoTexto}>{textoGlobo(noLeidas)}</Text>
            </View>
          ) : null}
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.botonMedicos}
          onPress={() => abrirGrupos()}
          accessibilityRole="button"
          accessibilityLabel={t('Grupos')}
          accessibilityHint={t('Grupos por especialidad')}
        >
          <Ionicons name="chatbubbles-outline" size={22} color={Colors.primaryDark} />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.botonMedicos}
          onPress={() => abrirMedicos()}
          accessibilityRole="button"
          accessibilityLabel={t('Médicos')}
          accessibilityHint={t('Busca colegas y síguelos')}
        >
          <Ionicons name="people-outline" size={22} color={Colors.primaryDark} />
        </TouchableOpacity>
        {!motivo ? (
          <TouchableOpacity style={styles.botonPublicar} onPress={() => abrirPublicar()} accessibilityRole="button" accessibilityLabel={t('Nueva publicación')}>
            <Ionicons name="add" size={20} color={Colors.textLight} />
            <Text style={styles.botonPublicarTexto}>{t('Publicar')}</Text>
          </TouchableOpacity>
        ) : null}
      </View>
      <FlatList
        data={feed.publicaciones}
        keyExtractor={(p) => p._id}
        renderItem={renderItem}
        ListHeaderComponent={cabecera}
        ListEmptyComponent={vacio ?? undefined}
        ListFooterComponent={pie ?? undefined}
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
          cerrarEdicion();
        }}
        alDesaparecer={quitar}
        alCerrar={cerrarEdicion}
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
    width: Medidas.botonIcono,
    height: Medidas.botonIcono,
    borderRadius: Medidas.botonIcono / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surface,
  },
  globo: {
    position: 'absolute',
    top: -2,
    right: -4,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.error,
    borderWidth: 2,
    borderColor: Colors.background,
  },
  globoTexto: {
    color: Colors.textLight,
    fontSize: 11,
    fontWeight: '700',
  },
  botonPublicar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingLeft: 10,
    paddingRight: 14,
    height: Medidas.altoControlSm,
    borderRadius: Medidas.altoControlSm / 2,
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
