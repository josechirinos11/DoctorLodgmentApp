import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, type ListRenderItem, RefreshControl, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import AvatarUsuario from '../../../components/AvatarUsuario';
import Colors from '../../../constants/Colors';
import { Medidas } from '../../../constants/Medidas';
import { useAuth } from '../../../context/AuthContext';
import { useChat } from '../../../context/ChatContext';
import { useNotificaciones } from '../../../context/NotificacionesContext';
import { t } from '../../../i18n';
import { notificacionesService } from '../../../services/notificaciones';
import type { EventoNotificacionLeida, Notificacion } from '../../../types';
import { idDe } from '../../../utils/chat';
import {
  conLeidas, etiquetaNotificaciones, iconoNotificacion, mensajeErrorNotificaciones, momentoNotificacion, sinLeer,
  textoNotificacion, unirNotificaciones,
} from '../../../utils/notificaciones';
import { rutaDeNotificacion } from '../../../utils/push';
import { EVENTOS_TIEMPO_REAL } from '../../../utils/tiempoReal';
import { BotonSecundario, Estado, MARGEN } from '../../events/components/comunes';
import { abrirPreferenciasNotificacion, esVistaSinLeer } from '../navegacion';

// Centro de notificaciones (F6.11, como /notificaciones de la web F6.08): las recibidas (F6.04), 20
// por página con scroll infinito, «Todas / Sin leer», «Marcar todas como leídas» y «tirar para
// refrescar». Al tocar una se marca leída y se abre su pantalla (la misma que su push,
// `rutaDeNotificacion`). Se mantiene al día con el socket (notificacion:nueva arriba,
// notificacion:leida de otra sesión) y vuelve a pedir la primera página en cada (re)conexión.
// Ruta /notificaciones (?vista=sin-leer); se abre desde la campana de Inicio.

type EstadoLista = {
  lista: Notificacion[] | null;
  pagina: number;
  paginas: number;
  cargando: boolean;
  error: string | null;
  masCargando: boolean;
  errorMas: string | null;
};
const INICIAL: EstadoLista = { lista: null, pagina: 0, paginas: 0, cargando: true, error: null, masCargando: false, errorMas: null };

const volver = () => {
  if (router.canGoBack()) router.back();
  else router.replace('/home');
};

const FilaNotificacion = ({ notificacion: n, alAbrir }: { notificacion: Notificacion; alAbrir: (n: Notificacion) => void }) => {
  const { texto, detalle } = textoNotificacion(n);
  const nueva = sinLeer(n);
  const cuando = momentoNotificacion(n.createdAt);
  const icono = iconoNotificacion(n.type);
  return (
    <TouchableOpacity
      style={[styles.fila, nueva && styles.filaNueva]}
      onPress={() => alAbrir(n)}
      accessibilityRole="button"
      accessibilityLabel={[nueva ? t('Sin leer') : '', texto, detalle, cuando].filter(Boolean).join(', ')}
      accessibilityHint={rutaDeNotificacion(n) ? t('Abre el detalle') : undefined}
    >
      <View style={styles.figura}>
        {n.actor ? (
          <>
            <AvatarUsuario usuario={n.actor} tamano={44} />
            <View style={styles.insignia}>
              <Ionicons name={icono} size={12} color={Colors.textLight} />
            </View>
          </>
        ) : (
          <View style={styles.iconoSolo}>
            <Ionicons name={icono} size={22} color={Colors.primaryDark} />
          </View>
        )}
      </View>
      <View style={styles.textos}>
        <Text style={[styles.texto, nueva && styles.textoNuevo]}>{texto}</Text>
        {detalle ? <Text style={styles.detalle} numberOfLines={2}>{detalle}</Text> : null}
        <Text style={[styles.cuando, nueva && styles.cuandoNuevo]}>{cuando}</Text>
      </View>
      {nueva ? <View style={styles.punto} /> : null}
    </TouchableOpacity>
  );
};

const Separador = () => <View style={styles.separador} />;

const NotificationsScreen = () => {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ vista?: string | string[] }>();
  const { isLoading, isAuthenticated } = useAuth();
  const { conectado, conexiones, escuchar } = useChat();
  const { noLeidas, setNoLeidas } = useNotificaciones();
  const [soloNoLeidas, setSoloNoLeidas] = useState(() => esVistaSinLeer(params.vista));
  const [estado, setEstado] = useState<EstadoLista>(INICIAL);
  const [refrescando, setRefrescando] = useState(false);
  const [marcando, setMarcando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const peticion = useRef(0);

  // Abierta por deep link sin sesión: al login.
  useEffect(() => {
    if (!isLoading && !isAuthenticated) router.replace('/login');
  }, [isLoading, isAuthenticated]);

  // Primera página (sustituye la lista) o la siguiente (se une). Una petición nueva anula las anteriores.
  const cargar = useCallback(async (pagina: number) => {
    const n = ++peticion.current;
    setEstado((e) => (pagina === 1 ? { ...e, cargando: true, error: null } : { ...e, masCargando: true, errorMas: null }));
    try {
      const r = await notificacionesService.listar(pagina, { soloNoLeidas });
      if (n !== peticion.current) return;
      setEstado((e) => ({
        ...e,
        lista: pagina === 1 ? r.resultados : unirNotificaciones(e.lista ?? [], r.resultados),
        pagina: r.pagina || pagina,
        paginas: r.paginas,
        cargando: false,
        masCargando: false,
        error: null,
      }));
      if (Number.isInteger(r.noLeidas)) setNoLeidas(r.noLeidas);
    } catch (error) {
      if (n !== peticion.current) return;
      const mensaje = mensajeErrorNotificaciones(error, t('No se pudieron cargar las notificaciones.'));
      setEstado((e) => (pagina === 1
        ? { ...e, cargando: false, error: mensaje }
        : { ...e, masCargando: false, errorMas: mensaje }));
    }
  }, [soloNoLeidas, setNoLeidas]);

  // Al cambiar de vista no se mezclan las dos listas.
  useEffect(() => {
    setEstado(INICIAL);
  }, [soloNoLeidas]);
  // Al abrir, al cambiar de vista y en cada (re)conexión del socket.
  useEffect(() => {
    if (!isAuthenticated) return;
    cargar(1);
  }, [cargar, conexiones, isAuthenticated]);

  useEffect(() => escuchar<Notificacion>(EVENTOS_TIEMPO_REAL.notificacionNueva, (n) => {
    if (!n?._id) return;
    setEstado((e) => (e.lista ? { ...e, lista: unirNotificaciones(e.lista, [n]) } : e));
  }), [escuchar]);
  useEffect(() => escuchar<EventoNotificacionLeida>(EVENTOS_TIEMPO_REAL.notificacionLeida, (ev) => {
    setEstado((e) => ({ ...e, lista: conLeidas(e.lista, ev) }));
  }), [escuchar]);

  // Tocar una: se marca en el momento (el total, de la respuesta) y se abre su pantalla.
  const abrir = useCallback((n: Notificacion) => {
    if (sinLeer(n)) {
      setEstado((e) => ({ ...e, lista: conLeidas(e.lista, { ids: [idDe(n)] }) }));
      notificacionesService.marcarLeida(idDe(n)).then((r) => setNoLeidas(r?.noLeidas ?? 0), () => {});
    }
    const ruta = rutaDeNotificacion(n);
    if (ruta) router.push(ruta as never);
  }, [setNoLeidas]);

  const marcarTodas = useCallback(async () => {
    setMarcando(true);
    setAviso(null);
    try {
      const r = await notificacionesService.marcarTodas();
      setEstado((e) => ({ ...e, lista: conLeidas(e.lista, { ids: null, readAt: r?.readAt ?? null }) }));
      setNoLeidas(0);
    } catch (error) {
      setAviso(mensajeErrorNotificaciones(error, t('No se pudieron marcar como leídas.')));
    } finally {
      setMarcando(false);
    }
  }, [setNoLeidas]);

  const tirar = useCallback(async () => {
    setRefrescando(true);
    await cargar(1);
    setRefrescando(false);
  }, [cargar]);

  const pedirMas = useCallback((reintento: boolean) => {
    const e = estado;
    if (!e.lista || e.cargando || e.masCargando || (e.errorMas && !reintento) || e.pagina >= e.paginas) return;
    cargar(e.pagina + 1);
  }, [estado, cargar]);

  const renderItem: ListRenderItem<Notificacion> = useCallback(
    ({ item }) => <FilaNotificacion notificacion={item} alAbrir={abrir} />,
    [abrir],
  );

  const hayNoLeidas = noLeidas > 0 || Boolean(estado.lista?.some(sinLeer));

  let vacio: React.ReactElement | null = null;
  if (estado.cargando && !estado.lista) vacio = <Estado icono="notifications-outline" titulo={t('Cargando notificaciones…')} cargando />;
  else if (estado.error && !estado.lista) {
    vacio = (
      <Estado
        icono="cloud-offline-outline"
        titulo={t('No se pudieron cargar las notificaciones')}
        texto={estado.error}
        accion={{ texto: t('Reintentar'), onPress: () => cargar(1) }}
      />
    );
  } else if (estado.lista) {
    vacio = soloNoLeidas ? (
      <Estado
        icono="checkmark-done-outline"
        titulo={t('Estás al día')}
        texto={t('No tienes notificaciones sin leer.')}
        accion={{ texto: t('Ver todas'), onPress: () => setSoloNoLeidas(false) }}
      />
    ) : (
      <Estado
        icono="notifications-outline"
        titulo={t('Aún no tienes notificaciones')}
        texto={t('Aquí te avisaremos de tus estancias, de quién te sigue, de los «me gusta» y comentarios en tus publicaciones y de tus eventos.')}
      />
    );
  }

  let pie: React.ReactElement | null = null;
  if (estado.masCargando) pie = <ActivityIndicator style={styles.pie} color={Colors.primary} />;
  else if (estado.errorMas) {
    pie = (
      <View style={styles.pie}>
        <Text style={styles.error}>{estado.errorMas}</Text>
        <BotonSecundario texto={t('Reintentar')} onPress={() => pedirMas(true)} />
      </View>
    );
  } else if (estado.lista && estado.lista.length > 0 && estado.pagina >= estado.paginas) {
    pie = <Text style={[styles.pie, styles.tenue]}>{t('No hay más notificaciones.')}</Text>;
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerBoton} onPress={volver} accessibilityRole="button" accessibilityLabel={t('Volver')}>
          <Ionicons name="arrow-back" size={24} color={Colors.text} />
        </TouchableOpacity>
        <View style={styles.flex}>
          <Text style={styles.headerTitle} accessibilityRole="header">{t('Notificaciones')}</Text>
          <Text style={styles.subtitulo} accessibilityLiveRegion="polite">
            {noLeidas > 0 ? etiquetaNotificaciones(noLeidas) : t('Todo leído')}
            {!conectado && estado.lista ? ` · ${t('Conectando…')}` : ''}
          </Text>
        </View>
        <TouchableOpacity
          style={styles.headerBoton}
          onPress={abrirPreferenciasNotificacion}
          accessibilityRole="button"
          accessibilityLabel={t('Preferencias de notificación')}
          accessibilityHint={t('Elige qué avisos recibes en el móvil y por correo')}
        >
          <Ionicons name="options-outline" size={24} color={Colors.text} />
        </TouchableOpacity>
      </View>

      <View style={styles.barra}>
        <View style={styles.conmutador} accessibilityRole="tablist">
          {[{ valor: false, texto: t('Todas') }, { valor: true, texto: t('Sin leer') }].map((o) => {
            const activo = soloNoLeidas === o.valor;
            return (
              <TouchableOpacity
                key={String(o.valor)}
                style={[styles.opcion, activo && styles.opcionActiva]}
                onPress={() => setSoloNoLeidas(o.valor)}
                accessibilityRole="tab"
                accessibilityState={{ selected: activo }}
              >
                <Text style={[styles.opcionTexto, activo && styles.opcionTextoActivo]}>{o.texto}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <TouchableOpacity
          onPress={marcarTodas}
          disabled={marcando || !hayNoLeidas}
          accessibilityRole="button"
          accessibilityState={{ disabled: marcando || !hayNoLeidas, busy: marcando }}
          hitSlop={6}
        >
          <Text style={[styles.enlace, (marcando || !hayNoLeidas) && styles.enlaceInactivo]}>
            {marcando ? t('Marcando…') : t('Marcar todas como leídas')}
          </Text>
        </TouchableOpacity>
      </View>
      {aviso ? <Text style={styles.errorBarra} accessibilityRole="alert">{aviso}</Text> : null}
      {estado.error && estado.lista ? <Text style={styles.errorBarra} accessibilityRole="alert">{estado.error}</Text> : null}

      <FlatList
        data={estado.lista ?? []}
        keyExtractor={(n) => n._id}
        renderItem={renderItem}
        ListEmptyComponent={vacio ?? undefined}
        ListFooterComponent={pie ?? undefined}
        ItemSeparatorComponent={Separador}
        contentContainerStyle={[styles.contenido, { paddingBottom: insets.bottom + 16 }]}
        onEndReached={() => pedirMas(false)}
        onEndReachedThreshold={0.5}
        refreshControl={<RefreshControl refreshing={refrescando} onRefresh={tirar} colors={[Colors.primary]} tintColor={Colors.primary} />}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  flex: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 8,
    paddingTop: 8,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
  },
  headerBoton: {
    width: Medidas.botonIcono,
    height: Medidas.botonIcono,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    color: Colors.text,
    fontSize: 20,
    fontWeight: '700',
  },
  subtitulo: {
    color: Colors.textSecondary,
    fontSize: 13,
  },
  barra: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
    paddingHorizontal: MARGEN,
    paddingVertical: 10,
  },
  conmutador: {
    flexDirection: 'row',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.divider,
    overflow: 'hidden',
  },
  opcion: {
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  opcionActiva: {
    backgroundColor: Colors.primaryDark,
  },
  opcionTexto: {
    color: Colors.text,
    fontSize: 14,
    fontWeight: '600',
  },
  opcionTextoActivo: {
    color: Colors.textLight,
  },
  enlace: {
    color: Colors.primaryDark,
    fontSize: 14,
    fontWeight: '600',
  },
  enlaceInactivo: {
    color: Colors.textSecondary,
    fontWeight: '400',
  },
  errorBarra: {
    color: Colors.error,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    paddingHorizontal: MARGEN,
    paddingBottom: 6,
  },
  contenido: {
    flexGrow: 1,
  },
  fila: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingHorizontal: MARGEN,
    paddingVertical: 12,
  },
  filaNueva: {
    backgroundColor: 'rgba(139, 195, 74, 0.10)',
  },
  figura: {
    width: 44,
    height: 44,
  },
  iconoSolo: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  insignia: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primaryDark,
    borderWidth: 2,
    borderColor: Colors.background,
  },
  textos: {
    flex: 1,
    gap: 3,
  },
  texto: {
    color: Colors.text,
    fontSize: 15,
    lineHeight: 21,
  },
  textoNuevo: {
    fontWeight: '600',
  },
  detalle: {
    color: Colors.textSecondary,
    fontSize: 14,
    lineHeight: 19,
  },
  cuando: {
    color: Colors.textSecondary,
    fontSize: 12,
  },
  cuandoNuevo: {
    color: Colors.primaryDark,
    fontWeight: '700',
  },
  punto: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginTop: 6,
    backgroundColor: Colors.primaryDark,
  },
  separador: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: Colors.divider,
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
  error: {
    color: Colors.error,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
});

export default NotificationsScreen;
