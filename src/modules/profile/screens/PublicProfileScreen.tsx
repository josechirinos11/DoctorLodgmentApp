import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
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
import { BloqueadoPorMi, MenuModeracion } from '../../../components/moderacion/Moderacion';
import BotonSeguir from '../../../components/seguir/BotonSeguir';
import { LineaValoracion, MediaValoracion, TarjetaValoracion } from '../../../components/Valoraciones';
import Colors from '../../../constants/Colors';
import { Medidas } from '../../../constants/Medidas';
import { useAuth } from '../../../context/AuthContext';
import { useAlBloquear } from '../../../hooks/useAlBloquear';
import { useEspecialidades } from '../../../hooks/useEspecialidades';
import { abrirListaSeguimiento, useCambiosSeguimiento } from '../../doctors/navegacion';
import { abrirConversacion } from '../../messages/navegacion';
import { rutaAlojamiento } from '../../search/navegacion';
import { mensajeDeError } from '../../../services/errores';
import { perfilesService } from '../../../services/perfiles';
import { referenciasService } from '../../../services/referencias';
import type { AlojamientoPerfil, PerfilPublico, ReferenciaConAutor, ReferenciasRecibidas, Seguimiento } from '../../../types';
import { conRespuesta, mediasAlojamiento, puedeResponder, resumenPerfil, textoNumValoraciones } from '../../../utils/valoraciones';
import { miniatura } from '../../../utils/galeria';
import { esUrl, nombreCompleto, nombreEspecialidad, nombreIdioma } from '../../../utils/perfil';
import {
  esPerfilNoDisponible,
  fechaCorta,
  galeriaPublica,
  idDeRuta,
  lugarDe,
  textoNoDisponible,
  textoPerfilNoDisponible,
  textoHuespedes,
  textoReferencias,
  textoTipoAlojamiento,
} from '../../../utils/perfilPublico';
import { textoSeguidores, textoSeguidos } from '../../../utils/seguir';
import { t } from '../../../i18n';

// Perfil público de otro médico (F1.17), con la misma información que la web (Medico.jsx):
// foto, nombre, verificación, especialidades, centro, ciudad, idiomas, «Sobre mí», galería,
// alojamientos activos y referencias. La colegiación es privada (la API no la envía).
//
// Ruta: /medico/[id] (app/medico/[id].tsx); deep link doctorlodgment://medico/<id>. Cualquier
// listado (búsqueda F2.09, alojamientos F2.x, chat F6.x, feed F5.x) solo tiene que hacer
// router.push(`/medico/${id}`). Si la API responde 404 (no existe o está fuera del ámbito demo)
// o 400, se muestra «Perfil no disponible».
// Seguir (F5.12): contadores de seguidores y seguidos (abren sus listas), «Te sigue» y el botón
// seguir/dejar de seguir con la respuesta de la API (nunca en el perfil propio).

// «Escribir» (F6.09) abre la conversación con este médico.
// Bloquear y denunciar (F7.09): «…» en la cabecera. Si lo he bloqueado (`bloqueo.blocked`), sigo viendo su
// perfil para desbloquearlo, pero sin seguir, escribir, contadores ni alojamientos (la API da 404 en todo eso).

const COLUMNAS = 3;
const HUECO = 8;
const MARGEN = 16;
const ANCHO_FOTO_ALOJAMIENTO = 96;

type Carga =
  | { estado: 'cargando' }
  | { estado: 'listo'; perfil: PerfilPublico }
  | { estado: 'no_disponible' }
  | { estado: 'error'; mensaje: string };

type Refs =
  | { estado: 'cargando' }
  | { estado: 'listo'; datos: ReferenciasRecibidas }
  | { estado: 'error'; mensaje: string };

type Foto = { url: string; n: number };

const volver = () => {
  // Abierta por deep link no hay pantalla anterior.
  if (router.canGoBack()) router.back();
  else router.replace('/home');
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

const Dato = ({ icono, texto, etiqueta }: { icono: keyof typeof Ionicons.glyphMap; texto: string; etiqueta?: string }) => (
  <View style={styles.dato} accessible accessibilityLabel={etiqueta ? `${etiqueta}: ${texto}` : texto}>
    <Ionicons name={icono} size={18} color={Colors.primaryDark} style={styles.datoIcono} />
    <Text style={styles.datoTexto}>{texto}</Text>
  </View>
);

const Seccion = ({ titulo, children }: { titulo: string; children: React.ReactNode }) => (
  <View style={styles.seccion}>
    <Text style={styles.seccionTitulo} accessibilityRole="header">{titulo}</Text>
    {children}
  </View>
);

// Estado a pantalla completa: cargando, no disponible o error con «Reintentar».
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

// Foto de la galería en grande (la URL original).
const Visor = ({ foto, total, nombre, cerrar }: { foto: Foto | null; total: number; nombre: string; cerrar: () => void }) => {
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
              accessibilityLabel={t('Foto {n} de {nombre}', { n: foto.n, nombre })}
            />
          ) : null}
          {cargando ? <ActivityIndicator style={StyleSheet.absoluteFill} size="large" color={Colors.textLight} /> : null}
        </View>
      </View>
    </Modal>
  );
};

// Tarjeta corta de un alojamiento activo: abre su detalle (F2.10).
const TarjetaAlojamiento = ({ alojamiento }: { alojamiento: AlojamientoPerfil }) => {
  const foto = (alojamiento.photos ?? []).find(esUrl);
  const ladoPx = PixelRatio.getPixelSizeForLayoutSize(ANCHO_FOTO_ALOJAMIENTO);
  const detalles = [textoTipoAlojamiento(alojamiento.type), textoHuespedes(alojamiento.maxGuests)].filter(Boolean).join(' · ');
  const lugar = lugarDe(alojamiento);
  const medias = mediasAlojamiento(alojamiento.rating);
  return (
    <TouchableOpacity
      style={styles.alojamiento}
      onPress={() => router.push(rutaAlojamiento(alojamiento._id))}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel={[alojamiento.title, lugar, detalles, medias && t('Valoración {media}', { media: medias.texto })].filter(Boolean).join('. ')}
      accessibilityHint={t('Abre el alojamiento')}
    >
      {foto ? (
        <Image source={{ uri: miniatura(foto, ladoPx, ladoPx) }} style={styles.alojamientoFoto} accessibilityLabel={t('Foto de {titulo}', { titulo: alojamiento.title })} />
      ) : (
        <View style={[styles.alojamientoFoto, styles.alojamientoSinFoto]}>
          <Ionicons name="home-outline" size={32} color={Colors.accent} />
        </View>
      )}
      <View style={styles.alojamientoCuerpo}>
        <Text style={styles.alojamientoTitulo} numberOfLines={2}>{alojamiento.title}</Text>
        {lugar ? <Text style={styles.textoTenue} numberOfLines={1}>{lugar}</Text> : null}
        {detalles ? <Text style={styles.textoTenue}>{detalles}</Text> : null}
        {medias ? <LineaValoracion media={medias.media} texto={medias.texto} /> : null}
      </View>
      <Ionicons name="chevron-forward" size={20} color={Colors.accent} style={styles.alojamientoFlecha} />
    </TouchableOpacity>
  );
};

const PublicProfileScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = idDeRuta(params.id);
  const { user, isLoading, isAuthenticated } = useAuth();
  const { lista: catalogo } = useEspecialidades();
  const [carga, setCarga] = useState<Carga>({ estado: 'cargando' });
  const [refs, setRefs] = useState<Refs>({ estado: 'cargando' });
  const [intento, setIntento] = useState(0);
  const [recargando, setRecargando] = useState(false);
  const [visor, setVisor] = useState<Foto | null>(null);

  // Abierta por deep link sin sesión: al login.
  useEffect(() => {
    if (!isLoading && !isAuthenticated) router.replace('/login');
  }, [isLoading, isAuthenticated]);

  // Perfil y referencias a la vez; si cambia el id o se sale de la pantalla, se cancelan.
  useEffect(() => {
    if (isLoading || !isAuthenticated) return;
    if (!id) {
      setCarga({ estado: 'no_disponible' });
      return;
    }
    const control = new AbortController();
    let vivo = true;
    perfilesService
      .ver(id, control.signal)
      .then((perfil) => vivo && setCarga({ estado: 'listo', perfil }))
      .catch((e) => {
        if (!vivo) return;
        if (esPerfilNoDisponible(e)) setCarga({ estado: 'no_disponible' });
        else setCarga((c) => (c.estado === 'listo' ? c : { estado: 'error', mensaje: mensajeDeError(e, t('No se pudo cargar el perfil.')) }));
      })
      .finally(() => vivo && setRecargando(false));
    referenciasService
      .recibidas(id, control.signal)
      .then((datos) => vivo && setRefs({ estado: 'listo', datos }))
      .catch((e) => vivo && setRefs((r) => (r.estado === 'listo' ? r : { estado: 'error', mensaje: mensajeDeError(e, t('No se pudieron cargar las referencias.')) })));
    return () => {
      vivo = false;
      control.abort();
    };
  }, [id, intento, isLoading, isAuthenticated]);

  // Al volver de una lista donde se siguió o dejó a alguien, los contadores pueden haber cambiado
  // (los míos o los de este médico): se recarga sin quitar lo que se ve.
  const alVolverTrasSeguir = useCallback(() => setIntento((n) => n + 1), []);
  const marcarVistos = useCambiosSeguimiento(alVolverTrasSeguir);

  // F7.09: si se le bloquea (aquí, desde el chat o al denunciar algo suyo), se vuelve a pedir el perfil:
  // llega con bloqueo.blocked y sin seguimiento.
  useAlBloquear((usuarioId) => {
    if (usuarioId === id) setIntento((n) => n + 1);
  });

  const reintentar = useCallback(() => {
    setCarga({ estado: 'cargando' });
    setRefs({ estado: 'cargando' });
    setIntento((n) => n + 1);
  }, []);

  // Deslizar hacia abajo: se recarga sin quitar lo que se ve.
  const recargar = useCallback(() => {
    setRecargando(true);
    setIntento((n) => n + 1);
  }, []);

  if (carga.estado !== 'listo') {
    return (
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <StatusBar style="dark" />
        <Cabecera titulo={carga.estado === 'no_disponible' ? textoPerfilNoDisponible() : t('Médico')} />
        {carga.estado === 'cargando' ? (
          <View style={styles.estado}>
            <ActivityIndicator size="large" color={Colors.primary} />
          </View>
        ) : carga.estado === 'no_disponible' ? (
          <Estado icono="person-remove-outline" titulo={textoPerfilNoDisponible()} texto={textoNoDisponible()} />
        ) : (
          <Estado icono="cloud-offline-outline" titulo={t('No se pudo cargar el perfil')} texto={carga.mensaje} reintentar={reintentar} />
        )}
      </View>
    );
  }

  const { usuario: u, referencias: resumen, alojamientos, seguimiento: seguimientoApi, bloqueo } = carga.perfil;
  const nombre = nombreCompleto(u) || t('Médico sin nombre');
  const esPropio = user?._id === u._id;
  const bloqueado = Boolean(bloqueo?.blocked);
  const seguimiento = bloqueado ? undefined : seguimientoApi;
  const especialidades = u.specialties ?? [];
  const idiomas = (u.languages ?? []).map(nombreIdioma).filter(Boolean);
  const centro = (u.workplace ?? '').trim();
  const lugar = lugarDe(u);
  const bio = (u.bio ?? '').trim();
  const fotos = galeriaPublica(u);
  const lado = Math.floor((width - MARGEN * 2 - HUECO * (COLUMNAS - 1)) / COLUMNAS);
  const ladoPx = PixelRatio.getPixelSizeForLayoutSize(lado);
  const listaRefs = refs.estado === 'listo' ? refs.datos.referencias : [];
  // El resumen de /references/user/:id es el más reciente; si no ha llegado, el del perfil.
  const resumenRefs = refs.estado === 'listo' ? refs.datos.resumen : resumen;
  const medias = resumenPerfil(resumenRefs);
  // Seguir/dejar: la respuesta trae los contadores ya actualizados.
  const alSeguir = (nuevo: Seguimiento) => {
    marcarVistos();
    setCarga((c) => (c.estado === 'listo' ? { estado: 'listo', perfil: { ...c.perfil, seguimiento: nuevo } } : c));
  };
  const alResponder = (nueva: ReferenciaConAutor | null) => {
    setRefs((r) => (r.estado === 'listo' ? { estado: 'listo', datos: { ...r.datos, referencias: conRespuesta(r.datos.referencias, nueva) } } : r));
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />
      <Cabecera
        titulo={nombre}
        acciones={!esPropio ? (
          <MenuModeracion
            tipo="user"
            id={u._id}
            responsable={u}
            nombreResponsable={nombre}
            conBloquear
            bloqueado={bloqueado}
            estilo={styles.headerBoton}
            tamano={24}
            color={Colors.text}
            etiqueta={t('Más opciones sobre {nombre}', { nombre })}
          />
        ) : null}
      />

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}
        refreshControl={<RefreshControl refreshing={recargando} onRefresh={recargar} tintColor={Colors.primary} colors={[Colors.primary]} />}
      >
        <View style={styles.perfil}>
          <AvatarUsuario usuario={u} tamano={104} />
          <Text style={styles.nombre}>{nombre}</Text>
          <View style={[styles.verificacion, u.isActive ? styles.verificado : styles.sinVerificar]}>
            <Ionicons
              name={u.isActive ? 'shield-checkmark' : 'shield-outline'}
              size={16}
              color={u.isActive ? Colors.primaryDark : Colors.textSecondary}
            />
            <Text style={[styles.verificacionTexto, { color: u.isActive ? Colors.primaryDark : Colors.textSecondary }]}>
              {u.isActive ? t('Título verificado') : t('Título sin verificar')}
            </Text>
          </View>
          {esPropio ? <Text style={styles.textoTenue}>{t('Así ven tu perfil los demás médicos.')}</Text> : null}
          {seguimiento ? (
            <View style={styles.seguimiento}>
              <TouchableOpacity
                onPress={() => abrirListaSeguimiento(u._id, 'seguidores')}
                accessibilityRole="link"
                accessibilityHint={t('Abre la lista de seguidores')}
                hitSlop={6}
              >
                <Text style={styles.contador}>{textoSeguidores(seguimiento.followersCount)}</Text>
              </TouchableOpacity>
              <Text style={styles.textoTenue} importantForAccessibility="no">·</Text>
              <TouchableOpacity
                onPress={() => abrirListaSeguimiento(u._id, 'siguiendo')}
                accessibilityRole="link"
                accessibilityHint={t('Abre la lista de médicos a los que sigue')}
                hitSlop={6}
              >
                <Text style={styles.contador}>{textoSeguidos(seguimiento.followingCount)}</Text>
              </TouchableOpacity>
              {!esPropio && seguimiento.followsYou ? <Text style={styles.chipTeSigue}>{t('Te sigue')}</Text> : null}
            </View>
          ) : null}
          {!esPropio && !bloqueado ? (
            <View style={styles.acciones}>
              {seguimiento ? <BotonSeguir perfil={u} estado={seguimiento} alCambiar={alSeguir} conMotivo /> : null}
              {u._id ? (
                <TouchableOpacity
                  style={styles.botonPrincipal}
                  onPress={() => abrirConversacion(u._id, u)}
                  accessibilityRole="button"
                  accessibilityHint={t('Abre la conversación con este médico')}
                >
                  <Ionicons name="chatbubble-outline" size={18} color={Colors.textLight} />
                  <Text style={styles.botonPrincipalTexto}>{t('Escribir')}</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          ) : null}
        </View>

        {bloqueado ? <BloqueadoPorMi usuarioId={u._id} nombre={nombre} alDesbloquear={recargar} /> : null}

        <View style={styles.tarjeta}>
          {especialidades.length > 0 ? (
            <View style={styles.chips} accessibilityLabel={t('Especialidades')}>
              {especialidades.map((c) => (
                <Text key={c} style={styles.chipEspecialidad}>{nombreEspecialidad(catalogo, c)}</Text>
              ))}
            </View>
          ) : null}
          {centro ? <Dato icono="medkit-outline" texto={centro} etiqueta={t('Centro de trabajo')} /> : null}
          {lugar ? <Dato icono="location-outline" texto={lugar} etiqueta={t('Ciudad')} /> : null}
          {idiomas.length > 0 ? <Dato icono="chatbubbles-outline" texto={idiomas.join(', ')} etiqueta={t('Idiomas')} /> : null}
          <Dato icono="star-outline" texto={medias.texto ? `${medias.texto} · ${textoReferencias(resumenRefs)}` : textoReferencias(resumenRefs)} />
          {u.createdAt ? <Text style={styles.textoPequeno}>{t('Miembro desde {fecha}', { fecha: fechaCorta(u.createdAt) })}</Text> : null}
        </View>

        {bio ? (
          <Seccion titulo={t('Sobre mí')}>
            <Text style={styles.bio}>{bio}</Text>
          </Seccion>
        ) : null}

        {fotos.length > 0 ? (
          <Seccion titulo={t('Fotos')}>
            <View style={styles.rejilla}>
              {fotos.map((url, i) => (
                <TouchableOpacity
                  key={url}
                  style={[styles.celda, { width: lado, height: lado }]}
                  onPress={() => setVisor({ url, n: i + 1 })}
                  activeOpacity={0.85}
                  accessibilityRole="imagebutton"
                  accessibilityLabel={t('Ver en grande la foto {n} de {nombre}', { n: i + 1, nombre })}
                >
                  <Image source={{ uri: miniatura(url, ladoPx, ladoPx) }} style={styles.miniatura} />
                </TouchableOpacity>
              ))}
            </View>
          </Seccion>
        ) : null}

        {alojamientos.length > 0 && !bloqueado ? (
          <Seccion titulo={t('Alojamientos')}>
            {alojamientos.map((a) => <TarjetaAlojamiento key={a._id} alojamiento={a} />)}
          </Seccion>
        ) : null}

        <Seccion titulo={t('Valoraciones')}>
          {medias.media !== null ? (
            <View style={styles.resumenValoraciones}>
              <MediaValoracion media={medias.media} texto={textoNumValoraciones(medias.puntuadas)} />
              {medias.papeles.map((p) => (
                <View key={p.papel} style={styles.papel}>
                  <Text style={styles.papelNombre}>{p.papel}</Text>
                  <Text style={styles.textoTenue}>{p.texto}</Text>
                </View>
              ))}
            </View>
          ) : null}
          {refs.estado === 'cargando' ? <ActivityIndicator color={Colors.primary} /> : null}
          {refs.estado === 'error' ? <Text style={styles.errorTexto}>{refs.mensaje}</Text> : null}
          {refs.estado === 'listo' && listaRefs.length === 0 ? (
            <Text style={styles.textoTenue}>{t('Todavía no ha recibido valoraciones.')}</Text>
          ) : null}
          {esPropio && listaRefs.length > 0 ? (
            <Text style={styles.textoTenue}>{t('Puedes responder una vez a cada valoración que recibes. Tu respuesta es pública.')}</Text>
          ) : null}
          {listaRefs.map((r) => (
            <TarjetaValoracion
              key={r._id}
              referencia={r}
              conAlojamiento
              nombreValorado={nombre}
              puedeResponder={puedeResponder(r, esPropio)}
              alResponder={alResponder}
            />
          ))}
        </Seccion>
      </ScrollView>

      <Visor foto={visor} total={fotos.length} nombre={nombre} cerrar={() => setVisor(null)} />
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
  perfil: {
    alignItems: 'center',
    gap: 8,
    paddingTop: 8,
  },
  nombre: {
    color: Colors.text,
    fontSize: 22,
    fontWeight: '700',
    textAlign: 'center',
    marginTop: 4,
  },
  verificacion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  verificado: { backgroundColor: 'rgba(139, 195, 74, 0.18)' },
  sinVerificar: { backgroundColor: Colors.surfaceGray },
  verificacionTexto: {
    fontSize: 13,
    fontWeight: '600',
  },
  acciones: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 10,
    marginTop: 4,
    paddingHorizontal: 16,
  },
  seguimiento: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  contador: {
    color: Colors.text,
    fontSize: 14,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
  chipTeSigue: {
    color: Colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: Colors.surfaceGray,
  },
  botonPrincipal: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 20,
    borderRadius: 22,
    backgroundColor: Colors.primaryDark,
    minHeight: Medidas.altoControlSm,
    justifyContent: 'center',
  },
  botonPrincipalTexto: {
    color: Colors.textLight,
    fontSize: 15,
    fontWeight: '600',
  },
  botonSecundario: {
    paddingHorizontal: 20,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: Colors.primaryDark,
    minHeight: Medidas.altoControlSm,
    justifyContent: 'center',
  },
  botonSecundarioTexto: {
    color: Colors.primaryDark,
    fontSize: 15,
    fontWeight: '600',
  },
  tarjeta: {
    padding: 16,
    borderRadius: 12,
    backgroundColor: Colors.surface,
    gap: 10,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chipEspecialidad: {
    color: Colors.text,
    fontSize: 13,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: 'rgba(139, 195, 74, 0.25)',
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
  seccion: {
    gap: 10,
  },
  seccionTitulo: {
    color: Colors.text,
    fontSize: 17,
    fontWeight: '700',
  },
  bio: {
    color: Colors.text,
    fontSize: 15,
    lineHeight: 22,
  },
  textoTenue: {
    color: Colors.textSecondary,
    fontSize: 14,
    lineHeight: 20,
  },
  textoPequeno: {
    color: Colors.textSecondary,
    fontSize: 12,
  },
  errorTexto: {
    color: Colors.error,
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
  alojamiento: {
    flexDirection: 'row',
    gap: 12,
    padding: 10,
    borderRadius: 12,
    backgroundColor: Colors.surface,
  },
  alojamientoFoto: {
    width: ANCHO_FOTO_ALOJAMIENTO,
    height: ANCHO_FOTO_ALOJAMIENTO,
    borderRadius: 10,
    backgroundColor: Colors.surfaceGray,
  },
  alojamientoSinFoto: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  alojamientoCuerpo: {
    flex: 1,
    gap: 4,
    justifyContent: 'center',
  },
  alojamientoFlecha: {
    alignSelf: 'center',
  },
  alojamientoTitulo: {
    color: Colors.text,
    fontSize: 15,
    fontWeight: '600',
  },
  resumenValoraciones: {
    gap: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: Colors.surface,
  },
  papel: {
    flexDirection: 'row',
    gap: 6,
  },
  papelNombre: {
    color: Colors.text,
    fontSize: 14,
    fontWeight: '600',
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
});

export default PublicProfileScreen;
