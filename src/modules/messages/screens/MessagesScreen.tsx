import { Ionicons } from '@expo/vector-icons';
import { useIsFocused } from '@react-navigation/native';
import { useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, type ListRenderItem, RefreshControl, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import AvatarUsuario from '../../../components/AvatarUsuario';
import Colors from '../../../constants/Colors';
import { useAuth } from '../../../context/AuthContext';
import { useChat, useSondeo } from '../../../context/ChatContext';
import { useAlBloquear } from '../../../hooks/useAlBloquear';
import { t } from '../../../i18n';
import { chatService } from '../../../services/chat';
import type { Conversacion, EventoLeido, Mensaje } from '../../../types';
import {
  conLeidoEnConversaciones, conMensajeEnConversaciones, etiquetaNoLeidos, horaConversacion, idDe, mensajeErrorChat,
  SONDEO_CON_CONEXION, SONDEO_SIN_CONEXION, textoGlobo, textoUltimoMensaje,
} from '../../../utils/chat';
import { sinUsuario } from '../../../utils/moderacion';
import { nombreCompleto } from '../../../utils/perfil';
import { EVENTOS_TIEMPO_REAL } from '../../../utils/tiempoReal';
import { abrirMedicos } from '../../doctors/navegacion';
import { Estado, MARGEN } from '../../events/components/comunes';
import { abrirConversacion } from '../navegacion';

// Pestaña Mensajes (F6.09, como /mensajes de la web F6.07): conversaciones con el último mensaje,
// la hora y los no leídos. Se mantiene al día con el socket (chat:mensaje sube la conversación;
// chat:leido quita el globo o marca «leído» mi último mensaje) y, como respaldo, se vuelve a pedir
// al entrar en la pestaña, en cada (re)conexión y cada 60 s (10 s sin conexión) mientras se ve.

type Carga = { datos: Conversacion[] | null; cargando: boolean; error: string | null };

const FilaConversacion = ({ conversacion }: { conversacion: Conversacion }) => {
  const { usuario, ultimoMensaje, noLeidos = 0 } = conversacion;
  const nombre = nombreCompleto(usuario) || t('Médico');
  const hora = horaConversacion(ultimoMensaje?.createdAt);
  const texto = textoUltimoMensaje(ultimoMensaje);
  const leido = Boolean(ultimoMensaje?.mio && ultimoMensaje.leido);
  const etiqueta = [
    nombre,
    texto,
    hora,
    ultimoMensaje?.mio ? (leido ? t('leído') : t('enviado')) : '',
    noLeidos > 0 ? etiquetaNoLeidos(noLeidos) : '',
  ].filter(Boolean).join(', ');
  return (
    <TouchableOpacity
      style={styles.fila}
      onPress={() => abrirConversacion(usuario._id, usuario)}
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      accessibilityHint={t('Abre la conversación')}
    >
      <AvatarUsuario usuario={usuario} tamano={50} />
      <View style={styles.filaTexto}>
        <View style={styles.filaArriba}>
          <Text style={[styles.nombre, noLeidos > 0 && styles.negrita]} numberOfLines={1}>{nombre}</Text>
          <Text style={[styles.hora, noLeidos > 0 && styles.horaNoLeido]}>{hora}</Text>
        </View>
        <View style={styles.filaAbajo}>
          {ultimoMensaje?.mio ? (
            <Ionicons
              name={leido ? 'checkmark-done' : 'checkmark'}
              size={16}
              color={leido ? Colors.primaryDark : Colors.textSecondary}
            />
          ) : null}
          {ultimoMensaje?.image && !ultimoMensaje.content ? <Ionicons name="image-outline" size={15} color={Colors.textSecondary} /> : null}
          <Text style={[styles.ultimo, noLeidos > 0 && styles.ultimoNoLeido]} numberOfLines={1}>{texto}</Text>
          {noLeidos > 0 ? (
            <View style={styles.globo}>
              <Text style={styles.globoTexto}>{textoGlobo(noLeidos)}</Text>
            </View>
          ) : null}
        </View>
      </View>
    </TouchableOpacity>
  );
};

const Separador = () => <View style={styles.separador} />;

const MessagesScreen = () => {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const yo = idDe(user);
  const { conectado, conexiones, escuchar, estaViendo } = useChat();
  const enFoco = useIsFocused();
  const [carga, setCarga] = useState<Carga>({ datos: null, cargando: true, error: null });
  const [refrescando, setRefrescando] = useState(false);
  const datosRef = useRef<Conversacion[] | null>(null);
  datosRef.current = carga.datos;
  const peticion = useRef(0);

  // Pide la lista entera (la API da las 100 más recientes). Si falla con datos ya pintados, se
  // conservan y el error solo se muestra si no hay nada.
  const recargar = useCallback(async () => {
    const n = ++peticion.current;
    try {
      const datos = await chatService.conversaciones();
      if (n === peticion.current) setCarga({ datos, cargando: false, error: null });
    } catch (e) {
      if (n === peticion.current) setCarga((c) => ({ ...c, cargando: false, error: mensajeErrorChat(e) }));
    }
  }, []);

  // Al entrar en la pestaña (también al volver de un hilo) y en cada (re)conexión del socket.
  useFocusEffect(useCallback(() => { recargar(); }, [recargar]));
  const conexionInicial = useRef(conexiones);
  useEffect(() => {
    if (conexiones !== conexionInicial.current) recargar();
  }, [conexiones, recargar]);
  useSondeo(recargar, enFoco ? (conectado ? SONDEO_CON_CONEXION : SONDEO_SIN_CONEXION) : null);

  // Mensaje enviado o recibido (de cualquier conversación): sube la conversación con su último
  // mensaje. Si es de alguien que aún no está en la lista, se pide la lista otra vez.
  useEffect(() => escuchar<Mensaje>(EVENTOS_TIEMPO_REAL.mensaje, (m) => {
    const mio = idDe(m.sender) === yo;
    const otro = mio ? idDe(m.receiver) : idDe(m.sender);
    if (!datosRef.current?.some((c) => idDe(c.usuario) === otro)) {
      recargar();
      return;
    }
    const viendo = !mio && estaViendo(otro);
    setCarga((c) => ({ ...c, datos: conMensajeEnConversaciones(c.datos, m, yo, { viendo }) ?? c.datos }));
  }), [escuchar, estaViendo, recargar, yo]);
  useEffect(() => escuchar<EventoLeido>(EVENTOS_TIEMPO_REAL.leido, (e) => {
    setCarga((c) => ({ ...c, datos: conLeidoEnConversaciones(c.datos, e, yo) }));
  }), [escuchar, yo]);

  // Al bloquear a alguien (F7.09) su conversación desaparece al momento (la API ya no la devuelve).
  useAlBloquear((usuarioId) => {
    setCarga((c) => (c.datos ? { ...c, datos: sinUsuario(c.datos, usuarioId) } : c));
  });

  const tirar = useCallback(async () => {
    setRefrescando(true);
    await recargar();
    setRefrescando(false);
  }, [recargar]);

  const renderItem: ListRenderItem<Conversacion> = useCallback(({ item }) => <FilaConversacion conversacion={item} />, []);

  let vacio: React.ReactElement;
  if (carga.cargando && !carga.datos) {
    vacio = <Estado icono="chatbubbles-outline" titulo={t('Cargando conversaciones…')} cargando />;
  } else if (carga.error && !carga.datos) {
    vacio = <Estado icono="cloud-offline-outline" titulo={t('No se pudieron cargar tus mensajes')} texto={carga.error} accion={{ texto: t('Reintentar'), onPress: recargar }} />;
  } else {
    vacio = (
      <Estado
        icono="chatbubbles-outline"
        titulo={t('Aún no tienes conversaciones')}
        texto={t('Escribe a un médico desde su perfil, o al anfitrión de un alojamiento que te interese.')}
        accion={{ texto: t('Buscar médicos'), onPress: () => abrirMedicos() }}
      />
    );
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <Text style={styles.headerTitle} accessibilityRole="header">{t('Mensajes')}</Text>
        {!conectado && carga.datos ? <Text style={styles.sinConexion}>{t('Conectando…')}</Text> : null}
      </View>
      <FlatList
        data={carga.datos ?? []}
        keyExtractor={(c) => c.usuario._id}
        renderItem={renderItem}
        ListEmptyComponent={vacio}
        ItemSeparatorComponent={Separador}
        contentContainerStyle={styles.contenido}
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: MARGEN,
    paddingTop: 12,
    paddingBottom: 8,
  },
  headerTitle: {
    color: Colors.text,
    fontSize: 26,
    fontWeight: '700',
  },
  sinConexion: {
    color: Colors.textSecondary,
    fontSize: 13,
  },
  contenido: {
    flexGrow: 1,
    paddingBottom: 16,
  },
  fila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: MARGEN,
    paddingVertical: 12,
  },
  filaTexto: {
    flex: 1,
    gap: 4,
  },
  filaArriba: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  filaAbajo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  nombre: {
    flex: 1,
    color: Colors.text,
    fontSize: 16,
    fontWeight: '600',
  },
  negrita: {
    fontWeight: '800',
  },
  hora: {
    color: Colors.textSecondary,
    fontSize: 12,
  },
  horaNoLeido: {
    color: Colors.primaryDark,
    fontWeight: '700',
  },
  ultimo: {
    flex: 1,
    color: Colors.textSecondary,
    fontSize: 14,
  },
  ultimoNoLeido: {
    color: Colors.text,
    fontWeight: '600',
  },
  globo: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primaryDark,
  },
  globoTexto: {
    color: Colors.textLight,
    fontSize: 12,
    fontWeight: '700',
  },
  separador: {
    height: StyleSheet.hairlineWidth,
    marginLeft: MARGEN + 50 + 12,
    backgroundColor: Colors.divider,
  },
});

export default MessagesScreen;
