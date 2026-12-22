import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as WebBrowser from 'expo-web-browser';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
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
import AvatarUsuario from '../../../components/AvatarUsuario';
import AvisoVerificacion from '../../../components/AvisoVerificacion';
import { MenuModeracion } from '../../../components/moderacion/Moderacion';
import MapaZonas from '../../../components/mapa/MapaZonas';
import TarjetaAlojamiento from '../../../components/TarjetaAlojamiento';
import Colors from '../../../constants/Colors';
import { Medidas } from '../../../constants/Medidas';
import { useAuth } from '../../../context/AuthContext';
import { useEspecialidades } from '../../../hooks/useEspecialidades';
import { useListaPaginada } from '../../../hooks/useListaPaginada';
import { t, tn } from '../../../i18n';
import { eventosService } from '../../../services/eventos';
import type { AlojamientoConAnfitrion, AlojamientosEvento, Asistente, Especialidad, Evento } from '../../../types';
import { enlaceMapa } from '../../../utils/estancias';
import {
  admiteAsistencia, BUSQUEDA_CERCA_INICIAL, type BusquedaCerca, buscaAlojamientos, consultaAlojamientosEvento, especialidadesEvento,
  lugarAsistente, lugarEvento, MAX_HUESPEDES_CERCA, mensajeErrorAlojamientosEvento, mensajeErrorAsistencia, mensajeErrorAsistentes,
  momentoEvento, motivoSinAsistencia, ORDENES_CERCA, type OrdenCerca, puedeVerAsistentes, puntoSede, RADIOS_KM, TEXTO_MODALIDAD,
  TEXTO_TIPO_EVENTO, textoAlojamientosCerca, textoAsistentes, textoDistanciaSede, textoFechasEvento, textoSede,
  textoTotalAlojamientos, webDelEvento, esAutorEvento, explicacionPropuesta, puedeEditarEvento,
} from '../../../utils/eventos';
import { miniatura } from '../../../utils/galeria';
import { puntosDe, textoSinUbicacion } from '../../../utils/mapa';
import { esUrl, nombreCompleto, nombreIdioma } from '../../../utils/perfil';
import { idDeRuta } from '../../../utils/perfilPublico';
import { abrirAnfitrion } from '../../search/navegacion';
import { abrirAlojamientoDeEvento, abrirFormEvento, avisarCambioAsistencia, useRecargaTrasPropuestas } from '../navegacion';

// Detalle de un evento (F4.10), como /eventos/:id de la web (F4.07, Evento.jsx): portada, datos,
// web oficial (navegador del sistema), «Voy a asistir» (F4.03), quién va (solo médicos verificados
// y administradores), la sede en el mapa (pública: chincheta) y los alojamientos cerca libres en
// las fechas del evento (F4.04; zonas aproximadas). Cada alojamiento se abre con ?evento=<id>: allí
// la llegada y la salida salen rellenas y la solicitud se envía vinculada al evento.
//
// Ruta: /evento/[id] (app/evento/[id].tsx); deep link doctorlodgment://evento/<id>. Desde los
// listados: abrirEvento() de ../navegacion.ts. Si la API responde 404 o 400: «no disponible».

const PROPORCION_PORTADA = 9 / 16;
const ALTO_MAPA = 220;
const ALTO_MAPA_CERCA = 260;
const MARGEN = 16;
const eventoNoDisponible = () => t('Evento no disponible');

type Carga =
  | { estado: 'cargando' }
  | { estado: 'listo'; evento: Evento }
  | { estado: 'no_disponible' }
  | { estado: 'error'; mensaje: string };

const volver = () => {
  // Abierta por deep link no hay pantalla anterior.
  if (router.canGoBack()) router.back();
  else router.replace('/events');
};

const abrirMapa = (p: { lat: number; lng: number }) => {
  Linking.openURL(enlaceMapa(p, Platform.OS)).catch(() => Linking.openURL(enlaceMapa(p)).catch(() => {}));
};

const Cabecera = ({ titulo, acciones }: { titulo: string; acciones?: React.ReactNode }) => (
  <View style={styles.header}>
    <TouchableOpacity style={styles.headerBoton} onPress={volver} accessibilityRole="button" accessibilityLabel={t('Volver')}>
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
    {reintentar ? <BotonSecundario texto={t('Reintentar')} onPress={reintentar} /> : null}
  </View>
);

const BotonSecundario = ({ texto, onPress, icono, disabled }: {
  texto: string;
  onPress: () => void;
  icono?: keyof typeof Ionicons.glyphMap;
  disabled?: boolean;
}) => (
  <TouchableOpacity
    style={[styles.botonSecundario, disabled && styles.inactivo]}
    onPress={onPress}
    disabled={disabled}
    accessibilityRole="button"
    accessibilityState={{ disabled: Boolean(disabled) }}
  >
    {icono ? <Ionicons name={icono} size={18} color={Colors.primaryDark} /> : null}
    <Text style={styles.botonSecundarioTexto}>{texto}</Text>
  </TouchableOpacity>
);

const Chip = ({ texto, activo, onPress, etiqueta }: { texto: string; activo: boolean; onPress: () => void; etiqueta?: string }) => (
  <TouchableOpacity
    style={[styles.opcion, activo && styles.opcionActiva]}
    onPress={onPress}
    accessibilityRole="radio"
    accessibilityState={{ checked: activo }}
    accessibilityLabel={etiqueta}
  >
    <Text style={[styles.opcionTexto, activo && styles.opcionTextoActiva]}>{texto}</Text>
  </TouchableOpacity>
);

// Portada (miniatura de Cloudinary al ancho de la pantalla, 16:9) o un icono.
const Portada = ({ url, ancho, titulo }: { url: string; ancho: number; titulo: string }) => {
  const [fallo, setFallo] = useState(false);
  const alto = Math.round(ancho * PROPORCION_PORTADA);
  if (!esUrl(url) || fallo) {
    return (
      <View style={[styles.sinPortada, { height: alto }]} accessibilityLabel={t('Evento sin portada')}>
        <Ionicons name="calendar-outline" size={56} color={Colors.accent} />
      </View>
    );
  }
  return (
    <Image
      source={{ uri: miniatura(url, PixelRatio.getPixelSizeForLayoutSize(ancho), PixelRatio.getPixelSizeForLayoutSize(alto)) }}
      style={{ width: ancho, height: alto }}
      contentFit="cover"
      transition={150}
      cachePolicy="memory-disk"
      accessibilityLabel={t('Portada de {titulo}', { titulo })}
      onError={() => setFallo(true)}
    />
  );
};

// «Voy a asistir» / «Ya no voy» (F4.03). Marcar: email y título verificados, evento publicado sin
// terminar. Quitarla se puede siempre. Tras un 409 el evento está desfasado: se recarga; tras un
// 403 de verificación, el perfil (así aparece el aviso que corresponda).
const Asistencia = ({ evento, alCambiar, alDesfasar }: {
  evento: Evento;
  alCambiar: (r: { attending: boolean; attendeesCount: number }) => void;
  alDesfasar: () => void;
}) => {
  const { user, refreshUser } = useAuth();
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const motivo = motivoSinAsistencia(evento, user);
  const terminado = momentoEvento(evento) === 'terminado';
  // Falta el título verificado: lo explica (con el enlace) AvisoVerificacion, debajo.
  const avisoTitulo = !evento.attending && admiteAsistencia(evento) && !user?.isActive && user?.emailVerifiedAt !== null;

  const cambiar = async (ir: boolean) => {
    if (ocupado) return;
    setOcupado(true);
    setError(null);
    try {
      alCambiar(ir ? await eventosService.asistir(evento._id) : await eventosService.dejarDeAsistir(evento._id));
    } catch (e) {
      const { status, code } = (e ?? {}) as { status?: number; code?: string };
      if (status === 409) alDesfasar();
      if (code === 'NO_VERIFICADO' || code === 'EMAIL_NO_VERIFICADO') refreshUser().catch(() => {});
      setError(mensajeErrorAsistencia(e));
    } finally {
      setOcupado(false);
    }
  };

  return (
    <Seccion titulo={t('Asistencia')}>
      <View style={styles.bloque}>
        <View style={styles.fila}>
          <Ionicons name="people-outline" size={18} color={Colors.primaryDark} />
          <Text style={[styles.datoTexto, styles.flex]}>{textoAsistentes(evento.attendeesCount)}</Text>
          {evento.attending ? (
            <View style={styles.chipVoy}>
              <Ionicons name="checkmark" size={14} color={Colors.primaryDark} />
              <Text style={styles.chipVoyTexto}>{terminado ? t('Fuiste') : t('Vas a asistir')}</Text>
            </View>
          ) : null}
        </View>
        {error ? <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text> : null}
        {evento.attending ? (
          <BotonSecundario texto={ocupado ? t('Guardando…') : t('Ya no voy')} icono="close" onPress={() => cambiar(false)} disabled={ocupado} />
        ) : !motivo ? (
          <TouchableOpacity
            style={[styles.botonPrincipal, ocupado && styles.inactivo]}
            onPress={() => cambiar(true)}
            disabled={ocupado}
            accessibilityRole="button"
            accessibilityState={{ disabled: ocupado, busy: ocupado }}
          >
            {ocupado ? <ActivityIndicator color={Colors.textLight} /> : (
              <>
                <Ionicons name="checkmark" size={18} color={Colors.textLight} />
                <Text style={styles.botonPrincipalTexto}>{t('Voy a asistir')}</Text>
              </>
            )}
          </TouchableOpacity>
        ) : !avisoTitulo ? (
          <Text style={styles.textoTenue}>{motivo}</Text>
        ) : null}
      </View>
      {avisoTitulo ? <AvisoVerificacion accion={t('apuntarte a eventos y ver quién va')} /> : null}
    </Seccion>
  );
};

// Quién va (F4.03): solo para médicos verificados y administradores; el resto ve el número.
// `version` cambia al marcar o quitar la asistencia: la lista se vuelve a pedir.
const Asistentes = ({ evento, catalogo, version }: { evento: Evento; catalogo: Especialidad[] | null; version: number }) => {
  const { user } = useAuth();
  if (!puedeVerAsistentes(user)) {
    return (
      <Seccion titulo={t('Quién va')}>
        <Text style={styles.textoTenue}>{t('Solo los médicos con el título verificado pueden ver quién va a cada evento.')}</Text>
      </Seccion>
    );
  }
  return <ListaAsistentes evento={evento} catalogo={catalogo} version={version} miId={user?._id} />;
};

const ListaAsistentes = ({ evento, catalogo, version, miId }: {
  evento: Evento;
  catalogo: Especialidad[] | null;
  version: number;
  miId?: string;
}) => {
  const lista = useListaPaginada<Asistente>({
    clave: `${evento._id}|${version}`,
    cargar: (pagina, signal) => eventosService.asistentes(evento._id, pagina, signal),
    mensaje: (e) => mensajeErrorAsistentes(e),
    textoError: t('No se pudo cargar la lista de asistentes.'),
  });
  const { datos, cargando, error } = lista;
  const resultados = datos?.resultados ?? [];
  const hayMas = Boolean(datos && datos.pagina < datos.paginas);

  return (
    <Seccion titulo={datos && datos.total > 0 ? t('Quién va ({n})', { n: datos.total }) : t('Quién va')}>
      {cargando && !datos ? <ActivityIndicator color={Colors.primary} /> : null}
      {error ? (
        <View style={styles.fila}>
          <Text style={[styles.error, styles.flex]}>{error}</Text>
          <BotonSecundario texto={t('Reintentar')} onPress={lista.reintentar} />
        </View>
      ) : null}
      {datos && resultados.length === 0 ? <Text style={styles.textoTenue}>{t('Todavía no se ha apuntado nadie.')}</Text> : null}
      {resultados.length > 0 ? (
        <View style={[styles.bloque, styles.sinHueco, cargando && styles.recargando]}>
          {resultados.map((a, i) => {
            const nombre = nombreCompleto(a) || t('Médico');
            const linea = lugarAsistente(a, catalogo);
            const yo = a._id === miId;
            return (
              <TouchableOpacity
                key={a._id}
                style={[styles.asistente, i > 0 && styles.asistenteBorde]}
                onPress={() => abrirAnfitrion(a._id)}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel={[nombre, yo ? t('Tú') : '', linea, a.workplace].filter(Boolean).join('. ')}
                accessibilityHint={t('Abre su perfil')}
              >
                <AvatarUsuario usuario={a} tamano={40} />
                <View style={styles.flex}>
                  <Text style={styles.asistenteNombre} numberOfLines={1}>{nombre}</Text>
                  {linea ? <Text style={styles.textoPequeno} numberOfLines={1}>{linea}</Text> : null}
                  {a.workplace ? <Text style={styles.textoPequeno} numberOfLines={1}>{a.workplace}</Text> : null}
                </View>
                {yo ? <Text style={styles.chipTu}>{t('Tú')}</Text> : null}
              </TouchableOpacity>
            );
          })}
        </View>
      ) : null}
      {lista.errorMas ? <Text style={styles.error}>{lista.errorMas}</Text> : null}
      {hayMas ? (
        lista.masCargando
          ? <ActivityIndicator color={Colors.primary} />
          : <BotonSecundario texto={lista.errorMas ? t('Reintentar') : t('Ver más')} onPress={() => lista.pedirMas(true)} />
      ) : null}
    </Seccion>
  );
};

// Alojamientos cerca de la sede y libres en las fechas del evento (F4.04). Las zonas del mapa son
// aproximadas (nunca la posición real) y la distancia se mide desde ellas. Cada tarjeta abre el
// alojamiento con el evento: allí la llegada y la salida salen rellenas y la solicitud se vincula.
const AlojamientosCerca = ({ evento, sede }: { evento: Evento; sede: { lat: number; lng: number } }) => {
  const { width } = useWindowDimensions();
  const [busqueda, setBusqueda] = useState<BusquedaCerca>(BUSQUEDA_CERCA_INICIAL);
  const consulta = consultaAlojamientosEvento(busqueda);
  const clave = `${evento._id}|${JSON.stringify(consulta)}`;
  const lista = useListaPaginada<AlojamientoConAnfitrion>({
    clave,
    cargar: (pagina, signal) => eventosService.alojamientos(evento._id, consultaAlojamientosEvento(busqueda, pagina), signal),
    mensaje: (e) => mensajeErrorAlojamientosEvento(e),
    textoError: t('No se pudieron cargar los alojamientos cerca.'),
    textoErrorMas: t('No se pudieron cargar más alojamientos.'),
  });
  // La página trae además from, to y radiusKm (GET /events/:id/listings).
  const datos = lista.datos as AlojamientosEvento | null;
  const { cargando, error } = lista;
  const resultados = datos?.resultados ?? [];
  const puntos = useMemo(() => puntosDe(datos?.resultados), [datos]);
  const sinUbicacion = resultados.length - puntos.length;
  const hayMas = Boolean(datos && datos.pagina < datos.paginas);
  const anchoTarjeta = width - MARGEN * 2;
  const cambiar = <K extends keyof BusquedaCerca>(campo: K, valor: BusquedaCerca[K]) => setBusqueda((b) => ({ ...b, [campo]: valor }));
  const radioMaximo = busqueda.radius >= RADIOS_KM[RADIOS_KM.length - 1];

  return (
    <Seccion titulo={t('Alojamientos cerca')}>
      <Text style={styles.textoTenue}>{textoAlojamientosCerca(datos)}</Text>

      <View style={styles.filtros}>
        <Text style={styles.filtroTitulo}>{t('Distancia')}</Text>
        <View style={styles.opciones} accessibilityRole="radiogroup">
          {RADIOS_KM.map((r) => (
            <Chip key={r} texto={`${r} km`} etiqueta={t('Hasta {km} km', { km: r })} activo={busqueda.radius === r} onPress={() => cambiar('radius', r)} />
          ))}
        </View>
        <Text style={styles.filtroTitulo}>{t('Orden')}</Text>
        <View style={styles.opciones} accessibilityRole="radiogroup">
          {(Object.keys(ORDENES_CERCA) as OrdenCerca[]).map((o) => (
            <Chip key={o} texto={ORDENES_CERCA[o]} activo={busqueda.sort === o} onPress={() => cambiar('sort', o)} />
          ))}
        </View>
        <Text style={styles.filtroTitulo}>{t('Huéspedes')}</Text>
        <View style={styles.contador}>
          <TouchableOpacity
            style={[styles.contadorBoton, busqueda.guests <= 0 && styles.inactivo]}
            disabled={busqueda.guests <= 0}
            onPress={() => cambiar('guests', busqueda.guests - 1)}
            accessibilityRole="button"
            accessibilityLabel={t('Un huésped menos')}
          >
            <Ionicons name="remove" size={20} color={Colors.primaryDark} />
          </TouchableOpacity>
          <Text style={styles.contadorValor} accessibilityLiveRegion="polite">
            {busqueda.guests <= 0 ? t('Cualquiera') : tn(busqueda.guests, '1 huésped', '{n} huéspedes')}
          </Text>
          <TouchableOpacity
            style={[styles.contadorBoton, busqueda.guests >= MAX_HUESPEDES_CERCA && styles.inactivo]}
            disabled={busqueda.guests >= MAX_HUESPEDES_CERCA}
            onPress={() => cambiar('guests', busqueda.guests + 1)}
            accessibilityRole="button"
            accessibilityLabel={t('Un huésped más')}
          >
            <Ionicons name="add" size={20} color={Colors.primaryDark} />
          </TouchableOpacity>
        </View>
      </View>

      <Text style={styles.total} accessibilityLiveRegion="polite">
        {cargando ? t('Buscando…') : datos ? textoTotalAlojamientos(datos.total) : ''}
      </Text>
      {error ? (
        <View style={styles.fila}>
          <Text style={[styles.error, styles.flex]}>{error}</Text>
          <BotonSecundario texto={t('Reintentar')} onPress={lista.reintentar} />
        </View>
      ) : null}

      <View style={[styles.mapa, { height: ALTO_MAPA_CERCA }]}>
        <MapaZonas
          puntos={puntos}
          encuadre={null}
          cerca={null}
          claveBusqueda={clave}
          seleccionado={null}
          alSeleccionar={nada}
          alMover={nada}
          estatico
          sede={sede}
          etiqueta={t('Mapa con la sede del evento y las zonas aproximadas de los alojamientos cerca')}
        />
      </View>
      <Text style={styles.textoPequeno}>
        {[t('La chincheta es la sede. Los alojamientos se ven como zonas aproximadas: la dirección exacta se comparte cuando se confirma la estancia.'), sinUbicacion > 0 ? textoSinUbicacion(sinUbicacion) : ''].filter(Boolean).join(' ')}
      </Text>

      {datos && datos.total === 0 ? (
        <View style={styles.vacio}>
          <Ionicons name="home-outline" size={36} color={Colors.accent} />
          <Text style={styles.vacioTitulo}>{t('No hay alojamientos libres cerca')}</Text>
          <Text style={styles.textoTenue}>
            {radioMaximo ? t('Prueba a buscar por ciudad en la pestaña Buscar.') : t('Prueba a ampliar la distancia o busca por ciudad en la pestaña Buscar.')}
          </Text>
        </View>
      ) : null}

      <View style={[styles.tarjetas, cargando && datos ? styles.recargando : null]}>
        {resultados.map((a) => (
          <TarjetaAlojamiento
            key={a._id}
            alojamiento={a}
            ancho={anchoTarjeta}
            alAbrir={(al) => abrirAlojamientoDeEvento(al._id, evento._id)}
            alAbrirAnfitrion={abrirAnfitrion}
            distancia={textoDistanciaSede(a.distanceKm)}
          />
        ))}
      </View>
      {lista.errorMas ? <Text style={styles.error}>{lista.errorMas}</Text> : null}
      {hayMas ? (
        lista.masCargando
          ? <ActivityIndicator color={Colors.primary} />
          : <BotonSecundario texto={lista.errorMas ? t('Reintentar') : t('Ver más alojamientos')} onPress={() => lista.pedirMas(true)} />
      ) : null}
    </Seccion>
  );
};

const nada = () => {};

const EventDetailScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = idDeRuta(params.id);
  const { user, isLoading, isAuthenticated } = useAuth();
  const especialidades = useEspecialidades();
  const [carga, setCarga] = useState<Carga>({ estado: 'cargando' });
  const [intento, setIntento] = useState(0);
  const [recargando, setRecargando] = useState(false);
  const [versionAsistentes, setVersionAsistentes] = useState(0);

  // Abierta por deep link sin sesión: al login.
  useEffect(() => {
    if (!isLoading && !isAuthenticated) router.replace('/login');
  }, [isLoading, isAuthenticated]);

  useEffect(() => {
    if (isLoading || !isAuthenticated) return;
    if (!id) {
      setCarga({ estado: 'no_disponible' });
      return;
    }
    const control = new AbortController();
    let vivo = true;
    eventosService
      .detalle(id, control.signal)
      .then((evento) => vivo && setCarga({ estado: 'listo', evento }))
      .catch((e) => {
        if (!vivo) return;
        const status = (e as { status?: number } | null)?.status;
        if (status === 404 || status === 400) setCarga({ estado: 'no_disponible' });
        else {
          setCarga((c) => (c.estado === 'listo' ? c : {
            estado: 'error',
            mensaje: (e as { message?: string } | null)?.message || t('No se pudo cargar el evento.'),
          }));
        }
      })
      .finally(() => vivo && setRecargando(false));
    return () => {
      vivo = false;
      control.abort();
    };
  }, [id, intento, isLoading, isAuthenticated]);

  const reintentar = useCallback(() => {
    setCarga({ estado: 'cargando' });
    setIntento((n) => n + 1);
  }, []);
  // Deslizar hacia abajo (o tras un 409): se recarga sin quitar lo que se ve.
  const recargar = useCallback(() => {
    setRecargando(true);
    setIntento((n) => n + 1);
    setVersionAsistentes((v) => v + 1);
  }, []);
  const desfasado = useCallback(() => setIntento((n) => n + 1), []);
  // Al volver de editar la propuesta (F4.11), se recarga.
  useRecargaTrasPropuestas(desfasado);

  const alCambiarAsistencia = useCallback(({ attending, attendeesCount }: { attending: boolean; attendeesCount: number }) => {
    setCarga((c) => (c.estado === 'listo' ? { estado: 'listo', evento: { ...c.evento, attending, attendeesCount } } : c));
    setVersionAsistentes((v) => v + 1);
    avisarCambioAsistencia();
  }, []);

  const evento = carga.estado === 'listo' ? carga.evento : null;
  const punto = useMemo(() => puntoSede(evento), [evento]);

  if (!evento) {
    return (
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <StatusBar style="dark" />
        <Cabecera titulo={carga.estado === 'no_disponible' ? eventoNoDisponible() : t('Evento')} />
        {carga.estado === 'cargando' ? (
          <View style={styles.estado}>
            <ActivityIndicator size="large" color={Colors.primary} />
          </View>
        ) : carga.estado === 'no_disponible' ? (
          <Estado icono="calendar-outline" titulo={eventoNoDisponible()} texto={t('Este evento no existe o ya no está disponible.')} />
        ) : (
          <Estado
            icono="cloud-offline-outline"
            titulo={t('No se pudo cargar el evento')}
            texto={carga.estado === 'error' ? carga.mensaje : ''}
            reintentar={reintentar}
          />
        )}
      </View>
    );
  }

  const titulo = evento.title || t('Evento');
  const catalogo = especialidades.lista;
  const nombresEspecialidades = especialidadesEvento(evento, catalogo);
  const momento = momentoEvento(evento);
  const cancelado = evento.status === 'cancelado';
  const sede = textoSede(evento);
  const lugar = lugarEvento(evento);
  const web = webDelEvento(evento);
  const organizador = (evento.organizer ?? '').trim();
  const descripcion = (evento.description ?? '').trim();
  const idiomas = (evento.languages ?? []).map(nombreIdioma).filter(Boolean);
  const pendiente = evento.status && !['publicado', 'cancelado'].includes(evento.status);

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />
      <Cabecera
        titulo={titulo}
        acciones={!pendiente ? (
          // F7.09: denunciar un evento publicado o cancelado (no a quien lo propuso ni a los administradores).
          // Los importados no tienen autor: se denuncian sin «Bloquear también».
          <MenuModeracion
            tipo="event"
            id={evento._id}
            responsable={evento.createdBy ?? null}
            estilo={styles.headerBoton}
            tamano={24}
            color={Colors.text}
            etiqueta={t('Más opciones de este evento')}
          />
        ) : null}
      />

      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
        refreshControl={<RefreshControl refreshing={recargando} onRefresh={recargar} tintColor={Colors.primary} colors={[Colors.primary]} />}
      >
        <Portada url={evento.coverImage} ancho={width} titulo={titulo} />

        <View style={styles.content}>
          <View style={styles.cabeceraEvento}>
            <View style={styles.chips}>
              <Text style={[styles.chip, styles.chipLima]}>{TEXTO_TIPO_EVENTO[evento.type] ?? t('Evento')}</Text>
              <Text style={styles.chip}>{TEXTO_MODALIDAD[evento.modality] ?? t('Presencial')}</Text>
              {cancelado ? <Text style={[styles.chip, styles.chipCancelado]}>{t('Cancelado')}</Text> : null}
              {!cancelado && momento === 'en_curso' ? <Text style={[styles.chip, styles.chipLima]}>{t('En curso')}</Text> : null}
              {momento === 'terminado' ? <Text style={styles.chip}>{t('Terminado')}</Text> : null}
            </View>
            <Text style={styles.titulo} accessibilityRole="header">{titulo}</Text>
            {cancelado ? (
              <Text style={styles.aviso}>
                {evento.cancellationReason?.trim() ? t('Este evento se ha cancelado: {motivo}', { motivo: evento.cancellationReason.trim() }) : t('Este evento se ha cancelado.')}
              </Text>
            ) : null}
            {pendiente ? (
              <Text style={styles.aviso}>
                {evento.status === 'pendiente'
                  ? t('Propuesta pendiente de revisión: solo la veis tú y los administradores hasta que se apruebe.')
                  : esAutorEvento(evento, user) && evento.status === 'rechazado'
                    ? explicacionPropuesta(evento)
                    : t('Esta propuesta no se ha publicado.')}
              </Text>
            ) : null}
            {puedeEditarEvento(evento, user) ? (
              <BotonSecundario
                texto={evento.status === 'pendiente' ? t('Editar propuesta') : t('Editar evento')}
                icono="create-outline"
                onPress={() => abrirFormEvento(evento._id)}
              />
            ) : null}
          </View>

          <View style={styles.bloque}>
            <Dato icono="calendar-outline" texto={textoFechasEvento(evento)} />
            {lugar ? <Dato icono="location-outline" texto={lugar} /> : null}
            {sede ? <Dato icono="business-outline" texto={sede} /> : null}
            {organizador ? <Dato icono="ribbon-outline" texto={t('Organiza: {nombre}', { nombre: organizador })} /> : null}
            {idiomas.length > 0 ? (
              <Dato icono="chatbubbles-outline" texto={tn(idiomas.length, 'Idioma: {lista}', 'Idiomas: {lista}', { lista: idiomas.join(', ') })} />
            ) : null}
            {nombresEspecialidades.length > 0 ? (
              <View style={styles.chips} accessibilityLabel={t('Especialidades: {lista}', { lista: nombresEspecialidades.join(', ') })}>
                {nombresEspecialidades.map((e) => <Text key={e} style={styles.chip}>{e}</Text>)}
              </View>
            ) : null}
            {web ? (
              <BotonSecundario
                texto={t('Web oficial del evento')}
                icono="open-outline"
                onPress={() => { WebBrowser.openBrowserAsync(web).catch(() => {}); }}
              />
            ) : null}
          </View>

          <Asistencia evento={evento} alCambiar={alCambiarAsistencia} alDesfasar={desfasado} />
          <Asistentes evento={evento} catalogo={catalogo} version={versionAsistentes} />

          {descripcion ? (
            <Seccion titulo={t('Sobre el evento')}>
              <Text style={styles.parrafo}>{descripcion}</Text>
            </Seccion>
          ) : null}

          {punto ? (
            <Seccion titulo={t('Dónde es')}>
              {sede ? <Dato icono="location-outline" texto={sede} /> : null}
              <View style={[styles.mapa, { height: ALTO_MAPA }]}>
                <MapaZonas
                  puntos={SIN_PUNTOS}
                  encuadre={null}
                  cerca={null}
                  claveBusqueda={`sede:${evento._id}:${punto.lat},${punto.lng}`}
                  seleccionado={null}
                  alSeleccionar={nada}
                  alMover={nada}
                  estatico
                  sede={punto}
                  etiqueta={t('Mapa con la sede del evento')}
                />
              </View>
              <TouchableOpacity onPress={() => abrirMapa(punto)} accessibilityRole="link" hitSlop={8}>
                <Text style={styles.enlace}>{t('Abrir en el mapa')}</Text>
              </TouchableOpacity>
            </Seccion>
          ) : null}

          {punto && buscaAlojamientos(evento) ? <AlojamientosCerca evento={evento} sede={punto} /> : null}
          {!punto && evento.modality !== 'online' && admiteAsistencia(evento) ? (
            <Text style={styles.textoTenue}>{t('Este evento no tiene la sede en el mapa: busca alojamiento por ciudad en la pestaña Buscar.')}</Text>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
};

const SIN_PUNTOS: [] = [];

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  flex: { flex: 1 },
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
  headerHueco: { width: 44 },
  headerTitle: { flex: 1, color: Colors.text, fontSize: 18, fontWeight: '700', textAlign: 'center' },
  content: { padding: MARGEN, gap: 20 },
  estado: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 12 },
  estadoTitulo: { color: Colors.text, fontSize: 18, fontWeight: '700', textAlign: 'center' },
  estadoTexto: { color: Colors.textSecondary, fontSize: 15, lineHeight: 21, textAlign: 'center' },
  sinPortada: { alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.surfaceGray },
  cabeceraEvento: { gap: 8 },
  titulo: { color: Colors.text, fontSize: 22, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    color: Colors.text,
    fontSize: 13,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: Colors.surfaceGray,
  },
  chipLima: { backgroundColor: 'rgba(139, 195, 74, 0.25)' },
  chipCancelado: { backgroundColor: 'rgba(229, 57, 53, 0.15)', color: Colors.error, fontWeight: '700' },
  aviso: {
    color: Colors.text,
    fontSize: 14,
    lineHeight: 20,
    padding: 10,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: 'rgba(255, 193, 7, 0.18)',
  },
  bloque: { padding: 14, borderRadius: 12, backgroundColor: Colors.surface, gap: 10 },
  sinHueco: { paddingVertical: 4, gap: 0 },
  parrafo: { color: Colors.text, fontSize: 15, lineHeight: 22 },
  seccion: { gap: 10 },
  seccionTitulo: { color: Colors.text, fontSize: 17, fontWeight: '700' },
  dato: { flexDirection: 'row', alignItems: 'flex-start' },
  datoIcono: { marginRight: 8, marginTop: 1 },
  datoTexto: { flex: 1, color: Colors.text, fontSize: 14, lineHeight: 20 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chipVoy: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: 'rgba(139, 195, 74, 0.25)',
  },
  chipVoyTexto: { color: Colors.primaryDark, fontSize: 13, fontWeight: '700' },
  chipTu: {
    color: Colors.primaryDark,
    fontSize: 12,
    fontWeight: '700',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: 'rgba(139, 195, 74, 0.25)',
  },
  asistente: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  asistenteBorde: { borderTopWidth: 1, borderTopColor: Colors.divider },
  asistenteNombre: { color: Colors.text, fontSize: 15, fontWeight: '700' },
  mapa: { borderRadius: 12, overflow: 'hidden' },
  enlace: { color: Colors.primaryDark, fontSize: 15, fontWeight: '600' },
  filtros: { gap: 8 },
  filtroTitulo: { color: Colors.textSecondary, fontSize: 13, fontWeight: '600' },
  opciones: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  opcion: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.divider,
    backgroundColor: Colors.surface,
  },
  opcionActiva: { borderColor: Colors.primaryDark, backgroundColor: Colors.primaryDark },
  opcionTexto: { color: Colors.text, fontSize: 14 },
  opcionTextoActiva: { color: Colors.textLight, fontWeight: '700' },
  contador: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  contadorBoton: {
    width: Medidas.botonIcono,
    height: Medidas.botonIcono,
    borderRadius: Medidas.botonIcono / 2,
    borderWidth: 1,
    borderColor: Colors.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contadorValor: { minWidth: 100, textAlign: 'center', color: Colors.text, fontSize: 15, fontWeight: '600' },
  total: { color: Colors.textSecondary, fontSize: 14, fontWeight: '600' },
  tarjetas: { gap: 14 },
  recargando: { opacity: 0.5 },
  vacio: { alignItems: 'center', gap: 6, paddingVertical: 12 },
  vacioTitulo: { color: Colors.text, fontSize: 16, fontWeight: '700', textAlign: 'center' },
  textoTenue: { color: Colors.textSecondary, fontSize: 14, lineHeight: 20 },
  textoPequeno: { color: Colors.textSecondary, fontSize: 12, lineHeight: 17 },
  error: { color: Colors.error, fontSize: 14, lineHeight: 20 },
  botonPrincipal: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: Medidas.altoControl,
    borderRadius: 24,
    backgroundColor: Colors.primaryDark,
  },
  botonPrincipalTexto: { color: Colors.textLight, fontSize: 16, fontWeight: '700' },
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
  botonSecundarioTexto: { color: Colors.primaryDark, fontSize: 15, fontWeight: '600' },
  inactivo: { opacity: 0.45 },
});

export default EventDetailScreen;
