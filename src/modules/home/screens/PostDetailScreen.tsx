import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, type ListRenderItem, Pressable, StyleSheet, Text,
  TextInput, TouchableOpacity, useWindowDimensions, View,
  type TextInputInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AvatarUsuario from '../../../components/AvatarUsuario';
import { MenuModeracion } from '../../../components/moderacion/Moderacion';
import TarjetaPublicacion from '../../../components/publicaciones/TarjetaPublicacion';
import VisorFotos from '../../../components/VisorFotos';
import Colors from '../../../constants/Colors';
import { Medidas } from '../../../constants/Medidas';
import { useAuth } from '../../../context/AuthContext';
import { useAlBloquear } from '../../../hooks/useAlBloquear';
import { useComentarios } from '../../../hooks/useComentarios';
import { useEspecialidades } from '../../../hooks/useEspecialidades';
import { publicacionesService } from '../../../services/publicaciones';
import { t } from '../../../i18n';
import type { Comentario, Publicacion } from '../../../types';
import { idDe, textoBloqueado } from '../../../utils/moderacion';
import { nombreCompleto } from '../../../utils/perfil';
import {
  conComentarios, fechaPublicacion, MAX_TEXTO_COMENTARIO, mensajeErrorBorrarComentario, mensajeErrorComentar,
  mensajeErrorPublicacion, motivoSinInteractuar, textoQuedanComentario, validarComentario,
} from '../../../utils/publicaciones';
import { BotonSecundario, Estado, MARGEN } from '../../events/components/comunes';
import { rutaEvento } from '../../events/navegacion';
import { abrirGrupo } from '../../groups/navegacion';
import { avisarCambioPublicacion, avisarPublicacionQuitada, tomarPublicacionVista } from '../navegacion';

// Detalle de una publicación con sus comentarios (F5.11 sobre F5.03, como /publicaciones/:id y el
// panel `Comentarios` de la web F5.07). Ruta `app/publicacion/[id].tsx`.
//   - Arriba, la tarjeta (con «me gusta»); si se abre desde el feed se pinta al momento con lo que
//     ya se veía y se recarga con GET /posts/:id.
//   - Comentarios de 20 en 20, los últimos primero, con «Ver comentarios anteriores».
//   - Abajo, el formulario (1-1000 caracteres; sin email o título verificados, el motivo).
//   - Borrar con confirmación solo los que la API marca con `canDelete` (los míos, los de mis
//     publicaciones o, si soy administrador, todos).
//   - Los cambios (me gusta, número de comentarios) y el 404 se avisan al feed para cuando vuelva.

const volver = () => {
  // Abierta por deep link no hay pantalla anterior.
  if (router.canGoBack()) router.back();
  else router.replace('/home');
};
const abrirAutor = (id: string) => router.push(`/medico/${encodeURIComponent(id)}`);
const abrirEvento = (id: string) => router.push(rutaEvento(id));
const abrirGrupoDePublicacion = (id: string) => abrirGrupo(id);

const Cabecera = () => (
  <View style={styles.header}>
    <TouchableOpacity style={styles.headerBoton} onPress={volver} accessibilityRole="button" accessibilityLabel={t('Volver')}>
      <Ionicons name="arrow-back" size={24} color={Colors.text} />
    </TouchableOpacity>
    <Text style={styles.headerTitulo} numberOfLines={1} accessibilityRole="header">{t('Publicación')}</Text>
    <View style={styles.headerHueco} />
  </View>
);

const FilaComentario = ({ comentario: c, borrando, alBorrar }: {
  comentario: Comentario;
  borrando: boolean;
  alBorrar: (c: Comentario) => void;
}) => {
  const nombre = nombreCompleto(c.author) || t('Médico');
  return (
    <View style={[styles.comentario, borrando ? styles.borrando : null]}>
      <Pressable onPress={() => abrirAutor(c.author._id)} accessibilityRole="button" accessibilityLabel={t('{nombre}. Ver su perfil', { nombre })}>
        <AvatarUsuario usuario={c.author} tamano={34} />
      </Pressable>
      <View style={styles.comentarioCuerpo}>
        <View style={styles.comentarioCabecera}>
          <Text style={styles.comentarioNombre} numberOfLines={1} onPress={() => abrirAutor(c.author._id)}>{nombre}</Text>
          <Text style={styles.comentarioFecha}>{fechaPublicacion(c.createdAt)}</Text>
          {c.canDelete ? (
            <TouchableOpacity
              style={styles.comentarioBorrar}
              onPress={() => alBorrar(c)}
              disabled={borrando}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={t('Borrar el comentario de {nombre}', { nombre })}
            >
              <Ionicons name="trash-outline" size={18} color={Colors.textSecondary} />
            </TouchableOpacity>
          ) : null}
          {/* F7.09: denunciar (no sale en los propios ni a los administradores; el autor de la
              publicación puede borrar el comentario y también denunciarlo). */}
          <MenuModeracion
            tipo="comment"
            id={c._id}
            responsable={c.author}
            nombreResponsable={nombre}
            estilo={styles.comentarioBorrar}
            tamano={18}
            etiqueta={t('Más opciones del comentario de {nombre}', { nombre })}
          />
        </View>
        <Text style={styles.comentarioTexto} selectable>{c.text}</Text>
      </View>
    </View>
  );
};

const Formulario = ({ entrada, texto, setTexto, enviando, error, motivo, alEnviar, inferior }: {
  entrada: React.RefObject<TextInputInstance | null>;
  texto: string;
  setTexto: (t: string) => void;
  enviando: boolean;
  error: string | null;
  motivo: string | null;
  alEnviar: () => void;
  inferior: number;
}) => {
  if (motivo) {
    return (
      <View style={[styles.formulario, { paddingBottom: inferior + 10 }]}>
        <View style={styles.bloqueado}>
          <Ionicons name="lock-closed-outline" size={18} color={Colors.textSecondary} />
          <Text style={styles.bloqueadoTexto}>{motivo}</Text>
        </View>
      </View>
    );
  }
  const quedan = textoQuedanComentario(texto);
  const sobra = texto.trim().length > MAX_TEXTO_COMENTARIO;
  return (
    <View style={[styles.formulario, { paddingBottom: inferior + 10 }]}>
      {error ? <Text style={styles.error} accessibilityRole="alert">{error}</Text> : null}
      {quedan ? <Text style={[styles.quedan, sobra ? styles.quedanError : null]}>{quedan}</Text> : null}
      <View style={styles.filaFormulario}>
        <TextInput
          ref={entrada}
          style={styles.entrada}
          value={texto}
          onChangeText={setTexto}
          placeholder={t('Escribe un comentario…')}
          placeholderTextColor={Colors.textSecondary}
          multiline
          maxLength={MAX_TEXTO_COMENTARIO + 200}
          editable={!enviando}
          accessibilityLabel={t('Escribe un comentario')}
        />
        <TouchableOpacity
          style={[styles.enviar, enviando || !texto.trim() ? styles.enviarApagado : null]}
          onPress={alEnviar}
          disabled={enviando}
          accessibilityRole="button"
          accessibilityLabel={t('Publicar el comentario')}
          accessibilityState={{ busy: enviando, disabled: enviando }}
        >
          {enviando ? <ActivityIndicator color={Colors.textLight} /> : <Ionicons name="send" size={20} color={Colors.textLight} />}
        </TouchableOpacity>
      </View>
    </View>
  );
};

type Carga = { estado: 'cargando' } | { estado: 'listo' } | { estado: 'no_disponible'; mensaje: string } | { estado: 'error'; mensaje: string };

const PostDetailScreen = () => {
  const params = useLocalSearchParams<{ id?: string | string[]; comentar?: string }>();
  const id = (Array.isArray(params.id) ? params.id[0] : params.id) ?? '';
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { user } = useAuth();
  const especialidades = useEspecialidades();
  const [publicacion, setPublicacion] = useState<Publicacion | null>(() => tomarPublicacionVista(id));
  const [carga, setCarga] = useState<Carga>({ estado: 'cargando' });
  const [intento, setIntento] = useState(0);
  const [visor, setVisor] = useState<number | null>(null);
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null);
  const [borrando, setBorrando] = useState<string | null>(null);
  const enviandoRef = useRef(false);
  const entrada = useRef<TextInputInstance | null>(null);
  const lista = useRef<FlatList<Comentario> | null>(null);

  const motivo = motivoSinInteractuar(user);

  const modificar = useCallback((pid: string, cambio: (p: Publicacion) => Publicacion) => {
    setPublicacion((p) => (p && p._id === pid ? cambio(p) : p));
  }, []);
  const cambiarContador = useCallback((c: { delta?: number; total?: number }) => {
    setPublicacion((p) => (p ? conComentarios(p, c) : p));
  }, []);
  const comentarios = useComentarios(id, cambiarContador);
  const { anadir: anadirComentario, quitar: quitarComentario } = comentarios;

  // Publicación al día (GET /posts/:id): trae los contadores actuales.
  useEffect(() => {
    if (!id) return;
    const control = new AbortController();
    setCarga({ estado: 'cargando' });
    publicacionesService
      .detalle(id, control.signal)
      .then((p) => {
        if (control.signal.aborted) return;
        setPublicacion(p);
        setCarga({ estado: 'listo' });
      })
      .catch((e) => {
        if (control.signal.aborted) return;
        const status = (e as { status?: number } | null)?.status;
        if (status === 404) avisarPublicacionQuitada(id);
        if (status === 404 || status === 400) setCarga({ estado: 'no_disponible', mensaje: mensajeErrorPublicacion(e) });
        else setCarga({ estado: 'error', mensaje: mensajeErrorPublicacion(e) });
      });
    return () => control.abort();
  }, [id, intento]);

  // Si se borra mientras se ven los comentarios (404 al cargarlos o al comentar).
  useEffect(() => {
    if (!comentarios.noDisponible) return;
    avisarPublicacionQuitada(id);
    setCarga({ estado: 'no_disponible', mensaje: t('Esta publicación ya no está disponible.') });
  }, [comentarios.noDisponible, id]);

  // F7.09: si se bloquea al autor (desde la tarjeta con «Bloquear también»), la publicación deja de
  // estar disponible; los comentarios de otros bloqueados los quita useComentarios.
  useAlBloquear((usuarioId) => {
    if (!publicacion || idDe(publicacion.author) !== usuarioId) return;
    avisarPublicacionQuitada(id);
    setCarga({ estado: 'no_disponible', mensaje: textoBloqueado(nombreCompleto(publicacion.author)) });
  });

  // La versión más reciente (recargada o cambiada aquí) se lleva al feed, que la aplica al volver.
  useEffect(() => {
    if (publicacion) avisarCambioPublicacion(publicacion);
  }, [publicacion]);

  // Desde «Comentar» de una publicación sin comentarios: el teclado, listo para escribir.
  const conTeclado = params.comentar === '1' && !motivo;
  useEffect(() => {
    if (!conTeclado) return;
    const t = setTimeout(() => entrada.current?.focus(), 350);
    return () => clearTimeout(t);
  }, [conTeclado]);

  const enfocar = useCallback(() => {
    if (!motivoSinInteractuar(user)) entrada.current?.focus();
  }, [user]);

  const enviar = async () => {
    if (enviandoRef.current) return; // toques repetidos mientras se envía
    const fallo = validarComentario(texto);
    if (fallo) {
      setErrorEnvio(fallo);
      return;
    }
    enviandoRef.current = true;
    setEnviando(true);
    setErrorEnvio(null);
    try {
      const nuevo = await publicacionesService.comentar(id, texto.trim());
      anadirComentario(nuevo);
      setTexto('');
      requestAnimationFrame(() => lista.current?.scrollToIndex({ index: 0, viewPosition: 0.5, animated: true }));
    } catch (e) {
      if ((e as { status?: number } | null)?.status === 404) {
        avisarPublicacionQuitada(id);
        setCarga({ estado: 'no_disponible', mensaje: mensajeErrorComentar(e) });
      }
      setErrorEnvio(mensajeErrorComentar(e));
    } finally {
      enviandoRef.current = false;
      setEnviando(false);
    }
  };

  const borrar = useCallback((c: Comentario) => {
    Alert.alert(t('Borrar el comentario'), t('¿Seguro? No se puede deshacer.'), [
      { text: t('Cancelar'), style: 'cancel' },
      {
        text: t('Borrar'),
        style: 'destructive',
        onPress: async () => {
          setBorrando(c._id);
          try {
            await publicacionesService.borrarComentario(id, c._id);
            quitarComentario(c._id);
          } catch (e) {
            // 404: ya no existía (o la publicación tampoco): se quita igual.
            if ((e as { status?: number } | null)?.status === 404) quitarComentario(c._id);
            else Alert.alert(t('No se pudo borrar'), mensajeErrorBorrarComentario(e));
          } finally {
            setBorrando(null);
          }
        },
      },
    ]);
  }, [id, quitarComentario]);

  const renderItem: ListRenderItem<Comentario> = useCallback(
    ({ item }) => <FilaComentario comentario={item} borrando={borrando === item._id} alBorrar={borrar} />,
    [borrando, borrar],
  );

  const abrirFoto = useCallback((_p: Publicacion, indice: number) => setVisor(indice), []);

  if (carga.estado === 'no_disponible' || (!publicacion && carga.estado !== 'listo')) {
    return (
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <StatusBar style="dark" />
        <Cabecera />
        {carga.estado === 'no_disponible' ? (
          <Estado icono="document-text-outline" titulo={t('Publicación no disponible')} texto={carga.mensaje} accion={{ texto: t('Volver'), onPress: volver }} />
        ) : carga.estado === 'error' ? (
          <Estado icono="cloud-offline-outline" titulo={t('No se pudo cargar')} texto={carga.mensaje} accion={{ texto: t('Reintentar'), onPress: () => setIntento((n) => n + 1) }} />
        ) : (
          <Estado icono="document-text-outline" titulo={t('Cargando la publicación…')} cargando />
        )}
      </View>
    );
  }
  if (!publicacion) return null;

  const cabeceraLista = (
    <View style={styles.cabeceraLista}>
      <TarjetaPublicacion
        publicacion={publicacion}
        ancho={width - MARGEN * 2}
        catalogo={especialidades.lista}
        alAbrirAutor={abrirAutor}
        alAbrirEvento={abrirEvento}
        alAbrirGrupo={abrirGrupoDePublicacion}
        alAbrirFoto={abrirFoto}
        usuario={user}
        alCambiar={modificar}
        alComentar={enfocar}
      />
      {carga.estado === 'error' ? <Text style={styles.error}>{carga.mensaje}</Text> : null}
      <Text style={styles.seccionTitulo} accessibilityRole="header">
        {comentarios.total ? t('Comentarios ({n})', { n: comentarios.total }) : t('Comentarios')}
      </Text>
    </View>
  );

  let pie: React.ReactElement | null = null;
  if (comentarios.cargando) {
    pie = (
      <View style={styles.pie}>
        <ActivityIndicator color={Colors.primary} />
        <Text style={styles.tenue}>{comentarios.comentarios.length ? t('Cargando más comentarios…') : t('Cargando comentarios…')}</Text>
      </View>
    );
  } else if (comentarios.error) {
    pie = (
      <View style={styles.pie}>
        <Text style={styles.errorCentrado}>{comentarios.error}</Text>
        <BotonSecundario texto={t('Reintentar')} onPress={comentarios.reintentar} />
      </View>
    );
  } else if (comentarios.hayMas) {
    pie = (
      <View style={styles.pie}>
        <BotonSecundario texto={t('Ver comentarios anteriores ({n})', { n: comentarios.quedan })} onPress={comentarios.verMas} />
      </View>
    );
  } else if (comentarios.comentarios.length === 0) {
    pie = (
      <Text style={[styles.pie, styles.tenue]}>
        {motivo ? t('Todavía no hay comentarios.') : t('Todavía no hay comentarios. Sé el primero en comentar.')}
      </Text>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />
      <Cabecera />
      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        <FlatList
          ref={lista}
          data={comentarios.comentarios}
          keyExtractor={(c) => c._id}
          renderItem={renderItem}
          ListHeaderComponent={cabeceraLista}
          ListFooterComponent={pie ?? undefined}
          contentContainerStyle={styles.contenido}
          keyboardShouldPersistTaps="handled"
          onScrollToIndexFailed={() => {}}
        />
        <Formulario
          entrada={entrada}
          texto={texto}
          setTexto={(t) => {
            setTexto(t);
            if (errorEnvio) setErrorEnvio(null);
          }}
          enviando={enviando}
          error={errorEnvio}
          motivo={motivo}
          alEnviar={enviar}
          inferior={insets.bottom}
        />
      </KeyboardAvoidingView>
      <VisorFotos
        fotos={publicacion.images.map((i) => i.url)}
        inicio={visor}
        titulo={t('la publicación de {nombre}', { nombre: nombreCompleto(publicacion.author) || t('un médico') })}
        cerrar={() => setVisor(null)}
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
    backgroundColor: Colors.background,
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
  headerTitulo: {
    flex: 1,
    textAlign: 'center',
    color: Colors.text,
    fontSize: 18,
    fontWeight: '700',
  },
  headerHueco: {
    width: 44,
  },
  contenido: {
    padding: MARGEN,
    paddingBottom: 24,
    flexGrow: 1,
  },
  cabeceraLista: {
    gap: 12,
    marginBottom: 4,
  },
  seccionTitulo: {
    marginTop: 8,
    color: Colors.text,
    fontSize: 17,
    fontWeight: '700',
  },
  comentario: {
    flexDirection: 'row',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
  },
  borrando: {
    opacity: 0.4,
  },
  comentarioCuerpo: {
    flex: 1,
    gap: 2,
  },
  comentarioCabecera: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  comentarioNombre: {
    flexShrink: 1,
    color: Colors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  comentarioFecha: {
    flex: 1,
    color: Colors.textSecondary,
    fontSize: 12,
  },
  comentarioBorrar: {
    width: Medidas.botonIconoSm,
    height: Medidas.botonIconoSm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  comentarioTexto: {
    color: Colors.text,
    fontSize: 15,
    lineHeight: 21,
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
  formulario: {
    paddingHorizontal: MARGEN,
    paddingTop: 10,
    gap: 6,
    borderTopWidth: 1,
    borderTopColor: Colors.divider,
    backgroundColor: Colors.background,
  },
  filaFormulario: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
  },
  entrada: {
    flex: 1,
    minHeight: Medidas.altoControlSm,
    maxHeight: 120,
    paddingHorizontal: 14,
    paddingTop: 11,
    paddingBottom: 11,
    borderRadius: Medidas.altoControlSm / 2,
    borderWidth: 1,
    borderColor: Colors.divider,
    backgroundColor: Colors.surface,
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
    opacity: 0.5,
  },
  quedan: {
    color: Colors.textSecondary,
    fontSize: 12,
    textAlign: 'right',
  },
  quedanError: {
    color: Colors.error,
  },
  bloqueado: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  bloqueadoTexto: {
    flex: 1,
    color: Colors.textSecondary,
    fontSize: 14,
    lineHeight: 20,
  },
  error: {
    color: Colors.error,
    fontSize: 14,
    lineHeight: 20,
  },
  errorCentrado: {
    color: Colors.error,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
});

export default PostDetailScreen;
