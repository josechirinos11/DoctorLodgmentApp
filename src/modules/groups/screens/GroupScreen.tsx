import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, type ListRenderItem, Pressable, RefreshControl, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import AvatarUsuario from '../../../components/AvatarUsuario';
import BotonGrupo from '../../../components/grupos/BotonGrupo';
import EditarPublicacion from '../../../components/publicaciones/EditarPublicacion';
import TarjetaPublicacion from '../../../components/publicaciones/TarjetaPublicacion';
import VisorFotos from '../../../components/VisorFotos';
import Colors from '../../../constants/Colors';
import { Medidas } from '../../../constants/Medidas';
import { useAuth } from '../../../context/AuthContext';
import { useEspecialidades } from '../../../hooks/useEspecialidades';
import { useOpcionesPublicacion } from '../../../hooks/useOpcionesPublicacion';
import { usePublicacionesPaginadas } from '../../../hooks/usePublicacionesPaginadas';
import { gruposService } from '../../../services/grupos';
import { t } from '../../../i18n';
import type { Grupo, Publicacion } from '../../../types';
import {
  esDelGrupo, esGrupoNoDisponible, textoGrupoNoDisponible, mensajeErrorGrupo, mensajeErrorPublicacionesGrupo, motivoSinPublicarEnGrupo,
  nombreGrupo, puedePublicarEnGrupo, textoMiembroDesde, textoMiembros,
} from '../../../utils/grupos';
import { nombreCompleto } from '../../../utils/perfil';
import { idDeRuta } from '../../../utils/perfilPublico';
import { puedeBorrarPublicacion } from '../../../utils/publicaciones';
import { Estado, MARGEN, PieLista, Separador } from '../../events/components/comunes';
import { rutaEvento } from '../../events/navegacion';
import {
  abrirPublicacion, abrirPublicar, entregarPublicacion, useRecibirCambiosPublicaciones, useRecibirPublicacion,
} from '../../home/navegacion';
import { abrirMiembrosGrupo, tomarGrupoVisto } from '../navegacion';

// Página de un grupo (F5.13; como /grupos/:id de la web, F5.09): ruta /grupos/<id>
// (app/grupos/[id].tsx, deep link doctorlodgment://grupos/<id>). Cabecera con el nombre, la
// descripción, los miembros (abre su lista) y unirse/salir; «Publicar en el grupo» (solo miembros y
// administrador: abre /publicar con el grupo ya elegido, y la publicación vuelve arriba sin recargar)
// y las publicaciones del grupo (GET /groups/:id/posts, 20 por página con scroll infinito) con la
// misma tarjeta que el feed: «me gusta», comentarios en el detalle y editar/borrar en el «…».
// Sin el título verificado se puede leer pero no unirse ni publicar.

type Carga =
  | { estado: 'cargando' }
  | { estado: 'listo'; grupo: Grupo }
  | { estado: 'no_disponible' }
  | { estado: 'error'; mensaje: string };

type Visor = { fotos: string[]; inicio: number; titulo: string } | null;

const volver = () => {
  if (router.canGoBack()) router.back();
  else router.replace('/home');
};
const abrirAutor = (id: string) => router.push(`/medico/${encodeURIComponent(id)}`);
const abrirEvento = (id: string) => router.push(rutaEvento(id));
const abrirComentarios = (p: Publicacion) => abrirPublicacion(p, { comentar: !(p.commentsCount > 0) });

const GroupScreen = () => {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = idDeRuta(params.id);
  const { user, isLoading, isAuthenticated } = useAuth();

  // Abierta por deep link sin sesión: al login.
  useEffect(() => {
    if (!isLoading && !isAuthenticated) router.replace('/login');
  }, [isLoading, isAuthenticated]);

  const especialidades = useEspecialidades();
  const [carga, setCarga] = useState<Carga>(() => {
    const visto = id ? tomarGrupoVisto(id) : null;
    return visto ? { estado: 'listo', grupo: visto } : { estado: 'cargando' };
  });
  const [intento, setIntento] = useState(0);
  const [visor, setVisor] = useState<Visor>(null);

  useEffect(() => {
    if (!id) {
      setCarga({ estado: 'no_disponible' });
      return undefined;
    }
    const control = new AbortController();
    gruposService
      .detalle(id, control.signal)
      .then((grupo) => !control.signal.aborted && setCarga({ estado: 'listo', grupo }))
      .catch((e) => {
        if (control.signal.aborted) return;
        if (esGrupoNoDisponible(e)) setCarga({ estado: 'no_disponible' });
        // Si falla al recargar, se conserva lo que ya se veía.
        else setCarga((c) => (c.estado === 'listo' ? c : { estado: 'error', mensaje: mensajeErrorGrupo(e) }));
      });
    return () => control.abort();
  }, [id, intento]);

  const lista = usePublicacionesPaginadas({
    clave: id ?? '',
    activa: Boolean(id),
    cargar: (pagina, signal) => gruposService.publicaciones(id ?? '', pagina, signal),
    mensaje: mensajeErrorPublicacionesGrupo,
  });
  const { insertar, actualizar, quitar, modificar } = lista;
  const { opciones, borrando, editando, cerrarEdicion } = useOpcionesPublicacion(user, quitar);

  // La publicación hecha desde aquí vuelve arriba. Si en el formulario se cambió de grupo (o se quitó),
  // no es de este: se vuelve a entregar para que la reciba el feed.
  const recibir = useCallback((p: Publicacion) => {
    if (id && esDelGrupo(p, id)) insertar(p);
    else entregarPublicacion(p);
  }, [id, insertar]);
  useRecibirPublicacion(recibir);
  useRecibirCambiosPublicaciones(actualizar, quitar);

  const alCambiarGrupo = useCallback((grupo: Grupo) => setCarga({ estado: 'listo', grupo }), []);

  const abrirFoto = useCallback((p: Publicacion, indice: number) => {
    setVisor({ fotos: p.images.map((i) => i.url), inicio: indice, titulo: t('la publicación de {nombre}', { nombre: nombreCompleto(p.author) || t('un médico') }) });
  }, []);

  const anchoTarjeta = width - MARGEN * 2;
  const catalogo = especialidades.lista;
  const renderItem: ListRenderItem<Publicacion> = useCallback(
    ({ item }) => (
      <View style={borrando === item._id ? styles.borrando : null}>
        <TarjetaPublicacion
          publicacion={item}
          ancho={anchoTarjeta}
          catalogo={catalogo}
          alAbrirAutor={abrirAutor}
          alAbrirEvento={abrirEvento}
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

  const recargar = () => {
    lista.recargar();
    setIntento((n) => n + 1);
  };

  const cabeceraPantalla = (titulo: string) => (
    <View style={styles.header}>
      <TouchableOpacity style={styles.headerBoton} onPress={volver} accessibilityRole="button" accessibilityLabel={t('Volver')}>
        <Ionicons name="arrow-back" size={24} color={Colors.text} />
      </TouchableOpacity>
      <Text style={styles.headerTitle} numberOfLines={1} accessibilityRole="header">{titulo}</Text>
      <View style={styles.headerHueco} />
    </View>
  );

  if (carga.estado !== 'listo') {
    return (
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <StatusBar style="dark" />
        {cabeceraPantalla(t('Grupo'))}
        {carga.estado === 'no_disponible' ? (
          <Estado icono="people-outline" titulo={t('Grupo no disponible')} texto={textoGrupoNoDisponible()} accion={{ texto: t('Volver'), onPress: volver }} />
        ) : carga.estado === 'error' ? (
          <Estado icono="cloud-offline-outline" titulo={t('No se pudo cargar el grupo')} texto={carga.mensaje} accion={{ texto: t('Reintentar'), onPress: () => setIntento((n) => n + 1) }} />
        ) : (
          <Estado icono="people-outline" titulo={t('Cargando el grupo…')} cargando />
        )}
      </View>
    );
  }

  const g = carga.grupo;
  const nombre = nombreGrupo(g);
  const motivoPublicar = motivoSinPublicarEnGrupo(g, user);

  const cabecera = (
    <View style={styles.cabecera}>
      <View style={styles.ficha}>
        <View style={styles.fichaFila}>
          <View style={styles.icono}>
            <Ionicons name="people" size={26} color={Colors.primaryDark} />
          </View>
          <Text style={styles.nombre} accessibilityRole="header">{nombre}</Text>
        </View>
        <Text style={styles.descripcion}>
          {g.description || t('Grupo de la especialidad: casos, dudas, congresos y novedades entre colegas.')}
        </Text>
        <View style={styles.datos}>
          <TouchableOpacity
            style={styles.miembros}
            onPress={() => abrirMiembrosGrupo(g._id)}
            accessibilityRole="button"
            accessibilityLabel={t('{miembros}. Ver los miembros', { miembros: textoMiembros(g.membersCount) })}
            hitSlop={6}
          >
            <Ionicons name="people-outline" size={16} color={Colors.primaryDark} />
            <Text style={styles.miembrosTexto}>{textoMiembros(g.membersCount)}</Text>
            <Ionicons name="chevron-forward" size={16} color={Colors.primaryDark} />
          </TouchableOpacity>
          {g.member ? (
            <View style={styles.chipMiembro}>
              <Ionicons name="checkmark" size={13} color={Colors.primaryDark} />
              <Text style={styles.chipMiembroTexto}>{textoMiembroDesde(g.memberSince)}</Text>
            </View>
          ) : null}
        </View>
        {/* Sin conMotivo: si no puede unirse, el motivo sale una sola vez, en el bloque de publicar. */}
        <BotonGrupo grupo={g} alCambiar={alCambiarGrupo} />
      </View>

      {puedePublicarEnGrupo(g, user) ? (
        <Pressable
          style={styles.publicar}
          onPress={() => abrirPublicar({ grupo: g._id })}
          accessibilityRole="button"
          accessibilityLabel={t('Publicar en {nombre}', { nombre })}
          accessibilityHint={t('Abre el formulario con este grupo ya elegido')}
        >
          <AvatarUsuario usuario={user} tamano={40} />
          <Text style={styles.publicarTexto} numberOfLines={1}>{t('Publicar en el grupo…')}</Text>
          <Ionicons name="images-outline" size={22} color={Colors.primaryDark} />
        </Pressable>
      ) : motivoPublicar ? (
        <View style={styles.bloqueado}>
          <Ionicons name="lock-closed-outline" size={18} color={Colors.textSecondary} />
          <Text style={styles.bloqueadoTexto}>{motivoPublicar}</Text>
        </View>
      ) : null}

      <Text style={styles.seccionTitulo} accessibilityRole="header">{t('Publicaciones')}</Text>
      {lista.error && lista.cargada ? <Text style={styles.errorBarra} accessibilityRole="alert">{lista.error}</Text> : null}
    </View>
  );

  let vacio: React.ReactElement | null = null;
  if (lista.cargando && !lista.cargada) vacio = <Estado icono="newspaper-outline" titulo={t('Cargando publicaciones…')} cargando />;
  else if (lista.error && !lista.cargada) {
    vacio = <Estado icono="cloud-offline-outline" titulo={t('No se pudieron cargar las publicaciones')} texto={lista.error} accion={{ texto: t('Reintentar'), onPress: lista.reintentar }} />;
  } else if (lista.cargada) {
    vacio = (
      <Estado
        icono="newspaper-outline"
        titulo={t('Aún no hay publicaciones en este grupo')}
        texto={g.member ? t('Sé el primero en compartir algo con el grupo.') : t('Únete y sé el primero en compartir algo.')}
        accion={puedePublicarEnGrupo(g, user) ? { texto: t('Publicar'), onPress: () => abrirPublicar({ grupo: g._id }) } : undefined}
      />
    );
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />
      {cabeceraPantalla(nombre)}
      <FlatList
        data={lista.publicaciones}
        keyExtractor={(p) => p._id}
        renderItem={renderItem}
        ListHeaderComponent={cabecera}
        ListEmptyComponent={vacio ?? undefined}
        ListFooterComponent={
          <PieLista
            masCargando={lista.masCargando}
            errorMas={lista.errorMas}
            alReintentar={() => lista.pedirMas(true)}
            fin={lista.cargada && !lista.hayMas && lista.publicaciones.length > 0}
            textoFin={t('No hay más publicaciones.')}
          />
        }
        ItemSeparatorComponent={Separador}
        contentContainerStyle={[styles.contenido, { paddingBottom: insets.bottom + 24 }, lista.cargando && lista.cargada && !lista.recargando ? styles.recargando : null]}
        onEndReached={() => lista.pedirMas(false)}
        onEndReachedThreshold={0.6}
        initialNumToRender={4}
        windowSize={7}
        refreshControl={<RefreshControl refreshing={lista.recargando} onRefresh={recargar} tintColor={Colors.primary} colors={[Colors.primary]} />}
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: Colors.background,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
    gap: 8,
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
    flex: 1,
    color: Colors.text,
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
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
  ficha: {
    gap: 10,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.divider,
    backgroundColor: Colors.background,
  },
  fichaFila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  icono: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(139, 195, 74, 0.15)',
  },
  nombre: {
    flex: 1,
    color: Colors.text,
    fontSize: 21,
    fontWeight: '700',
    lineHeight: 27,
  },
  descripcion: {
    color: Colors.textSecondary,
    fontSize: 14,
    lineHeight: 20,
  },
  datos: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
  },
  miembros: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 32,
  },
  miembrosTexto: {
    color: Colors.primaryDark,
    fontSize: 14,
    fontWeight: '600',
  },
  chipMiembro: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: 'rgba(139, 195, 74, 0.2)',
  },
  chipMiembroTexto: {
    color: Colors.primaryDark,
    fontSize: 12,
    fontWeight: '600',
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
  bloqueado: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: Colors.surfaceGray,
  },
  bloqueadoTexto: {
    flex: 1,
    color: Colors.textSecondary,
    fontSize: 14,
    lineHeight: 20,
  },
  seccionTitulo: {
    color: Colors.text,
    fontSize: 17,
    fontWeight: '700',
    marginTop: 4,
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
});

export default GroupScreen;
