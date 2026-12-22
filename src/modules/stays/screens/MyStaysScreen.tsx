import { Ionicons } from '@expo/vector-icons';
import * as NavigationBar from 'expo-navigation-bar';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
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
import AvatarUsuario from '../../../components/AvatarUsuario';
import MapaUbicacion from '../../../components/mapa/MapaUbicacion';
import { ValoracionEstancia } from '../../../components/Valoraciones';
import Colors from '../../../constants/Colors';
import { Medidas } from '../../../constants/Medidas';
import { useAuth } from '../../../context/AuthContext';
import { t } from '../../../i18n';
import { tx } from '../../../i18n/react';
import { mensajeDeError } from '../../../services/errores';
import { estanciasService } from '../../../services/estancias';
import type { EstanciaConDatos, RolEstancia } from '../../../types';
import { fotosDe, TEXTO_MOTIVO } from '../../../utils/alojamiento';
import {
  accionesVisibles, AVISO_TRAS_ACCION, avisoLlegada, type BotonAccion, debeRecargar, enlaceMapa, explicacionEstado,
  llegadaVisible, mensajeErrorAccion, pasosEstancia, rolDeParametro, separarEstancias, TEXTO_ESTADO,
  textoFechasEstancia, TONO_ESTADO, type TonoEstado,
} from '../../../utils/estancias';
import { resumenEventoEstancia } from '../../../utils/eventos';
import { miniatura } from '../../../utils/galeria';
import { nombreCompleto } from '../../../utils/perfil';
import { tienePerfil } from '../../../utils/legal';
import { lugarDe } from '../../../utils/perfilPublico';
import { rutaMisAlojamientos } from '../../listings/screens/MyListingsScreen';
import { rutaEvento } from '../../events/navegacion';
import { abrirConversacion } from '../../messages/navegacion';
import { rutaAlojamiento } from '../../search/navegacion';

// «Mis estancias» (F3.09), como la página de estancias de la web (F3.06): las que pido (Mis viajes)
// y las que recibo como anfitrión (Solicitudes recibidas), cada una con su estado, fechas,
// alojamiento y la otra persona. Los botones salen de `estancia.acciones` (lo que la API deja hacer
// HOY a este usuario, F3.01), con confirmación en las irreversibles; ante cualquier 409 la lista se
// recarga. El huésped ve la dirección, las instrucciones y el punto exacto (`arrival`, F3.03) con la
// estancia confirmada o en curso.
//
// Se llega desde Perfil → «Mis estancias» y tras solicitar una estancia (abrirMisEstancias de
// ../navegacion.ts). Ruta /estancias?rol=guest|host&aviso=… (deep link doctorlodgment://estancias).

// «Escribir» (F6.09) abre la conversación con el anfitrión o el huésped.
// F3.10 (valoraciones): bloque «Valoraciones» de las estancias finalizadas (components/Valoraciones.tsx):
// plazo y doble ciego, «Valorar» (sale con review.canReview), la mía y la del otro, y «Responder».
const VALORAR_DISPONIBLE = true;

// Función (no constante): textos en el idioma activo (F9.11).
const pestanas = (): { rol: RolEstancia; texto: string; vacio: string }[] => [
  { rol: 'guest', texto: t('Mis viajes'), vacio: t('Aún no has solicitado ninguna estancia.') },
  { rol: 'host', texto: t('Solicitudes recibidas'), vacio: t('Cuando alguien solicite uno de tus alojamientos aparecerá aquí.') },
];

const LADO_FOTO = 72;

const COLOR_TONO: Record<TonoEstado, { fondo: string; texto: string }> = {
  espera: { fondo: 'rgba(255, 193, 7, 0.22)', texto: '#8A6500' },
  ok: { fondo: 'rgba(139, 195, 74, 0.22)', texto: Colors.primaryDark },
  fin: { fondo: 'rgba(33, 150, 243, 0.14)', texto: '#1565C0' },
  mal: { fondo: 'rgba(0, 0, 0, 0.08)', texto: Colors.textSecondary },
};

// Aviso que llega por la ruta (tras solicitar una estancia), recortado.
const textoAviso = (v: string | string[] | undefined): string | null => {
  const a = (Array.isArray(v) ? v[0] : v)?.trim();
  return a ? a.slice(0, 300) : null;
};

const abrirMapa = (p: { lat: number; lng: number }) => {
  Linking.openURL(enlaceMapa(p, Platform.OS)).catch(() => Linking.openURL(enlaceMapa(p)).catch(() => {}));
};

// Datos privados de llegada (F3.03).
const Llegada = ({ estancia, rol }: { estancia: EstanciaConDatos; rol: RolEstancia }) => {
  const [mapa, setMapa] = useState(false);
  const tipo = avisoLlegada(estancia, rol);
  if (!tipo) return null;
  if (tipo !== 'datos') {
    const textos = {
      al_confirmar: t('La dirección exacta y las instrucciones de llegada aparecerán aquí cuando confirmes la estancia.'),
      sin_datos: t('El anfitrión todavía no ha indicado la dirección ni las instrucciones de llegada: pídeselas por mensaje.'),
      falta_direccion: t('No has indicado la dirección ni las instrucciones de llegada de este alojamiento: el huésped las verá al confirmar.'),
    };
    return (
      <View style={styles.nota} accessibilityRole="text">
        <Ionicons name="information-circle-outline" size={18} color={Colors.info} />
        <View style={styles.flex}>
          <Text style={styles.notaTexto}>{textos[tipo]}</Text>
          {tipo === 'falta_direccion' ? (
            <TouchableOpacity onPress={() => router.push(rutaMisAlojamientos as never)} accessibilityRole="link" hitSlop={6}>
              <Text style={styles.enlace}>{t('Añádelas en «Mis alojamientos»')}</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
    );
  }
  const d = llegadaVisible(estancia.arrival);
  if (!d) return null;
  return (
    <View style={styles.llegada} accessibilityLabel={t('Datos de llegada')}>
      <View style={styles.fila}>
        <Ionicons name="location" size={18} color={Colors.primaryDark} />
        <Text style={styles.llegadaTitulo}>{t('Cómo llegar')}</Text>
      </View>
      {d.direccion ? <Text style={styles.direccion} selectable>{d.direccion}</Text> : null}
      {d.instrucciones ? <Text style={styles.textoNormal} selectable>{d.instrucciones}</Text> : null}
      {d.punto ? (
        <>
          {mapa ? (
            <View style={styles.mapa}>
              <MapaUbicacion punto={d.punto} zona={null} fijo />
            </View>
          ) : null}
          <View style={styles.filaBotones}>
            <TouchableOpacity style={styles.botonContorno} onPress={() => setMapa((v) => !v)} accessibilityRole="button">
              <Ionicons name={mapa ? 'eye-off-outline' : 'map-outline'} size={16} color={Colors.primaryDark} />
              <Text style={styles.botonContornoTexto}>{mapa ? t('Ocultar mapa') : t('Ver en el mapa')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.botonContorno} onPress={() => abrirMapa(d.punto!)} accessibilityRole="button" accessibilityHint={t('Abre la app de mapas del teléfono')}>
              <Ionicons name="navigate-outline" size={16} color={Colors.primaryDark} />
              <Text style={styles.botonContornoTexto}>{t('Abrir en Mapas')}</Text>
            </TouchableOpacity>
          </View>
        </>
      ) : null}
      <Text style={styles.textoPequeno}>{t('Solo tú y el anfitrión veis estos datos.')}</Text>
    </View>
  );
};

// Resultado de la última acción de una estancia. Vive en la pantalla (no en la tarjeta): tras una
// acción o un 409 la estancia puede pasar de «Próximas» a «Anteriores» y la tarjeta se vuelve a
// montar, pero el mensaje tiene que seguir ahí.
type Nota = { error?: string | null; hecho?: string | null };

// Evento al que va el huésped (F4.04/F4.10): así el anfitrión sabe a qué viene. Si después se
// cancela, la estancia lo sigue mostrando como cancelado.
const EventoEstancia = ({ evento }: { evento: EstanciaConDatos['event'] }) => {
  const e = resumenEventoEstancia(evento);
  if (!e) return null;
  return (
    <TouchableOpacity
      style={styles.fila}
      onPress={() => router.push(rutaEvento(e.id))}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel={[t('Para {evento}', { evento: e.titulo }), e.fechas, e.lugar, e.cancelado ? t('Evento cancelado') : ''].filter(Boolean).join('. ')}
      accessibilityHint={t('Abre el evento')}
    >
      <Ionicons name="ribbon-outline" size={16} color={Colors.textSecondary} />
      <Text style={[styles.textoNormal, styles.flex]} numberOfLines={2}>
        {tx('Para {evento}', { evento: <Text style={styles.enlace}>{e.titulo}</Text> })}
        {[e.fechas, e.lugar].filter(Boolean).map((dato) => ` · ${dato}`).join('')}
      </Text>
      {e.cancelado ? <Text style={styles.motivo}>{t('Evento cancelado')}</Text> : null}
    </TouchableOpacity>
  );
};

const Tarjeta = ({ estancia: s, rol, nota, alNota, alCambiar, alDesfasar }: {
  estancia: EstanciaConDatos;
  rol: RolEstancia;
  nota: Nota | undefined;
  alNota: (id: string, nota: Nota) => void;
  alCambiar: (nueva: EstanciaConDatos) => void;
  alDesfasar: () => void;
}) => {
  const [ocupado, setOcupado] = useState<string | null>(null);
  const error = nota?.error ?? null;
  const hecho = nota?.hecho ?? null;
  const [historial, setHistorial] = useState(false);
  const otro = rol === 'guest' ? s.host : s.guest;
  const foto = fotosDe(s.listing)[0];
  const lado = PixelRatio.getPixelSizeForLayoutSize(LADO_FOTO);
  const tono = COLOR_TONO[TONO_ESTADO[s.status] ?? 'mal'];
  const botones = accionesVisibles(s);
  const lugar = s.listing ? lugarDe(s.listing) : '';
  const pasos = historial ? pasosEstancia(s, rol) : [];

  const ejecutar = async (b: BotonAccion) => {
    setOcupado(b.accion);
    alNota(s._id, {});
    try {
      const nueva = await estanciasService.actuar(s._id, b.accion);
      alNota(s._id, { hecho: AVISO_TRAS_ACCION[b.accion] ?? null });
      alCambiar(nueva);
    } catch (e) {
      alNota(s._id, { error: mensajeErrorAccion(e) });
      if (debeRecargar(e)) alDesfasar();
    } finally {
      setOcupado(null);
    }
  };

  const actuar = (b: BotonAccion) => {
    if (!b.confirmar) {
      ejecutar(b);
      return;
    }
    Alert.alert(b.confirmar.titulo, b.confirmar.texto, [
      { text: t('Volver'), style: 'cancel' },
      { text: b.confirmar.boton, style: b.destructiva ? 'destructive' : 'default', onPress: () => ejecutar(b) },
    ]);
  };

  // Tras valorar se recarga la lista: si el otro ya había valorado, se publican las dos.
  const valorada = () => {
    alNota(s._id, { hecho: t('Valoración enviada.') });
    alDesfasar();
  };

  return (
    <View style={styles.tarjeta}>
      <TouchableOpacity
        style={styles.fila}
        onPress={s.listing ? () => router.push(rutaAlojamiento(s.listing!._id) as never) : undefined}
        disabled={!s.listing}
        activeOpacity={0.85}
        accessibilityRole={s.listing ? 'button' : undefined}
        accessibilityLabel={`${s.listing?.title || t('Alojamiento eliminado')}. ${TEXTO_ESTADO[s.status] ?? s.status}`}
        accessibilityHint={s.listing ? t('Abre el anuncio') : undefined}
      >
        {foto ? (
          <Image source={{ uri: miniatura(foto, lado, lado) }} style={styles.foto} accessibilityIgnoresInvertColors />
        ) : (
          <View style={[styles.foto, styles.sinFoto]}>
            <Ionicons name="home-outline" size={28} color={Colors.accent} />
          </View>
        )}
        <View style={styles.cuerpo}>
          <Text style={[styles.chip, { backgroundColor: tono.fondo, color: tono.texto }]}>{TEXTO_ESTADO[s.status] ?? s.status}</Text>
          <Text style={styles.titulo} numberOfLines={2}>{s.listing?.title || t('Alojamiento eliminado')}</Text>
          {lugar ? <Text style={styles.textoTenue} numberOfLines={1}>{lugar}</Text> : null}
        </View>
      </TouchableOpacity>

      <View style={styles.fila}>
        <Ionicons name="calendar-outline" size={16} color={Colors.textSecondary} />
        <Text style={[styles.textoNormal, styles.flex]}>{textoFechasEstancia(s)}</Text>
      </View>
      <EventoEstancia evento={s.event} />

      {otro ? (
        <TouchableOpacity
          style={styles.persona}
          onPress={() => router.push(`/medico/${otro._id}` as never)}
          // F8.04: una cuenta borrada llega como «Usuario eliminado» con _id null: sin perfil.
          disabled={!tienePerfil(otro)}
          accessibilityRole="button"
          accessibilityLabel={`${rol === 'guest' ? t('Anfitrión') : t('Huésped')}: ${nombreCompleto(otro)}`}
          accessibilityHint={tienePerfil(otro) ? t('Abre su perfil') : undefined}
        >
          <AvatarUsuario usuario={otro} tamano={34} />
          <View style={styles.flex}>
            <Text style={styles.textoPequeno}>{rol === 'guest' ? t('Anfitrión') : t('Huésped')}</Text>
            <Text style={styles.nombre} numberOfLines={1}>{nombreCompleto(otro) || t('Médico')}</Text>
          </View>
          <Text style={styles.motivo}>{TEXTO_MOTIVO[s.reason] ?? ''}</Text>
        </TouchableOpacity>
      ) : null}

      {s.message ? (
        <View style={styles.mensaje}>
          <Text style={styles.textoPequeno}>{rol === 'guest' ? t('Tu mensaje') : t('Mensaje del huésped')}</Text>
          <Text style={styles.textoNormal}>{s.message}</Text>
        </View>
      ) : null}

      <Text style={styles.explicacion}>{explicacionEstado(s, rol)}</Text>
      <Llegada estancia={s} rol={rol} />
      {VALORAR_DISPONIBLE ? <ValoracionEstancia estancia={s} rol={rol} alCambiar={alDesfasar} alValorada={valorada} /> : null}

      {hecho ? <Text style={styles.ok} accessibilityLiveRegion="polite">{hecho}</Text> : null}
      {error ? <Text style={styles.error} accessibilityRole="alert">{error}</Text> : null}

      {botones.length > 0 || otro ? (
        <View style={styles.filaBotones}>
          {botones.map((b) => (
            <TouchableOpacity
              key={b.accion}
              style={[b.principal ? styles.botonRelleno : styles.botonContorno, b.destructiva && styles.botonDestructivo]}
              onPress={() => actuar(b)}
              disabled={ocupado !== null}
              accessibilityRole="button"
              accessibilityState={{ disabled: ocupado !== null, busy: ocupado === b.accion }}
            >
              {ocupado === b.accion ? (
                <ActivityIndicator size="small" color={b.principal ? Colors.textLight : Colors.primaryDark} />
              ) : null}
              <Text style={b.principal ? styles.botonRellenoTexto : [styles.botonContornoTexto, b.destructiva && styles.textoDestructivo]}>
                {b.texto}
              </Text>
            </TouchableOpacity>
          ))}
          {otro && tienePerfil(otro) ? (
            <TouchableOpacity
              style={styles.botonContorno}
              onPress={() => abrirConversacion(otro._id, otro)}
              accessibilityRole="button"
              accessibilityLabel={t('Escribir a {nombre}', { nombre: nombreCompleto(otro) || (rol === 'guest' ? t('el anfitrión') : t('el huésped')) })}
            >
              <Ionicons name="chatbubble-outline" size={16} color={Colors.primaryDark} />
              <Text style={styles.botonContornoTexto}>{t('Escribir')}</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}

      <TouchableOpacity onPress={() => setHistorial((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: historial }} hitSlop={6}>
        <Text style={styles.enlace}>{historial ? t('Ocultar historial') : t('Ver historial')}</Text>
      </TouchableOpacity>
      {pasos.map((p) => (
        <View key={p.texto} style={styles.fila}>
          <Ionicons name="ellipse" size={8} color={Colors.accent} />
          <Text style={[styles.textoPequeno, styles.flex]}>{`${p.texto} · ${p.fecha}`}</Text>
        </View>
      ))}
    </View>
  );
};

const MyStaysScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const { isLoading, isAuthenticated } = useAuth();
  const params = useLocalSearchParams<{ rol?: string | string[]; aviso?: string | string[] }>();
  const rolRuta = rolDeParametro(params.rol);
  const avisoRuta = textoAviso(params.aviso);
  const [rol, setRol] = useState<RolEstancia>(rolRuta);
  const [aviso, setAviso] = useState<string | null>(avisoRuta);
  const [lista, setLista] = useState<EstanciaConDatos[] | null>(null);
  const [listaDe, setListaDe] = useState<RolEstancia | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recargando, setRecargando] = useState(false);
  const [notas, setNotas] = useState<Record<string, Nota>>({});
  const peticion = useRef<AbortController | null>(null);

  // Abierta otra vez con otros parámetros (p. ej. un enlace con la pantalla ya abierta).
  useEffect(() => {
    setRol(rolRuta);
  }, [rolRuta]);
  useEffect(() => {
    if (avisoRuta) setAviso(avisoRuta);
  }, [avisoRuta]);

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

  const cargar = useCallback(async (r: RolEstancia) => {
    peticion.current?.abort();
    const actual = new AbortController();
    peticion.current = actual;
    setCargando(true);
    try {
      const datos = await estanciasService.mias(r, actual.signal);
      if (actual.signal.aborted) return;
      setLista(datos);
      setListaDe(r);
      setError(null);
    } catch (e) {
      if (!actual.signal.aborted) setError(mensajeDeError(e, t('No se pudieron cargar las estancias.')));
    } finally {
      if (peticion.current === actual) setCargando(false);
    }
  }, []);

  // Al abrir, al cambiar de pestaña y al volver de otra pantalla.
  useFocusEffect(
    useCallback(() => {
      if (isAuthenticated) cargar(rol);
    }, [isAuthenticated, rol, cargar]),
  );

  // Deslizar hacia abajo: lista nueva y sin los mensajes de acciones anteriores.
  const recargar = async () => {
    setRecargando(true);
    setNotas({});
    try {
      await cargar(rol);
    } finally {
      setRecargando(false);
    }
  };

  const cambiarPestana = (r: RolEstancia) => {
    if (r === rol) return;
    setAviso(null);
    setError(null);
    setNotas({});
    setRol(r);
    router.setParams({ rol: r, aviso: undefined } as never);
  };

  const sustituir = useCallback((nueva: EstanciaConDatos) => {
    setLista((l) => (l ?? []).map((s) => (s._id === nueva._id ? nueva : s)));
  }, []);
  const anotar = useCallback((id: string, nota: Nota) => setNotas((n) => ({ ...n, [id]: nota })), []);
  const desfasada = useCallback(() => {
    cargar(rol);
  }, [cargar, rol]);

  const lasPestanas = pestanas();
  const pestana = lasPestanas.find((p) => p.rol === rol)!;
  const visible = listaDe === rol ? lista : null;
  const { activas, anteriores } = separarEstancias(visible);

  const seccion = (titulo: string, estancias: EstanciaConDatos[]) => (estancias.length === 0 ? null : (
    <View style={styles.seccion}>
      <Text style={styles.seccionTitulo}>{titulo}</Text>
      {estancias.map((s) => (
        <Tarjeta key={s._id} estancia={s} rol={rol} nota={notas[s._id]} alNota={anotar} alCambiar={sustituir} alDesfasar={desfasada} />
      ))}
    </View>
  ));

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />

      <View style={styles.header}>
        <TouchableOpacity
          style={styles.headerBoton}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/profile' as never))}
          accessibilityRole="button"
          accessibilityLabel={t('Volver')}
        >
          <Ionicons name="arrow-back" size={24} color={Colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{t('Mis estancias')}</Text>
        <View style={styles.headerHueco} />
      </View>

      <View style={styles.pestanas} accessibilityRole="tablist">
        {lasPestanas.map((p) => (
          <TouchableOpacity
            key={p.rol}
            style={[styles.pestana, rol === p.rol && styles.pestanaActiva]}
            onPress={() => cambiarPestana(p.rol)}
            accessibilityRole="tab"
            accessibilityState={{ selected: rol === p.rol }}
          >
            <Text style={[styles.pestanaTexto, rol === p.rol && styles.pestanaTextoActiva]}>{p.texto}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}
        refreshControl={<RefreshControl refreshing={recargando} onRefresh={recargar} tintColor={Colors.primary} colors={[Colors.primary]} />}
      >
        {aviso ? (
          <View style={styles.aviso} accessibilityLiveRegion="polite">
            <Ionicons name="checkmark-circle" size={20} color={Colors.primaryDark} />
            <Text style={[styles.avisoTexto, styles.flex]}>{aviso}</Text>
            <TouchableOpacity onPress={() => setAviso(null)} accessibilityRole="button" accessibilityLabel={t('Cerrar aviso')} hitSlop={8}>
              <Ionicons name="close" size={18} color={Colors.textSecondary} />
            </TouchableOpacity>
          </View>
        ) : null}

        {visible === null ? (
          cargando || !error ? (
            <ActivityIndicator style={styles.cargando} size="large" color={Colors.primary} accessibilityLabel={t('Cargando las estancias')} />
          ) : (
            <View style={styles.bloqueo}>
              <Ionicons name="cloud-offline-outline" size={44} color={Colors.accent} />
              <Text style={[styles.textoTenue, styles.textoCentrado]}>{error}</Text>
              <TouchableOpacity style={styles.botonPrincipal} onPress={() => cargar(rol)} accessibilityRole="button">
                <Text style={styles.botonPrincipalTexto}>{t('Reintentar')}</Text>
              </TouchableOpacity>
            </View>
          )
        ) : visible.length === 0 ? (
          <View style={styles.bloqueo}>
            <Ionicons name={rol === 'guest' ? 'briefcase-outline' : 'home-outline'} size={48} color={Colors.accent} />
            <Text style={styles.bloqueoTitulo}>{t('Nada por aquí')}</Text>
            <Text style={[styles.textoTenue, styles.textoCentrado]}>{pestana.vacio}</Text>
            {rol === 'guest' ? (
              <TouchableOpacity style={styles.botonPrincipal} onPress={() => router.push('/search' as never)} accessibilityRole="button">
                <Text style={styles.botonPrincipalTexto}>{t('Buscar alojamiento')}</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        ) : (
          <>
            {error ? <Text style={styles.error}>{error}</Text> : null}
            {seccion(t('Próximas y en curso'), activas)}
            {seccion(t('Anteriores'), anteriores)}
          </>
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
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
  headerTitle: { color: Colors.text, fontSize: 18, fontWeight: '700' },
  pestanas: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginBottom: 4,
    padding: 4,
    borderRadius: 24,
    backgroundColor: Colors.surfaceGray,
  },
  pestana: {
    flex: 1,
    minHeight: Medidas.altoControlSm,
    borderRadius: Medidas.altoControlSm / 2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  pestanaActiva: { backgroundColor: Colors.background, elevation: 1 },
  pestanaTexto: { color: Colors.textSecondary, fontSize: 14, fontWeight: '600', textAlign: 'center' },
  pestanaTextoActiva: { color: Colors.primaryDark },
  content: { padding: 16, gap: 14 },
  cargando: { marginTop: 48 },
  bloqueo: { alignItems: 'center', gap: 12, paddingTop: 32, paddingHorizontal: 8 },
  bloqueoTitulo: { color: Colors.text, fontSize: 18, fontWeight: '700', textAlign: 'center' },
  aviso: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(139, 195, 74, 0.16)',
  },
  avisoTexto: { color: Colors.text, fontSize: 14, lineHeight: 20 },
  seccion: { gap: 12 },
  seccionTitulo: { color: Colors.text, fontSize: 16, fontWeight: '700', marginTop: 4 },
  tarjeta: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.divider,
    backgroundColor: Colors.surface,
    padding: 12,
    gap: 10,
  },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  foto: { width: LADO_FOTO, height: LADO_FOTO, borderRadius: 10, backgroundColor: Colors.surfaceGray },
  sinFoto: { alignItems: 'center', justifyContent: 'center' },
  cuerpo: { flex: 1, gap: 3, alignItems: 'flex-start' },
  chip: {
    fontSize: 11,
    fontWeight: '700',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    overflow: 'hidden',
  },
  titulo: { color: Colors.text, fontSize: 16, fontWeight: '700' },
  persona: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 6,
    borderTopWidth: 1,
    borderTopColor: Colors.divider,
  },
  nombre: { color: Colors.text, fontSize: 15, fontWeight: '600' },
  motivo: {
    color: Colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: Colors.surfaceGray,
  },
  mensaje: {
    gap: 2,
    paddingLeft: 10,
    borderLeftWidth: 3,
    borderLeftColor: Colors.divider,
  },
  explicacion: { color: Colors.text, fontSize: 14, lineHeight: 20, fontStyle: 'italic' },
  nota: {
    flexDirection: 'row',
    gap: 8,
    padding: 10,
    borderRadius: 10,
    backgroundColor: 'rgba(33, 150, 243, 0.08)',
  },
  notaTexto: { color: Colors.text, fontSize: 13, lineHeight: 19 },
  llegada: {
    gap: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.primaryLight,
  },
  llegadaTitulo: { color: Colors.text, fontSize: 15, fontWeight: '700' },
  direccion: { color: Colors.text, fontSize: 15, fontWeight: '600' },
  mapa: { height: 180, borderRadius: 10, overflow: 'hidden' },
  textoNormal: { color: Colors.text, fontSize: 14, lineHeight: 20 },
  textoTenue: { color: Colors.textSecondary, fontSize: 14, lineHeight: 20 },
  textoCentrado: { textAlign: 'center' },
  textoPequeno: { color: Colors.textSecondary, fontSize: 12, lineHeight: 17 },
  enlace: { color: Colors.primaryDark, fontSize: 14, fontWeight: '600', paddingVertical: 2 },
  ok: { color: Colors.primaryDark, fontSize: 14, fontWeight: '600' },
  error: { color: Colors.error, fontSize: 14 },
  filaBotones: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  botonRelleno: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: Medidas.altoControlSm,
    paddingHorizontal: 16,
    borderRadius: Medidas.altoControlSm / 2,
    backgroundColor: Colors.primaryDark,
  },
  botonRellenoTexto: { color: Colors.textLight, fontSize: 14, fontWeight: '600' },
  botonContorno: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: Medidas.altoControlSm,
    paddingHorizontal: 14,
    borderRadius: Medidas.altoControlSm / 2,
    borderWidth: 1,
    borderColor: Colors.primaryDark,
  },
  botonContornoTexto: { color: Colors.primaryDark, fontSize: 14, fontWeight: '600' },
  botonDestructivo: { borderColor: Colors.error },
  textoDestructivo: { color: Colors.error },
  botonPrincipal: {
    marginTop: 8,
    paddingHorizontal: 24,
    height: Medidas.altoControl,
    borderRadius: Medidas.altoControl / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primaryDark,
  },
  botonPrincipalTexto: { color: Colors.textLight, fontSize: 16, fontWeight: '600' },
});

export default MyStaysScreen;
