import { Ionicons } from '@expo/vector-icons';
import { useIsFocused } from '@react-navigation/native';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, type ListRenderItem, PixelRatio, Platform, Pressable, StyleSheet, Text,
  TextInput, TouchableOpacity, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import AvatarUsuario from '../../../components/AvatarUsuario';
import { BloqueadoPorMi, MenuModeracion, useModeracion } from '../../../components/moderacion/Moderacion';
import ProgresoSubida from '../../../components/ProgresoSubida';
import VisorFotos from '../../../components/VisorFotos';
import Colors from '../../../constants/Colors';
import { Medidas } from '../../../constants/Medidas';
import { useAuth } from '../../../context/AuthContext';
import { useChat, useSondeo } from '../../../context/ChatContext';
import { useSubidaImagen } from '../../../hooks/useSubidaImagen';
import { t } from '../../../i18n';
import { chatService } from '../../../services/chat';
import { ErrorApi } from '../../../services/errores';
import type { ArchivoLocal } from '../../../services/peticion';
import { perfilesService } from '../../../services/perfiles';
import type { EventoLeido, Mensaje, UsuarioPublico } from '../../../types';
import {
  conLeido, esDelHilo, esIdUsuario, hayMasAnteriores, horaMensaje, idDe, MAX_MENSAJE, mensajeErrorChat, SONDEO_CON_CONEXION,
  SONDEO_SIN_CONEXION, sinLeerDe, textoContador, unirMensajes, validarMensaje,
} from '../../../utils/chat';
import { miniatura } from '../../../utils/galeria';
import { esCuentaBorrada, textoChatCuentaBorrada } from '../../../utils/legal';
import { esUrl, nombreCompleto } from '../../../utils/perfil';
import { textoBloqueado } from '../../../utils/moderacion';
import { EVENTOS_TIEMPO_REAL } from '../../../utils/tiempoReal';
import { tomarUsuarioVisto } from '../navegacion';

// Conversación con un médico (F6.09, como el `Hilo` de /mensajes/:id en la web F6.07). Ruta
// `app/mensajes/[id].tsx`; deep link doctorlodgment://mensajes/<id> (lo abrirá también el push de
// chat, F6.10).
//   - FlatList invertida: los 30 últimos al abrir y, al llegar arriba, los anteriores (`before` =
//     _id del primero; no hay más si llegan menos de 30).
//   - En vivo con el socket (chat:mensaje fusionado por _id, chat:leido para «Leído») y, como
//     respaldo, se piden los últimos al (re)conectar y cada 60 s (10 s sin conexión).
//   - Se marca como leída (POST /chat/:id/read) al abrirla y cada vez que llega algo suyo, solo con
//     la pantalla delante y la app en primer plano.
//   - Texto (máx. 2000, contador desde 1800) y/o una imagen (selector de F0.13, perfil «chat»,
//     con progreso y cancelar). Las imágenes se ven en grande al tocarlas.
//   - Bloquear y denunciar (F7.09): «…» en la cabecera (bloquear o denunciar el perfil) y pulsación larga
//     en un mensaje recibido (denunciarlo). Tras bloquear se sale del hilo (la conversación ya no sale en
//     la lista). Con alguien a quien bloqueé el hilo da 404: se ofrece «Desbloquear».

const ANCHO_IMAGEN = 220;

const volver = () => {
  // Abierta por deep link o push no hay pantalla anterior.
  if (router.canGoBack()) router.back();
  else router.replace('/messages');
};

type Hilo = { mensajes: Mensaje[] | null; error: string | null; noDisponible: boolean; hayMas: boolean };

const Burbuja = ({ mensaje: m, mio, nombreOtro, alAbrirImagen, alDenunciar }: {
  mensaje: Mensaje;
  mio: boolean;
  nombreOtro: string;
  alAbrirImagen: (url: string) => void;
  // Solo en los recibidos (F7.09): pulsación larga → hoja con «Denunciar este mensaje».
  alDenunciar?: (m: Mensaje) => void;
}) => {
  const hora = horaMensaje(m.createdAt);
  const imagen = esUrl(m.image) ? m.image : null;
  const estado = mio ? (m.readAt ? t('Leído') : t('Enviado')) : '';
  return (
    <Pressable
      style={[styles.burbuja, mio ? styles.burbujaMia : styles.burbujaSuya]}
      onLongPress={alDenunciar ? () => alDenunciar(m) : undefined}
      delayLongPress={400}
      accessible={!imagen}
      accessibilityLabel={!imagen ? [mio ? t('Tú') : nombreOtro, m.content, hora, estado].filter(Boolean).join(', ') : undefined}
      accessibilityHint={alDenunciar && !imagen ? t('Mantén pulsado para denunciar este mensaje') : undefined}
      accessibilityActions={alDenunciar ? [{ name: 'longpress', label: t('Denunciar este mensaje') }] : undefined}
      onAccessibilityAction={alDenunciar ? () => alDenunciar(m) : undefined}
    >
      {imagen ? (
        <Pressable
          onPress={() => alAbrirImagen(imagen)}
          accessibilityRole="imagebutton"
          accessibilityLabel={mio ? t('Ver en grande la imagen que enviaste') : t('Ver en grande la imagen de {nombre}', { nombre: nombreOtro })}
        >
          <Image
            source={{ uri: miniatura(imagen, PixelRatio.getPixelSizeForLayoutSize(ANCHO_IMAGEN), PixelRatio.getPixelSizeForLayoutSize(ANCHO_IMAGEN)) }}
            style={styles.imagen}
            contentFit="cover"
            transition={150}
            cachePolicy="memory-disk"
            recyclingKey={imagen}
          />
        </Pressable>
      ) : null}
      {m.content ? <Text style={[styles.textoBurbuja, mio && styles.textoMio]} selectable>{m.content}</Text> : null}
      <View style={styles.pieBurbuja}>
        <Text style={[styles.horaBurbuja, mio && styles.horaMia]}>{hora}</Text>
        {mio ? (
          <Ionicons
            name={m.readAt ? 'checkmark-done' : 'checkmark'}
            size={15}
            color={m.readAt ? Colors.secondary : Colors.secondaryLight}
            accessibilityLabel={estado}
          />
        ) : null}
      </View>
    </Pressable>
  );
};

const ConversationScreen = () => {
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = (Array.isArray(params.id) ? params.id[0] : params.id) ?? '';
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const yo = idDe(user);
  const { conectado, conexiones, escuchar, refrescarNoLeidos, fijarConversacionVisible, appActiva } = useChat();
  const enFoco = useIsFocused();
  const visible = enFoco && appActiva;
  const visibleRef = useRef(visible);
  visibleRef.current = visible;

  const [otro, setOtro] = useState<UsuarioPublico | null>(() => tomarUsuarioVisto(id));
  // F7.09: lo he bloqueado yo (GET /profiles/:id → bloqueo.blocked); el hilo da 404 mientras dure.
  const [bloqueadoPorMi, setBloqueadoPorMi] = useState(false);
  const [intentoPerfil, setIntentoPerfil] = useState(0);
  const moderacion = useModeracion();
  const [hilo, setHilo] = useState<Hilo>({ mensajes: null, error: null, noDisponible: !esIdUsuario(id), hayMas: false });
  const [anteriores, setAnteriores] = useState<{ cargando: boolean; error: string | null }>({ cargando: false, error: null });
  const [texto, setTexto] = useState('');
  const [adjunto, setAdjunto] = useState<ArchivoLocal | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null);
  const [visor, setVisor] = useState<number | null>(null);
  const imagen = useSubidaImagen('chat', mensajeErrorChat);
  const lista = useRef<FlatList<Mensaje>>(null);
  const hiloRef = useRef(hilo);
  hiloRef.current = hilo;
  const cargado = useRef(false); // ya llegó el primer tramo
  const pidiendoAnteriores = useRef(false);
  const nombreOtro = otro ? nombreCompleto(otro) || t('Médico') : t('tu contacto');
  const valido = esIdUsuario(id);
  // F8.04: la otra persona borró su cuenta (llega así desde la lista de conversaciones). El hilo se
  // lee, pero no tiene perfil (404) ni se le puede escribir, denunciar o bloquear.
  const borrada = esCuentaBorrada(otro);

  // El hilo abierto (para el globo de la pestaña y, en F6.10, para no avisar por push de él).
  useEffect(() => {
    fijarConversacionVisible(visible && valido ? id : null);
    return () => fijarConversacionVisible(null);
  }, [visible, valido, id, fijarConversacionVisible]);

  // Datos del interlocutor (cabecera). 400/404 = no existe o fuera del ámbito demo.
  useEffect(() => {
    if (!valido || borrada) return undefined;
    const control = new AbortController();
    perfilesService.ver(id, control.signal).then(
      (p) => {
        setOtro(p.usuario);
        setBloqueadoPorMi(Boolean(p.bloqueo?.blocked));
      },
      (e) => {
        if (e instanceof ErrorApi && (e.status === 404 || e.status === 400)) setHilo((h) => ({ ...h, noDisponible: true }));
      },
    );
    return () => control.abort();
  }, [id, valido, borrada, intentoPerfil]);

  // Bloquear desde la cabecera o con «Bloquear también» al denunciar un mensaje: se sale del hilo
  // (la lista ya la quita con el aviso de bloqueo) y se explica dónde deshacerlo.
  const alBloquear = useCallback(() => {
    volver();
    Alert.alert(t('Usuario bloqueado'), textoBloqueado(nombreCompleto(otro) || t('este usuario')));
  }, [otro]);

  const abrirModeracion = moderacion.abrir;
  const denunciarMensaje = useCallback((m: Mensaje) => {
    abrirModeracion({ tipo: 'message', id: m._id, responsable: otro ?? id, nombreResponsable: nombreOtro, alBloquear });
  }, [abrirModeracion, otro, id, nombreOtro, alBloquear]);

  // Últimos mensajes (al abrir, al reconectar y en el sondeo), fusionados por _id con lo que ya hay.
  const cargarUltimos = useCallback(async (signal?: AbortSignal) => {
    if (!valido) return;
    try {
      const ultimos = await chatService.mensajes(id, {}, signal);
      const primera = !cargado.current;
      cargado.current = true;
      setHilo((h) => ({
        ...h,
        mensajes: unirMensajes(h.mensajes ?? [], ultimos),
        error: null,
        hayMas: primera ? hayMasAnteriores(ultimos) : h.hayMas,
      }));
    } catch (e) {
      if (e instanceof ErrorApi && e.cancelada) return;
      const noDisponible = e instanceof ErrorApi && (e.status === 404 || e.status === 400);
      setHilo((h) => ({ ...h, error: mensajeErrorChat(e), noDisponible: h.noDisponible || noDisponible }));
    }
  }, [id, valido]);

  useEffect(() => {
    const control = new AbortController();
    cargarUltimos(control.signal);
    return () => control.abort();
  }, [cargarUltimos]);

  // Tras desbloquear (F7.09): vuelve el historial (se piden de nuevo el perfil y el hilo).
  const alDesbloquear = useCallback(() => {
    setBloqueadoPorMi(false);
    cargado.current = false;
    setHilo({ mensajes: null, error: null, noDisponible: false, hayMas: false });
    setIntentoPerfil((n) => n + 1);
    cargarUltimos();
  }, [cargarUltimos]);
  useSondeo(cargarUltimos, enFoco ? (conectado ? SONDEO_CON_CONEXION : SONDEO_SIN_CONEXION) : null);
  const conexionInicial = useRef(conexiones);
  useEffect(() => {
    if (conexiones !== conexionInicial.current) cargarUltimos();
  }, [conexiones, cargarUltimos]);

  // En vivo: mensajes de esta conversación (también los míos desde otro dispositivo) y «leído».
  useEffect(() => escuchar<Mensaje>(EVENTOS_TIEMPO_REAL.mensaje, (m) => {
    if (!esDelHilo(m, yo, id)) return;
    setHilo((h) => ({ ...h, mensajes: unirMensajes(h.mensajes ?? [], [m]) }));
  }), [escuchar, yo, id]);
  useEffect(() => escuchar<EventoLeido>(EVENTOS_TIEMPO_REAL.leido, (e) => {
    const lector = idDe(e.lector);
    const de = idDe(e.otro);
    if ((lector === id && de === yo) || (lector === yo && de === id)) {
      setHilo((h) => ({ ...h, mensajes: conLeido(h.mensajes, e) }));
    }
  }), [escuchar, yo, id]);

  // Marcar como leída: al abrirla y cada vez que haya algo suyo sin leer, solo si se ve.
  const marcando = useRef(false);
  const repetir = useRef(false);
  const abierta = useRef(false);
  const marcar = useCallback(async () => {
    if (!visibleRef.current) return;
    if (marcando.current) {
      repetir.current = true;
      return;
    }
    marcando.current = true;
    try {
      const r = await chatService.marcarLeida(id);
      abierta.current = true;
      setHilo((h) => ({ ...h, mensajes: conLeido(h.mensajes, { lector: yo, otro: id, readAt: r?.readAt }) }));
      if (r?.leidos) refrescarNoLeidos();
    } catch {
      // Se vuelve a intentar con el próximo mensaje o al volver a la pantalla.
    } finally {
      marcando.current = false;
      if (repetir.current) {
        repetir.current = false;
        if (sinLeerDe(hiloRef.current.mensajes, id)) marcar();
      }
    }
  }, [id, yo, refrescarNoLeidos]);

  useEffect(() => {
    if (!visible || !cargado.current || !hilo.mensajes || hilo.noDisponible) return;
    if (!abierta.current || sinLeerDe(hilo.mensajes, id)) marcar();
  }, [visible, hilo.mensajes, hilo.noDisponible, id, marcar]);

  // Mensajes anteriores: al llegar arriba (final de la lista invertida) o con el botón.
  const cargarAnteriores = useCallback(async () => {
    const h = hiloRef.current;
    if (pidiendoAnteriores.current || !h.hayMas || !h.mensajes?.length) return;
    pidiendoAnteriores.current = true;
    setAnteriores({ cargando: true, error: null });
    try {
      const previos = await chatService.mensajes(id, { before: idDe(h.mensajes[0]) });
      setHilo((x) => ({ ...x, mensajes: unirMensajes(x.mensajes ?? [], previos), hayMas: hayMasAnteriores(previos) }));
      setAnteriores({ cargando: false, error: null });
    } catch (e) {
      setAnteriores({ cargando: false, error: mensajeErrorChat(e) });
    } finally {
      pidiendoAnteriores.current = false;
    }
  }, [id]);

  const elegirImagen = async () => {
    setErrorEnvio(null);
    const archivo = await imagen.seleccionar();
    if (archivo) setAdjunto(archivo);
  };

  const enviar = async () => {
    if (enviando || imagen.ocupado) return;
    const fallo = validarMensaje(texto, Boolean(adjunto));
    if (fallo) {
      setErrorEnvio(fallo);
      return;
    }
    setErrorEnvio(null);
    const contenido = texto.trim();
    setEnviando(true);
    let nuevo: Mensaje | null = null;
    try {
      if (adjunto) {
        // Errores (formato, tamaño, 404…) en imagen.error, debajo de la vista previa.
        nuevo = await imagen.subir(adjunto, (a, opciones) => chatService.enviar(id, contenido, a, opciones));
      } else {
        nuevo = await chatService.enviar(id, contenido);
      }
    } catch (e) {
      setErrorEnvio(mensajeErrorChat(e));
    } finally {
      setEnviando(false);
    }
    if (!nuevo) return;
    const enviado = nuevo;
    setHilo((h) => ({ ...h, mensajes: unirMensajes(h.mensajes ?? [], [enviado]) }));
    setTexto('');
    setAdjunto(null);
    lista.current?.scrollToOffset({ offset: 0, animated: true });
  };

  const mensajes = hilo.mensajes;
  // Lista invertida: el más reciente primero (abajo en pantalla).
  const invertidos = useMemo(() => (mensajes ? [...mensajes].reverse() : []), [mensajes]);
  const fotos = useMemo(() => (mensajes ?? []).map((m) => m.image).filter((u): u is string => esUrl(u)), [mensajes]);
  const abrirImagen = useCallback((url: string) => setVisor(Math.max(0, fotos.indexOf(url))), [fotos]);

  const renderItem: ListRenderItem<Mensaje> = useCallback(({ item }) => {
    const mio = idDe(item.sender) === yo;
    return (
      <Burbuja
        mensaje={item}
        mio={mio}
        nombreOtro={nombreOtro}
        alAbrirImagen={abrirImagen}
        alDenunciar={mio ? undefined : denunciarMensaje}
      />
    );
  }, [yo, nombreOtro, abrirImagen, denunciarMensaje]);

  // Arriba de todo (pie de la lista invertida): cargando, error o botón de anteriores.
  let tope: React.ReactElement | null = null;
  if (anteriores.cargando) {
    tope = <ActivityIndicator style={styles.tope} color={Colors.primary} />;
  } else if (anteriores.error) {
    tope = (
      <View style={styles.tope}>
        <Text style={styles.error}>{anteriores.error}</Text>
        <TouchableOpacity style={styles.botonTope} onPress={cargarAnteriores} accessibilityRole="button">
          <Text style={styles.botonTopeTexto}>{t('Reintentar')}</Text>
        </TouchableOpacity>
      </View>
    );
  } else if (hilo.hayMas) {
    tope = (
      <TouchableOpacity style={[styles.tope, styles.botonTope]} onPress={cargarAnteriores} accessibilityRole="button">
        <Text style={styles.botonTopeTexto}>{t('Cargar mensajes anteriores')}</Text>
      </TouchableOpacity>
    );
  } else if (mensajes && mensajes.length > 0) {
    tope = <Text style={[styles.tope, styles.tenue]}>{t('Inicio de la conversación')}</Text>;
  }

  const contador = textoContador(texto);
  const ocupado = enviando || imagen.ocupado;
  const puedeEnviar = !ocupado && (texto.trim().length > 0 || Boolean(adjunto));

  let cuerpo: React.ReactElement;
  if (hilo.noDisponible && bloqueadoPorMi) {
    cuerpo = (
      <View style={styles.centro}>
        <BloqueadoPorMi usuarioId={id} nombre={nombreOtro} alDesbloquear={alDesbloquear} estilo={styles.bloqueado} />
      </View>
    );
  } else if (hilo.noDisponible) {
    cuerpo = (
      <View style={styles.centro}>
        <Ionicons name="person-remove-outline" size={48} color={Colors.accent} />
        <Text style={styles.centroTitulo}>{t('Conversación no disponible')}</Text>
        <Text style={styles.centroTexto}>{t('Este usuario no existe o ya no está disponible.')}</Text>
      </View>
    );
  } else if (!mensajes) {
    cuerpo = hilo.error ? (
      <View style={styles.centro}>
        <Ionicons name="cloud-offline-outline" size={48} color={Colors.accent} />
        <Text style={styles.centroTitulo}>{t('No se pudieron cargar los mensajes')}</Text>
        <Text style={styles.centroTexto}>{hilo.error}</Text>
        <TouchableOpacity style={styles.botonTope} onPress={() => cargarUltimos()} accessibilityRole="button">
          <Text style={styles.botonTopeTexto}>{t('Reintentar')}</Text>
        </TouchableOpacity>
      </View>
    ) : (
      <View style={styles.centro}><ActivityIndicator size="large" color={Colors.primary} /></View>
    );
  } else if (mensajes.length === 0) {
    // Fuera de la FlatList: en una lista invertida el componente vacío sale del revés.
    cuerpo = (
      <View style={styles.centro}>
        <Ionicons name="chatbubbles-outline" size={48} color={Colors.accent} />
        <Text style={styles.centroTitulo}>{t('Aún no os habéis escrito')}</Text>
        <Text style={styles.centroTexto}>{t('Saluda a {nombre}.', { nombre: nombreOtro })}</Text>
      </View>
    );
  } else {
    cuerpo = (
      <FlatList
        ref={lista}
        style={styles.flex}
        data={invertidos}
        inverted
        keyExtractor={(m) => m._id}
        renderItem={renderItem}
        ListFooterComponent={tope}
        onEndReached={() => { if (!anteriores.error) cargarAnteriores(); }}
        onEndReachedThreshold={0.3}
        contentContainerStyle={styles.contenido}
        keyboardShouldPersistTaps="handled"
        maintainVisibleContentPosition={{ minIndexForVisible: 0, autoscrollToTopThreshold: 80 }}
      />
    );
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerBoton} onPress={volver} accessibilityRole="button" accessibilityLabel={t('Volver a Mensajes')}>
          <Ionicons name="arrow-back" size={24} color={Colors.text} />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.headerPersona}
          onPress={() => router.push({ pathname: '/medico/[id]', params: { id } })}
          disabled={!valido || hilo.noDisponible || borrada}
          accessibilityRole="link"
          accessibilityLabel={otro ? t('Conversación con {nombre}', { nombre: nombreOtro }) : t('Conversación')}
          accessibilityHint={borrada ? undefined : t('Abre su perfil')}
        >
          {otro ? <AvatarUsuario usuario={otro} tamano={38} /> : null}
          <View style={styles.flex}>
            <Text style={styles.headerTitulo} numberOfLines={1} accessibilityRole="header">{otro ? nombreOtro : t('Conversación')}</Text>
            {!conectado && !hilo.noDisponible ? <Text style={styles.headerSub}>{t('Conectando…')}</Text> : null}
          </View>
        </TouchableOpacity>
        {otro && valido && !borrada ? (
          <MenuModeracion
            tipo="user"
            id={id}
            responsable={otro}
            nombreResponsable={nombreOtro}
            conBloquear
            bloqueado={bloqueadoPorMi}
            alBloquear={alBloquear}
            estilo={styles.headerBoton}
            tamano={24}
            color={Colors.text}
            etiqueta={t('Más opciones sobre {nombre}', { nombre: nombreOtro })}
          />
        ) : null}
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {cuerpo}
        {borrada && !hilo.noDisponible ? (
          <View style={[styles.cuentaBorrada, { paddingBottom: insets.bottom + 12 }]} accessibilityRole="text" testID="chat-cuenta-borrada">
            <Ionicons name="person-remove-outline" size={20} color={Colors.textSecondary} />
            <Text style={styles.cuentaBorradaTexto}>{textoChatCuentaBorrada()}</Text>
          </View>
        ) : null}
        {!hilo.noDisponible && valido && !borrada ? (
          <View style={[styles.formulario, { paddingBottom: insets.bottom + 8 }]}>
            {hilo.error && mensajes ? <Text style={styles.error} accessibilityRole="alert">{hilo.error}</Text> : null}
            {errorEnvio ? <Text style={styles.error} accessibilityRole="alert">{errorEnvio}</Text> : null}
            <ProgresoSubida {...imagen} limpiarError={imagen.limpiarError} />
            {adjunto ? (
              <View style={styles.adjunto}>
                <Image source={{ uri: adjunto.uri }} style={styles.adjuntoImagen} contentFit="cover" accessibilityIgnoresInvertColors />
                <Text style={styles.adjuntoTexto} numberOfLines={1}>{t('Imagen adjunta')}</Text>
                <TouchableOpacity
                  onPress={() => { setAdjunto(null); imagen.limpiarError(); }}
                  disabled={ocupado}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={t('Quitar la imagen')}
                >
                  <Ionicons name="close-circle" size={24} color={Colors.textSecondary} />
                </TouchableOpacity>
              </View>
            ) : null}
            {contador ? <Text style={[styles.contador, texto.length >= MAX_MENSAJE && styles.contadorLimite]}>{contador}</Text> : null}
            <View style={styles.filaFormulario}>
              <TouchableOpacity
                style={styles.botonAdjuntar}
                onPress={elegirImagen}
                disabled={ocupado}
                accessibilityRole="button"
                accessibilityLabel={adjunto ? t('Cambiar la imagen adjunta') : t('Adjuntar una imagen')}
              >
                <Ionicons name="image-outline" size={24} color={ocupado ? Colors.accent : Colors.primaryDark} />
              </TouchableOpacity>
              <TextInput
                style={styles.entrada}
                value={texto}
                onChangeText={(valor) => {
                  setTexto(valor);
                  if (errorEnvio) setErrorEnvio(null);
                }}
                placeholder={t('Escribe un mensaje…')}
                placeholderTextColor={Colors.textSecondary}
                multiline
                maxLength={MAX_MENSAJE}
                editable={!ocupado}
                accessibilityLabel={t('Mensaje')}
              />
              <TouchableOpacity
                style={[styles.enviar, !puedeEnviar && styles.enviarApagado]}
                onPress={enviar}
                disabled={!puedeEnviar}
                accessibilityRole="button"
                accessibilityLabel={t('Enviar')}
                accessibilityState={{ disabled: !puedeEnviar, busy: ocupado }}
              >
                {enviando && !adjunto ? <ActivityIndicator color={Colors.textLight} /> : <Ionicons name="send" size={20} color={Colors.textLight} />}
              </TouchableOpacity>
            </View>
          </View>
        ) : null}
      </KeyboardAvoidingView>

      <VisorFotos fotos={fotos} inicio={visor} titulo={t('Conversación con {nombre}', { nombre: nombreOtro })} cerrar={() => setVisor(null)} />
      {moderacion.elementos}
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
    backgroundColor: Colors.background,
    gap: 4,
  },
  headerBoton: {
    width: Medidas.botonIcono,
    height: Medidas.botonIcono,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bloqueado: {
    alignSelf: 'stretch',
  },
  headerPersona: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 44,
  },
  headerTitulo: {
    color: Colors.text,
    fontSize: 17,
    fontWeight: '700',
  },
  headerSub: {
    color: Colors.textSecondary,
    fontSize: 12,
  },
  contenido: {
    paddingHorizontal: 12,
    paddingVertical: 12,
    gap: 6,
  },
  burbuja: {
    maxWidth: '82%',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 4,
  },
  burbujaMia: {
    alignSelf: 'flex-end',
    backgroundColor: Colors.primaryLight,
    borderBottomRightRadius: 4,
  },
  burbujaSuya: {
    alignSelf: 'flex-start',
    backgroundColor: Colors.background,
    borderBottomLeftRadius: 4,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.divider,
  },
  imagen: {
    width: ANCHO_IMAGEN,
    height: ANCHO_IMAGEN,
    borderRadius: 10,
    backgroundColor: Colors.surfaceGray,
  },
  textoBurbuja: {
    color: Colors.text,
    fontSize: 15,
    lineHeight: 21,
  },
  textoMio: {
    color: Colors.secondary,
  },
  pieBurbuja: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
  },
  horaBurbuja: {
    color: Colors.textSecondary,
    fontSize: 11,
  },
  horaMia: {
    color: Colors.secondaryLight,
  },
  tope: {
    alignSelf: 'center',
    alignItems: 'center',
    marginVertical: 8,
    gap: 6,
  },
  botonTope: {
    paddingHorizontal: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.primaryDark,
    backgroundColor: Colors.background,
    minHeight: Medidas.altoControlSm,
    justifyContent: 'center',
  },
  botonTopeTexto: {
    color: Colors.primaryDark,
    fontSize: 14,
    fontWeight: '600',
  },
  tenue: {
    color: Colors.textSecondary,
    fontSize: 13,
  },
  centro: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 10,
  },
  centroTitulo: {
    color: Colors.text,
    fontSize: 17,
    fontWeight: '700',
    textAlign: 'center',
  },
  centroTexto: {
    color: Colors.textSecondary,
    fontSize: 14,
    textAlign: 'center',
  },
  cuentaBorrada: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.divider,
    backgroundColor: Colors.background,
  },
  cuentaBorradaTexto: {
    flex: 1,
    fontSize: 14,
    color: Colors.textSecondary,
  },
  formulario: {
    paddingHorizontal: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: Colors.divider,
    backgroundColor: Colors.background,
    gap: 6,
  },
  filaFormulario: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 6,
  },
  botonAdjuntar: {
    width: Medidas.botonIcono,
    height: Medidas.botonIcono,
    alignItems: 'center',
    justifyContent: 'center',
  },
  entrada: {
    flex: 1,
    minHeight: Medidas.altoControlSm,
    maxHeight: 130,
    paddingHorizontal: 14,
    paddingTop: 11,
    paddingBottom: 11,
    borderRadius: Medidas.altoControlSm / 2,
    backgroundColor: Colors.surfaceGray,
    color: Colors.text,
    fontSize: 15,
  },
  enviar: {
    width: Medidas.botonIcono,
    height: Medidas.botonIcono,
    borderRadius: Medidas.botonIcono / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primaryDark,
  },
  enviarApagado: {
    backgroundColor: Colors.accent,
  },
  adjunto: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 6,
    borderRadius: 12,
    backgroundColor: Colors.surface,
  },
  adjuntoImagen: {
    width: 48,
    height: 48,
    borderRadius: 8,
  },
  adjuntoTexto: {
    flex: 1,
    color: Colors.text,
    fontSize: 14,
  },
  contador: {
    alignSelf: 'flex-end',
    color: Colors.textSecondary,
    fontSize: 12,
  },
  contadorLimite: {
    color: Colors.error,
    fontWeight: '700',
  },
  error: {
    color: Colors.error,
    fontSize: 13,
  },
});

export default ConversationScreen;
