import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  type ListRenderItem,
  Modal,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  PixelRatio,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AvatarUsuario from '../../../components/AvatarUsuario';
import AvisoVerificacion from '../../../components/AvisoVerificacion';
import { MenuModeracion } from '../../../components/moderacion/Moderacion';
import CalendarioDisponibilidad from '../../../components/CalendarioDisponibilidad';
import MapaZona from '../../../components/mapa/MapaZona';
import SolicitudEstancia from '../../../components/SolicitudEstancia';
import { BarrasSubpuntuaciones, Estrellas, MediaValoracion, TarjetaValoracion } from '../../../components/Valoraciones';
import Colors from '../../../constants/Colors';
import { Medidas } from '../../../constants/Medidas';
import { useAuth } from '../../../context/AuthContext';
import { alojamientosService } from '../../../services/alojamientos';
import { eventosService } from '../../../services/eventos';
import { mensajeDeError } from '../../../services/errores';
import { referenciasService } from '../../../services/referencias';
import type { DetalleAlojamiento, Evento, ReferenciaConAutor } from '../../../types';
import {
  avisoSolicitudEnviada,
  esAlojamientoNoDisponible,
  type FechasEstancia,
  fotosDe,
  normasDelAnuncio,
  rangoCalendario,
  resumenFechas,
  SIN_FECHAS,
  TEXTO_NORMA,
  textoAlojamientoNoDisponible,
  textoFechasOfrecidas,
  textoNoches,
  textoTituloNoDisponible,
  validarFechas,
} from '../../../utils/alojamiento';
import { hoyLocal, TEXTO_SERVICIO } from '../../../utils/busqueda';
import { fechasEstanciaEvento, idEvento, lugarEvento, motivoSinVincular, textoFechasEvento } from '../../../utils/eventos';
import { miniatura } from '../../../utils/galeria';
import { textoBloqueado } from '../../../utils/moderacion';
import { posicion } from '../../../utils/mapa';
import { estadoVerificacion, nombreCompleto, nombreIdioma } from '../../../utils/perfil';
import { idDeRuta, lugarDe, textoHuespedes, textoReferencias, textoTipoAlojamiento } from '../../../utils/perfilPublico';
import {
  conRespuesta, formatoMedia, type MediasAlojamiento, mediasAlojamiento, puedeResponder, resumenPerfil, textoEstrellas,
  textoNumValoraciones,
} from '../../../utils/valoraciones';
import { rutaEvento } from '../../events/navegacion';
import { abrirConversacion } from '../../messages/navegacion';
import { abrirMisEstancias } from '../../stays/navegacion';
import { t } from '../../../i18n';

// Detalle de un alojamiento (F2.10), con la misma información que la web (Alojamiento.jsx tras
// F2.06 y F2.08): fotos (carrusel y visor), tipo, capacidad, descripción, servicios, normas y
// estancias, calendario de disponibilidad, zona aproximada en el mapa y anfitrión (abre su
// perfil, F1.17).
//
// Ruta: /alojamiento/[id] (app/alojamiento/[id].tsx); deep link doctorlodgment://alojamiento/<id>.
// Desde cualquier listado: abrirAlojamiento() de src/modules/search/navegacion.ts. Si la API
// responde 404 (no existe o su anfitrión está fuera del ámbito demo) o 400: «no disponible».

// Solicitar la estancia (F3.08): las fechas se eligen en el calendario de «Disponibilidad» (criterios
// de F2.08) o en el del formulario (components/SolicitudEstancia.tsx: huéspedes, motivo y mensaje);
// los dos comparten las fechas. Tras enviarla, «Mis estancias» (F3.09, modules/stays/navegacion.ts).
// Con la cuenta sin verificar o el anuncio inactivo, el botón sale desactivado con la explicación.
// «Escribir» abre la conversación con el anfitrión (chat, F6.09).
//
// Con ?evento=<id> (F4.10, desde «Alojamientos cerca» del detalle de un evento, como la web F4.07):
// se carga el evento y, si se puede vincular (publicado y presencial o híbrido), la llegada y la
// salida salen rellenas con sus fechas (solo si no había otras) y la solicitud se envía con
// `event`. Se puede quitar el evento (y volver a ponerlo) antes de enviarla.
const SOLICITAR_DISPONIBLE = true;

const PROPORCION_FOTO = 0.66;
const ALTO_MAPA = 220;
const MARGEN = 16;

type Carga =
  | { estado: 'cargando' }
  | { estado: 'listo'; datos: DetalleAlojamiento }
  | { estado: 'no_disponible' }
  | { estado: 'error'; mensaje: string };

type CargaEvento =
  | { estado: 'cargando' }
  | { estado: 'listo'; evento: Evento }
  | { estado: 'error' };

type Calendario =
  | { estado: 'cargando' }
  | { estado: 'listo'; noDisponibles: Set<string> }
  | { estado: 'error'; mensaje: string };

const volverDesde = (eventoId: string) => {
  // Abierta por deep link no hay pantalla anterior: al evento del que venía o a Buscar.
  if (router.canGoBack()) router.back();
  else if (eventoId) router.replace(rutaEvento(eventoId));
  else router.replace('/search');
};

const Cabecera = ({ titulo, eventoId = '', acciones }: { titulo: string; eventoId?: string; acciones?: React.ReactNode }) => (
  <View style={styles.header}>
    <TouchableOpacity style={styles.headerBoton} onPress={() => volverDesde(eventoId)} accessibilityRole="button" accessibilityLabel={t('Volver')}>
      <Ionicons name="arrow-back" size={24} color={Colors.text} />
    </TouchableOpacity>
    <Text style={styles.headerTitle} numberOfLines={1}>{titulo}</Text>
    <View style={styles.headerHueco}>{acciones}</View>
  </View>
);

const Seccion = ({ titulo, children }: { titulo: string; children: React.ReactNode }) => (
  <View style={styles.seccion}>
    <Text style={styles.seccionTitulo} accessibilityRole="header">{titulo}</Text>
    {children}
  </View>
);

const Dato = ({ icono, texto }: { icono: keyof typeof Ionicons.glyphMap; texto: string }) => (
  <View style={styles.dato}>
    <Ionicons name={icono} size={18} color={Colors.primaryDark} style={styles.datoIcono} />
    <Text style={styles.datoTexto}>{texto}</Text>
  </View>
);

// Valoraciones del alojamiento (F3.10, como la web F3.07): medias (Listing.rating) y las que
// dejaron los huéspedes, ya publicadas (doble ciego). El anfitrión puede responder una vez a cada una.
const Valoraciones = ({ listingId, medias, propio, nombreAnfitrion, intento }: {
  listingId: string;
  medias: MediasAlojamiento | null;
  propio: boolean;
  nombreAnfitrion: string;
  intento: number;
}) => {
  const [lista, setLista] = useState<ReferenciaConAutor[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const control = new AbortController();
    let vivo = true;
    referenciasService
      .deAlojamiento(listingId, control.signal)
      .then((d) => {
        if (!vivo) return;
        setLista(d.referencias);
        setError(null);
      })
      .catch((e) => vivo && setError(mensajeDeError(e, t('No se pudieron cargar las valoraciones.'))));
    return () => {
      vivo = false;
      control.abort();
    };
  }, [listingId, intento]);
  const alResponder = (nueva: ReferenciaConAutor | null) => setLista((l) => (l ? conRespuesta(l, nueva) : l));
  return (
    <Seccion titulo={t('Valoraciones')}>
      {medias ? (
        <View style={styles.bloque}>
          <MediaValoracion media={medias.media} texto={textoNumValoraciones(medias.total)} />
          <BarrasSubpuntuaciones subpuntuaciones={medias.subpuntuaciones} />
        </View>
      ) : (
        <Text style={styles.textoTenue}>{t('Todavía no tiene valoraciones con puntuación.')}</Text>
      )}
      {lista === null && !error ? <ActivityIndicator color={Colors.primary} /> : null}
      {error && lista === null ? <Text style={styles.textoTenue}>{error}</Text> : null}
      {propio && lista && lista.length > 0 ? (
        <Text style={styles.textoTenue}>{t('Puedes responder una vez a cada valoración. Tu respuesta es pública.')}</Text>
      ) : null}
      {(lista ?? []).map((r) => (
        <TarjetaValoracion
          key={r._id}
          referencia={r}
          nombreValorado={nombreAnfitrion}
          puedeResponder={puedeResponder(r, propio)}
          alResponder={alResponder}
        />
      ))}
    </Seccion>
  );
};

const Estado = ({ icono, titulo, texto, reintentar }: {
  icono: keyof typeof Ionicons.glyphMap;
  titulo: string;
  texto: string;
  reintentar?: () => void;
}) => (
  <View style={styles.estado}>
    <Ionicons name={icono} size={48} color={Colors.accent} />
    <Text style={styles.estadoTitulo}>{titulo}</Text>
    <Text style={styles.estadoTexto}>{texto}</Text>
    {reintentar ? (
      <TouchableOpacity style={styles.botonSecundario} onPress={reintentar} accessibilityRole="button">
        <Text style={styles.botonSecundarioTexto}>{t('Reintentar')}</Text>
      </TouchableOpacity>
    ) : null}
  </View>
);

const indiceDe = (e: NativeSyntheticEvent<NativeScrollEvent>, ancho: number) =>
  ancho > 0 ? Math.round(e.nativeEvent.contentOffset.x / ancho) : 0;

// Carrusel de fotos (miniaturas de Cloudinary al ancho de la pantalla); al tocar, el visor.
const Carrusel = ({ fotos, titulo, ancho, alAbrir }: { fotos: string[]; titulo: string; ancho: number; alAbrir: (i: number) => void }) => {
  const [actual, setActual] = useState(0);
  const alto = Math.round(ancho * PROPORCION_FOTO);
  const anchoPx = PixelRatio.getPixelSizeForLayoutSize(ancho);
  const altoPx = PixelRatio.getPixelSizeForLayoutSize(alto);

  if (fotos.length === 0) {
    return (
      <View style={[styles.sinFoto, { height: alto }]} accessibilityLabel={t('Alojamiento sin fotos')}>
        <Ionicons name="home-outline" size={56} color={Colors.accent} />
      </View>
    );
  }

  const render: ListRenderItem<string> = ({ item, index }) => (
    <TouchableOpacity
      activeOpacity={0.9}
      onPress={() => alAbrir(index)}
      accessibilityRole="imagebutton"
      accessibilityLabel={t('Ver en grande la foto {n} de {total} de {titulo}', { n: index + 1, total: fotos.length, titulo })}
    >
      <Image
        source={{ uri: miniatura(item, anchoPx, altoPx) }}
        style={{ width: ancho, height: alto }}
        contentFit="cover"
        transition={150}
        cachePolicy="memory-disk"
      />
    </TouchableOpacity>
  );

  return (
    <View>
      <FlatList
        data={fotos}
        keyExtractor={(u) => u}
        renderItem={render}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => setActual(indiceDe(e, ancho))}
        getItemLayout={(_, i) => ({ length: ancho, offset: ancho * i, index: i })}
        style={{ height: alto }}
      />
      {fotos.length > 1 ? (
        <View style={styles.contador} pointerEvents="none">
          <Text style={styles.contadorTexto}>{`${actual + 1} / ${fotos.length}`}</Text>
        </View>
      ) : null}
    </View>
  );
};

// Fotos en grande (URL original), deslizando entre ellas.
const Visor = ({ fotos, inicio, titulo, cerrar }: { fotos: string[]; inicio: number | null; titulo: string; cerrar: () => void }) => {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [actual, setActual] = useState(0);
  useEffect(() => {
    if (inicio !== null) setActual(inicio);
  }, [inicio]);

  return (
    <Modal visible={inicio !== null} transparent animationType="fade" onRequestClose={cerrar} statusBarTranslucent>
      <View style={[styles.visor, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 16 }]}>
        <View style={styles.visorBarra}>
          <TouchableOpacity style={styles.visorBoton} onPress={cerrar} accessibilityRole="button" accessibilityLabel={t('Cerrar')}>
            <Ionicons name="close" size={26} color={Colors.textLight} />
          </TouchableOpacity>
          <Text style={styles.visorTitulo}>{t('Foto {n} de {total}', { n: actual + 1, total: fotos.length })}</Text>
          <View style={styles.visorBoton} />
        </View>
        {inicio !== null ? (
          <FlatList
            data={fotos}
            style={styles.visorLista}
            keyExtractor={(u) => u}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            initialScrollIndex={inicio}
            getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
            onMomentumScrollEnd={(e) => setActual(indiceDe(e, width))}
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

// Evento al que se vincula la solicitud (F4.10, como EventoVinculado de la web), con la opción de
// quitarlo o volver a ponerlo.
const EventoVinculado = ({ carga, quitado, alQuitar, alVolverAPoner }: {
  carga: CargaEvento;
  quitado: boolean;
  alQuitar: () => void;
  alVolverAPoner: () => void;
}) => {
  if (carga.estado === 'cargando') return <ActivityIndicator color={Colors.primary} />;
  const motivo = carga.estado === 'error' ? t('El evento ya no está disponible.') : motivoSinVincular(carga.evento);
  if (motivo || carga.estado !== 'listo') {
    return <Text style={styles.avisoInactivo}>{`${motivo ?? ''} ${t('La solicitud se enviará sin vincularla a ningún evento.')}`.trim()}</Text>;
  }
  const e = carga.evento;
  if (quitado) {
    return (
      <View style={styles.bloque}>
        <Text style={styles.textoTenue}>{t('La solicitud no irá vinculada a «{titulo}».', { titulo: e.title })}</Text>
        <TouchableOpacity onPress={alVolverAPoner} accessibilityRole="button" hitSlop={8}>
          <Text style={styles.enlace}>{t('Vincularla otra vez')}</Text>
        </TouchableOpacity>
      </View>
    );
  }
  return (
    <View style={[styles.bloque, styles.eventoVinculado]} accessibilityLabel={t('Evento al que vas')}>
      <View style={styles.fila}>
        <Ionicons name="calendar" size={16} color={Colors.primaryDark} />
        <Text style={styles.eventoVinculadoTitulo}>{t('Vas al evento')}</Text>
      </View>
      <TouchableOpacity onPress={() => router.push(rutaEvento(e._id))} accessibilityRole="link" accessibilityHint={t('Abre el evento')}>
        <Text style={styles.eventoVinculadoNombre}>{e.title}</Text>
      </TouchableOpacity>
      <Text style={styles.textoPequeno}>{[textoFechasEvento(e), lugarEvento(e)].filter(Boolean).join(' · ')}</Text>
      <Text style={styles.textoPequeno}>{t('La solicitud quedará vinculada al evento y el anfitrión verá a qué vienes.')}</Text>
      <TouchableOpacity style={styles.botonSecundario} onPress={alQuitar} accessibilityRole="button">
        <Ionicons name="close" size={18} color={Colors.primaryDark} />
        <Text style={styles.botonSecundarioTexto}>{t('No vincular al evento')}</Text>
      </TouchableOpacity>
    </View>
  );
};

const ListingDetailScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const params = useLocalSearchParams<{ id?: string | string[]; evento?: string | string[] }>();
  const id = idDeRuta(params.id);
  const eventoId = idEvento(params.evento);
  const { user, isLoading, isAuthenticated } = useAuth();
  const [carga, setCarga] = useState<Carga>({ estado: 'cargando' });
  const [calendario, setCalendario] = useState<Calendario>({ estado: 'cargando' });
  const [intento, setIntento] = useState(0);
  const [intentoCal, setIntentoCal] = useState(0);
  const [recargando, setRecargando] = useState(false);
  const [visor, setVisor] = useState<number | null>(null);
  const [fechas, setFechas] = useState<FechasEstancia>(SIN_FECHAS);
  const [solicitando, setSolicitando] = useState(false);
  const hoy = useMemo(() => hoyLocal(), []);
  const [cargaEvento, setCargaEvento] = useState<CargaEvento>({ estado: 'cargando' });
  const [sinEvento, setSinEvento] = useState(false);

  // Abierta por deep link sin sesión: al login.
  useEffect(() => {
    if (!isLoading && !isAuthenticated) router.replace('/login');
  }, [isLoading, isAuthenticated]);

  // Detalle; si cambia el id o se sale de la pantalla, se cancela.
  useEffect(() => {
    if (isLoading || !isAuthenticated) return;
    if (!id) {
      setCarga({ estado: 'no_disponible' });
      return;
    }
    const control = new AbortController();
    let vivo = true;
    alojamientosService
      .detalle(id, control.signal)
      .then((datos) => vivo && setCarga({ estado: 'listo', datos }))
      .catch((e) => {
        if (!vivo) return;
        if (esAlojamientoNoDisponible(e)) setCarga({ estado: 'no_disponible' });
        else setCarga((c) => (c.estado === 'listo' ? c : { estado: 'error', mensaje: mensajeDeError(e, t('No se pudo cargar el alojamiento.')) }));
      })
      .finally(() => vivo && setRecargando(false));
    return () => {
      vivo = false;
      control.abort();
    };
  }, [id, intento, isLoading, isAuthenticated]);

  // Calendario (F2.04): 366 días desde hoy, a la vez que el detalle y al recargar.
  useEffect(() => {
    if (isLoading || !isAuthenticated || !id) return;
    const control = new AbortController();
    let vivo = true;
    const { from, to } = rangoCalendario(hoy);
    alojamientosService
      .calendario(id, from, to, control.signal)
      .then((c) => vivo && setCalendario({ estado: 'listo', noDisponibles: new Set(c.unavailableDays ?? []) }))
      .catch((e) => vivo && setCalendario((c) => (c.estado === 'listo' ? c : { estado: 'error', mensaje: mensajeDeError(e, t('Inténtalo de nuevo.')) })));
    return () => {
      vivo = false;
      control.abort();
    };
  }, [id, hoy, intento, intentoCal, isLoading, isAuthenticated]);

  // Evento al que va (F4.10), si se llega desde él.
  useEffect(() => {
    if (isLoading || !isAuthenticated || !eventoId) return;
    const control = new AbortController();
    let vivo = true;
    setCargaEvento({ estado: 'cargando' });
    eventosService
      .detalle(eventoId, control.signal)
      .then((evento) => vivo && setCargaEvento({ estado: 'listo', evento }))
      .catch(() => vivo && setCargaEvento({ estado: 'error' }));
    return () => {
      vivo = false;
      control.abort();
    };
  }, [eventoId, isLoading, isAuthenticated]);

  const reintentar = useCallback(() => {
    setCarga({ estado: 'cargando' });
    setCalendario({ estado: 'cargando' });
    setIntento((n) => n + 1);
  }, []);

  // Al volver de editarlo (F2.11), se recarga sin quitar lo que se ve.
  const editando = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (!editando.current) return;
      editando.current = false;
      setIntento((n) => n + 1);
    }, []),
  );
  const editar = useCallback((listingId: string) => {
    editando.current = true;
    router.push(`/mis-alojamientos/${listingId}` as never);
  }, []);

  const reintentarCalendario = useCallback(() => {
    setCalendario({ estado: 'cargando' });
    setIntentoCal((n) => n + 1);
  }, []);

  // Deslizar hacia abajo: se recarga sin quitar lo que se ve.
  const recargar = useCallback(() => {
    setRecargando(true);
    setIntento((n) => n + 1);
  }, []);

  // F7.09: «Bloquear también» al denunciar el alojamiento. El anfitrión deja de verse (al recargar, 404):
  // se avisa aquí y ya no se ofrece solicitar ni escribir.
  const [anfitrionBloqueado, setAnfitrionBloqueado] = useState(false);

  // Solicitud enviada (F3.08): se cierra el formulario y se va a «Mis estancias» (F3.09).
  const alEnviada = useCallback(() => {
    setSolicitando(false);
    setFechas(SIN_FECHAS);
    abrirMisEstancias({ rol: 'guest', aviso: avisoSolicitudEnviada() });
  }, []);
  // El anfitrión ha cambiado las noches o lo ha desactivado: se recarga sin quitar lo que se ve.
  const alAnuncioCambiado = useCallback(() => setIntento((n) => n + 1), []);

  // Evento vinculable (publicado y no solo online) y si se pueden elegir fechas aquí.
  const eventoVinculable = eventoId && cargaEvento.estado === 'listo' && !motivoSinVincular(cargaEvento.evento) ? cargaEvento.evento : null;
  const anuncio = carga.estado === 'listo' ? carga.datos.listing : null;
  const anfitrionId = anuncio && typeof anuncio.host === 'object' && anuncio.host ? anuncio.host._id : null;
  const puedeElegir = Boolean(
    anuncio && SOLICITAR_DISPONIBLE && estadoVerificacion(user) === 'verificado' && anuncio.isActive && anfitrionId !== user?._id,
  );
  // Con el evento cargado se prellenan sus fechas, solo si no había otras elegidas; el calendario
  // las valida con validarFechas como cualquier otra elección.
  const idVinculable = eventoVinculable?._id;
  useEffect(() => {
    if (!eventoVinculable || !puedeElegir) return;
    const sugeridas = fechasEstanciaEvento(eventoVinculable, hoy);
    if (sugeridas) setFechas((f) => (f.checkIn || f.checkOut ? f : sugeridas));
  }, [idVinculable, puedeElegir]); // eslint-disable-line react-hooks/exhaustive-deps

  if (carga.estado !== 'listo') {
    return (
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <StatusBar style="dark" />
        <Cabecera titulo={carga.estado === 'no_disponible' ? textoTituloNoDisponible() : t('Alojamiento')} eventoId={eventoId} />
        {carga.estado === 'cargando' ? (
          <View style={styles.estado}>
            <ActivityIndicator size="large" color={Colors.primary} />
          </View>
        ) : carga.estado === 'no_disponible' ? (
          <Estado icono="home-outline" titulo={textoTituloNoDisponible()} texto={textoAlojamientoNoDisponible()} />
        ) : (
          <Estado icono="cloud-offline-outline" titulo={t('No se pudo cargar el alojamiento')} texto={carga.mensaje} reintentar={reintentar} />
        )}
      </View>
    );
  }

  const { listing: a, referenciasAnfitrion } = carga.datos;
  const titulo = a.title || t('Alojamiento');
  const host = typeof a.host === 'object' && a.host ? a.host : null;
  const propio = Boolean(host && user?._id === host._id);
  const nombreAnfitrion = host ? nombreCompleto(host) || t('Médico sin nombre') : '';
  const fotos = fotosDe(a);
  const lugar = lugarDe(a);
  const normas = normasDelAnuncio(a);
  const fechasOfrecidas = textoFechasOfrecidas(a);
  const punto = posicion(a);
  const medias = mediasAlojamiento(a.rating);
  const comoAnfitrion = resumenPerfil(referenciasAnfitrion).papeles.find((p) => p.papel === t('Como anfitrión'));
  const textoAnfitrion = [comoAnfitrion && t('{valoracion} como anfitrión', { valoracion: comoAnfitrion.texto }), textoReferencias(referenciasAnfitrion)].filter(Boolean).join(' · ');
  const descripcion = (a.description ?? '').trim();
  const cerca = (a.nearby ?? '').trim();
  const verificado = estadoVerificacion(user) === 'verificado';
  const puedeSolicitar = SOLICITAR_DISPONIBLE && verificado && a.isActive;
  const explicacion = !a.isActive
    ? t('Este alojamiento no acepta solicitudes ahora mismo.')
    : !verificado
      ? t('Necesitas tu colegiación verificada para solicitar estancias.')
      : t('Muy pronto podrás solicitar la estancia desde la app.');
  // Fechas elegidas (F3.08), con los criterios de la web: noches del anuncio, fechas ofrecidas y
  // noches ocupadas del calendario.
  const noDisponibles = calendario.estado === 'listo' ? calendario.noDisponibles : null;
  const contextoFechas = {
    hoy, availableFrom: a.availableFrom, availableTo: a.availableTo, minNights: normas.minNights, maxNights: normas.maxNights,
  };
  const elegir = puedeSolicitar && !propio;
  const avisoFechas = elegir && fechas.checkIn && fechas.checkOut ? validarFechas(fechas, { ...contextoFechas, noDisponibles }) : null;
  const resumen = elegir ? resumenFechas(fechas) : '';

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />
      <Cabecera
        titulo={titulo}
        eventoId={eventoId}
        acciones={!propio ? (
          <MenuModeracion
            tipo="listing"
            id={a._id}
            responsable={host ?? a.host}
            nombreResponsable={nombreAnfitrion || undefined}
            bloqueado={anfitrionBloqueado}
            alBloquear={() => setAnfitrionBloqueado(true)}
            estilo={styles.headerBoton}
            tamano={24}
            color={Colors.text}
            etiqueta={t('Más opciones de este alojamiento')}
          />
        ) : null}
      />

      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 120 }}
        refreshControl={<RefreshControl refreshing={recargando} onRefresh={recargar} tintColor={Colors.primary} colors={[Colors.primary]} />}
      >
        <Carrusel fotos={fotos} titulo={titulo} ancho={width} alAbrir={setVisor} />

        <View style={styles.content}>
          <View style={styles.cabeceraAnuncio}>
            <Text style={styles.titulo}>{titulo}</Text>
            {lugar ? <Text style={styles.textoTenue}>{lugar}</Text> : null}
            <View style={styles.chips}>
              {textoTipoAlojamiento(a.type) ? <Text style={[styles.chip, styles.chipLima]}>{textoTipoAlojamiento(a.type)}</Text> : null}
              {medias ? (
                <View style={[styles.chip, styles.chipValoracion]} accessible accessibilityLabel={t('Valoración: {estrellas}, {valoraciones}', { estrellas: textoEstrellas(medias.media), valoraciones: textoNumValoraciones(medias.total) })}>
                  <Estrellas valor={medias.media} tamano={12} />
                  <Text style={styles.chipTexto}>{`${formatoMedia(medias.media)} · ${textoNumValoraciones(medias.total)}`}</Text>
                </View>
              ) : null}
              {textoHuespedes(a.maxGuests) ? <Text style={styles.chip}>{t('Hasta {huespedes}', { huespedes: textoHuespedes(a.maxGuests) })}</Text> : null}
              {fechasOfrecidas ? <Text style={styles.chip}>{fechasOfrecidas}</Text> : null}
            </View>
            {!a.isActive ? (
              <Text style={styles.avisoInactivo}>
                {propio ? t('Tu alojamiento está desactivado: no sale en la búsqueda.') : t('Este alojamiento no está disponible ahora mismo.')}
              </Text>
            ) : null}
            {anfitrionBloqueado ? (
              <Text style={styles.avisoInactivo} accessibilityRole="alert">
                {`${textoBloqueado(nombreAnfitrion)} ${t('Sus alojamientos dejarán de salirte.')}`}
              </Text>
            ) : null}
          </View>

          {descripcion || cerca ? (
            <View style={styles.bloque}>
              {descripcion ? <Text style={styles.parrafo}>{descripcion}</Text> : null}
              {cerca ? <Dato icono="location-outline" texto={t('Cerca de: {lugar}', { lugar: cerca })} /> : null}
            </View>
          ) : null}

          {a.amenities?.length ? (
            <Seccion titulo={t('Servicios')}>
              <View style={styles.servicios}>
                {a.amenities.map((s) => (
                  <View key={s} style={styles.servicio}>
                    <Ionicons name="checkmark-circle-outline" size={18} color={Colors.primaryDark} />
                    <Text style={styles.servicioTexto}>{TEXTO_SERVICIO[s] ?? s}</Text>
                  </View>
                ))}
              </View>
            </Seccion>
          ) : null}

          <Seccion titulo={t('Normas y estancias')}>
            <View style={styles.bloque}>
              <Dato icono="calendar-outline" texto={textoNoches(normas)} />
              {normas.llegada ? <Dato icono="log-in-outline" texto={t('Llegada a partir de las {hora}', { hora: normas.llegada })} /> : null}
              {normas.salida ? <Dato icono="log-out-outline" texto={t('Salida antes de las {hora}', { hora: normas.salida })} /> : null}
              {normas.idiomas.length > 0 ? (
                <Dato
                  icono="chatbubbles-outline"
                  texto={`${normas.idiomas.length === 1 ? t('Idioma') : t('Idiomas')}: ${normas.idiomas.map(nombreIdioma).join(', ')}`}
                />
              ) : null}
              {normas.normas.length > 0 ? (
                <View style={styles.chips} accessibilityLabel={t('Normas rápidas')}>
                  {normas.normas.map((n) => <Text key={n} style={styles.chip}>{TEXTO_NORMA[n]}</Text>)}
                </View>
              ) : null}
              {normas.reglas ? (
                <>
                  <Text style={styles.subtitulo}>{t('Normas de la casa')}</Text>
                  <Text style={styles.parrafo}>{normas.reglas}</Text>
                </>
              ) : null}
            </View>
          </Seccion>

          {eventoId && elegir ? (
            <EventoVinculado
              carga={cargaEvento}
              quitado={sinEvento}
              alQuitar={() => setSinEvento(true)}
              alVolverAPoner={() => setSinEvento(false)}
            />
          ) : null}

          <Seccion titulo={t('Disponibilidad')}>
            <CalendarioDisponibilidad
              hoy={hoy}
              noDisponibles={noDisponibles}
              error={calendario.estado === 'error' ? calendario.mensaje : null}
              reintentar={reintentarCalendario}
              fechas={elegir ? fechas : SIN_FECHAS}
              alElegir={elegir ? setFechas : null}
              aviso={avisoFechas}
            />
          </Seccion>

          {punto ? (
            <Seccion titulo={t('Dónde está')}>
              {lugar ? <Dato icono="location-outline" texto={lugar} /> : null}
              <View style={styles.mapa}>
                <MapaZona id={a._id} punto={punto} titulo={titulo} />
              </View>
              <Text style={styles.textoPequeno}>
                {propio
                  ? t('Los demás ven solo esta zona aproximada. La dirección exacta se comparte con el huésped cuando se confirma la estancia.')
                  : t('Zona aproximada: el alojamiento está dentro del círculo. La dirección exacta se comparte cuando se confirma la estancia.')}
              </Text>
            </Seccion>
          ) : null}

          <Valoraciones listingId={a._id} medias={medias} propio={propio} nombreAnfitrion={nombreAnfitrion} intento={intento} />

          {host ? (
            <Seccion titulo={t('Anfitrión')}>
              <TouchableOpacity
                style={styles.anfitrion}
                onPress={() => router.push(`/medico/${host._id}`)}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel={t('Anfitrión: {nombre}. {resumen}', { nombre: nombreAnfitrion, resumen: textoAnfitrion })}
                accessibilityHint={t('Abre su perfil')}
              >
                <AvatarUsuario usuario={host} tamano={52} />
                <View style={styles.anfitrionCuerpo}>
                  <Text style={styles.anfitrionNombre} numberOfLines={1}>{nombreAnfitrion}</Text>
                  <View style={styles.fila}>
                    <Ionicons
                      name={host.isActive ? 'shield-checkmark' : 'shield-outline'}
                      size={14}
                      color={host.isActive ? Colors.primaryDark : Colors.textSecondary}
                    />
                    <Text style={styles.textoPequeno}>{host.isActive ? t('Título verificado') : t('Título sin verificar')}</Text>
                  </View>
                  <Text style={styles.textoTenue}>{textoAnfitrion}</Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color={Colors.accent} />
              </TouchableOpacity>
              {propio ? <Text style={styles.textoTenue}>{t('Es tu alojamiento: así lo ven los demás médicos.')}</Text> : null}
            </Seccion>
          ) : null}

          {!propio && a.isActive ? <AvisoVerificacion accion={t('solicitar una estancia')} /> : null}
        </View>
      </ScrollView>

      {!propio && !anfitrionBloqueado ? (
        <View style={[styles.pie, { paddingBottom: insets.bottom + 12 }]}>
          {!puedeSolicitar ? <Text style={styles.pieTexto}>{explicacion}</Text> : null}
          {resumen ? <Text style={[styles.pieTexto, styles.pieFechas]}>{resumen}</Text> : null}
          <View style={styles.pieBotones}>
            {host ? (
              <TouchableOpacity
                style={styles.botonSecundario}
                onPress={() => abrirConversacion(host._id, host)}
                accessibilityRole="button"
                accessibilityLabel={t('Escribir a {nombre}', { nombre: nombreAnfitrion })}
              >
                <Ionicons name="chatbubble-outline" size={18} color={Colors.primaryDark} />
                <Text style={styles.botonSecundarioTexto}>{t('Escribir')}</Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity
              style={[styles.botonPrincipal, !puedeSolicitar && styles.inactivo]}
              disabled={!puedeSolicitar}
              onPress={() => setSolicitando(true)}
              accessibilityRole="button"
              accessibilityState={{ disabled: !puedeSolicitar }}
              accessibilityHint={puedeSolicitar ? undefined : explicacion}
            >
              <Text style={styles.botonPrincipalTexto}>{t('Solicitar estancia')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        // Propio (F2.11): editarlo desde aquí.
        <View style={[styles.pie, { paddingBottom: insets.bottom + 12 }]}>
          <TouchableOpacity
            style={styles.botonPrincipal}
            onPress={() => editar(a._id)}
            accessibilityRole="button"
          >
            <Text style={styles.botonPrincipalTexto}>{t('Editar alojamiento')}</Text>
          </TouchableOpacity>
        </View>
      )}

      <Visor fotos={fotos} inicio={visor} titulo={titulo} cerrar={() => setVisor(null)} />
      {elegir ? (
        <SolicitudEstancia
          visible={solicitando}
          alCerrar={() => setSolicitando(false)}
          alojamiento={a}
          hoy={hoy}
          contexto={contextoFechas}
          noDisponibles={noDisponibles}
          errorCalendario={calendario.estado === 'error' ? calendario.mensaje : null}
          reintentarCalendario={reintentarCalendario}
          fechas={fechas}
          setFechas={setFechas}
          alFechasOcupadas={reintentarCalendario}
          alAnuncioCambiado={alAnuncioCambiado}
          alEnviada={alEnviada}
          evento={sinEvento ? null : eventoVinculable}
        />
      ) : null}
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
  content: {
    padding: MARGEN,
    gap: 20,
  },
  estado: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    gap: 12,
  },
  estadoTitulo: {
    color: Colors.text,
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
  estadoTexto: {
    color: Colors.textSecondary,
    fontSize: 15,
    lineHeight: 21,
    textAlign: 'center',
  },
  sinFoto: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surfaceGray,
  },
  contador: {
    position: 'absolute',
    right: 12,
    bottom: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
  },
  contadorTexto: {
    color: Colors.textLight,
    fontSize: 13,
    fontWeight: '600',
  },
  cabeceraAnuncio: {
    gap: 8,
  },
  titulo: {
    color: Colors.text,
    fontSize: 22,
    fontWeight: '700',
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    color: Colors.text,
    fontSize: 13,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: Colors.surfaceGray,
  },
  chipLima: {
    backgroundColor: 'rgba(139, 195, 74, 0.25)',
  },
  chipValoracion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  chipTexto: {
    color: Colors.text,
    fontSize: 13,
  },
  eventoVinculado: {
    borderWidth: 1,
    borderColor: Colors.primary,
    gap: 6,
  },
  eventoVinculadoTitulo: {
    color: Colors.primaryDark,
    fontSize: 13,
    fontWeight: '700',
  },
  eventoVinculadoNombre: {
    color: Colors.text,
    fontSize: 16,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  enlace: {
    color: Colors.primaryDark,
    fontSize: 15,
    fontWeight: '600',
  },
  avisoInactivo: {
    color: Colors.text,
    fontSize: 14,
    lineHeight: 20,
    padding: 10,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: 'rgba(255, 193, 7, 0.18)',
  },
  bloque: {
    padding: 14,
    borderRadius: 12,
    backgroundColor: Colors.surface,
    gap: 10,
  },
  parrafo: {
    color: Colors.text,
    fontSize: 15,
    lineHeight: 22,
  },
  subtitulo: {
    color: Colors.text,
    fontSize: 15,
    fontWeight: '700',
    marginTop: 4,
  },
  seccion: {
    gap: 10,
  },
  seccionTitulo: {
    color: Colors.text,
    fontSize: 17,
    fontWeight: '700',
  },
  dato: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  datoIcono: {
    marginRight: 8,
    marginTop: 1,
  },
  datoTexto: {
    flex: 1,
    color: Colors.text,
    fontSize: 14,
    lineHeight: 20,
  },
  servicios: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 10,
  },
  servicio: {
    width: '50%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingRight: 8,
  },
  servicioTexto: {
    flex: 1,
    color: Colors.text,
    fontSize: 14,
  },
  mapa: {
    height: ALTO_MAPA,
    borderRadius: 12,
    overflow: 'hidden',
  },
  anfitrion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: Colors.surface,
  },
  anfitrionCuerpo: {
    flex: 1,
    gap: 2,
  },
  anfitrionNombre: {
    color: Colors.text,
    fontSize: 16,
    fontWeight: '700',
  },
  fila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  textoTenue: {
    color: Colors.textSecondary,
    fontSize: 14,
    lineHeight: 20,
  },
  textoPequeno: {
    color: Colors.textSecondary,
    fontSize: 12,
    lineHeight: 17,
  },
  pie: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: MARGEN,
    paddingTop: 10,
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: Colors.divider,
    backgroundColor: Colors.background,
  },
  pieTexto: {
    color: Colors.textSecondary,
    fontSize: 13,
    textAlign: 'center',
  },
  pieFechas: {
    color: Colors.text,
    fontWeight: '600',
  },
  pieBotones: {
    flexDirection: 'row',
    gap: 10,
  },
  botonPrincipal: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 24,
    backgroundColor: Colors.primaryDark,
    minHeight: Medidas.altoControl,
  },
  botonPrincipalTexto: {
    color: Colors.textLight,
    fontSize: 16,
    fontWeight: '700',
  },
  botonSecundario: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 20,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: Colors.primaryDark,
    minHeight: Medidas.altoControl,
  },
  botonSecundarioTexto: {
    color: Colors.primaryDark,
    fontSize: 15,
    fontWeight: '600',
  },
  inactivo: {
    opacity: 0.45,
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
  visorLista: {
    flex: 1,
  },
  visorTitulo: {
    color: Colors.textLight,
    fontSize: 16,
    fontWeight: '600',
  },
});

export default ListingDetailScreen;
