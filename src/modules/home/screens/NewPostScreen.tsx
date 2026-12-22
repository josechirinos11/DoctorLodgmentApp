import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { t, tn } from '../../../i18n';
import type { ImagePickerAsset } from 'expo-image-picker';
import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput,
  TouchableOpacity, View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import AvisoEmail from '../../../components/AvisoEmail';
import AvisoVerificacion from '../../../components/AvisoVerificacion';
import ProgresoSubida from '../../../components/ProgresoSubida';
import Colors from '../../../constants/Colors';
import { Medidas } from '../../../constants/Medidas';
import { useAuth } from '../../../context/AuthContext';
import { tamanoArchivo } from '../../../hooks/tamanoArchivo';
import { useSubidaImagen } from '../../../hooks/useSubidaImagen';
import { eventosService } from '../../../services/eventos';
import { gruposService } from '../../../services/grupos';
import type { ArchivoLocal } from '../../../services/peticion';
import { publicacionesService } from '../../../services/publicaciones';
import type { Evento, Grupo } from '../../../types';
import { conGrupoInicial } from '../../../utils/grupos';
import { idDeRuta } from '../../../utils/perfilPublico';
import {
  avisoFotosSobran, camposPublicacion, excesoPeticion, huecosFotos, MAX_IMAGENES_PUBLICACION, MAX_TEXTO_PUBLICACION,
  mensajeErrorPublicar, motivoSinPublicar, nombreGrupo, opcionesEventoPublicacion, validarPublicacion,
} from '../../../utils/publicaciones';
import { entregarPublicacion } from '../navegacion';

// Publicar en el feed (F5.10, como FormPublicacion de la web F5.06): texto (≤3000), hasta 4 fotos
// (cámara o galería; se pueden elegir varias), evento (los próximos a los que voy) y grupo (de los
// que soy miembro), ambos opcionales. Al publicar, cada foto se reduce a 1600 px (LADOS.publicacion),
// se comprueba que juntas caben en la petición (nginx: 10 MB) y va TODO en UNA petición con progreso
// y cancelación. La publicación creada se entrega al feed (`entregarPublicacion`), que la pone arriba.
// Necesita email y título verificados (si no, explica qué falta).
//
// Ruta: app/publicar.tsx (modal). Parámetros opcionales ?evento=<id> y ?grupo=<id> (preseleccionados).

type FotoElegida = { id: number; foto: ImagePickerAsset };
type Opcion = { valor: string; texto: string };
type Carga<T> = { estado: 'cargando' } | { estado: 'listo'; datos: T } | { estado: 'error' };

let siguienteFoto = 0;

const NewPostScreen = () => {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const motivo = motivoSinPublicar(user);

  if (motivo) {
    return (
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <StatusBar style="dark" />
        <Cabecera alCerrar={() => router.back()} />
        <ScrollView contentContainerStyle={styles.contenido}>
          <View style={styles.bloqueo}>
            <Ionicons name="lock-closed-outline" size={40} color={Colors.accent} />
            <Text style={styles.bloqueoTitulo}>{t('Todavía no puedes publicar')}</Text>
            <Text style={styles.tenue}>{motivo}</Text>
          </View>
          <AvisoEmail />
          <AvisoVerificacion accion={t('publicar')} />
        </ScrollView>
      </View>
    );
  }
  return <Formulario />;
};

const Cabecera = ({ alCerrar }: { alCerrar: () => void }) => (
  <View style={styles.cabecera}>
    <TouchableOpacity onPress={alCerrar} style={styles.icono} accessibilityRole="button" accessibilityLabel={t('Cerrar')}>
      <Ionicons name="close" size={26} color={Colors.text} />
    </TouchableOpacity>
    <Text style={styles.cabeceraTitulo} accessibilityRole="header">{t('Nueva publicación')}</Text>
    <View style={styles.icono} />
  </View>
);

// Campo que abre una lista para elegir una opción (o ninguna). `opciones` null = cargando.
const SelectorOpcion = ({ etiqueta, icono, valor, opciones, textoNinguna, ayuda, error, alReintentar, alCambiar }: {
  etiqueta: string;
  icono: keyof typeof Ionicons.glyphMap;
  valor: string;
  opciones: Opcion[] | null;
  textoNinguna: string;
  ayuda: string;
  error: boolean;
  alReintentar: () => void;
  alCambiar: (valor: string) => void;
}) => {
  const [abierto, setAbierto] = useState(false);
  const elegida = opciones?.find((o) => o.valor === valor);
  const vacia = opciones !== null && opciones.length === 0;

  return (
    <View style={styles.campo}>
      <Text style={styles.etiqueta}>{etiqueta}</Text>
      <TouchableOpacity
        style={[styles.selector, (vacia || opciones === null) && styles.inactivo]}
        onPress={() => setAbierto(true)}
        disabled={vacia || opciones === null}
        accessibilityRole="button"
        accessibilityLabel={`${etiqueta}: ${elegida?.texto ?? textoNinguna}`}
        accessibilityHint={t('Abre la lista para elegir')}
      >
        <Ionicons name={icono} size={18} color={Colors.primaryDark} />
        <Text style={styles.selectorTexto} numberOfLines={1}>{opciones === null && !error ? t('Cargando…') : elegida?.texto ?? textoNinguna}</Text>
        {elegida ? (
          <Pressable onPress={() => alCambiar('')} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('Quitar {que}', { que: etiqueta.toLowerCase() })}>
            <Ionicons name="close-circle" size={20} color={Colors.textSecondary} />
          </Pressable>
        ) : (
          <Ionicons name="chevron-down" size={18} color={Colors.textSecondary} />
        )}
      </TouchableOpacity>
      {error ? (
        <TouchableOpacity onPress={alReintentar} accessibilityRole="button">
          <Text style={styles.enlace}>{t('No se pudo cargar la lista. Reintentar')}</Text>
        </TouchableOpacity>
      ) : vacia ? <Text style={styles.pequeno}>{ayuda}</Text> : null}

      <Modal visible={abierto} transparent animationType="fade" onRequestClose={() => setAbierto(false)}>
        <Pressable style={styles.fondoModal} onPress={() => setAbierto(false)} accessibilityLabel={t('Cerrar la lista')}>
          <SafeAreaView edges={['bottom']} style={styles.hoja}>
            <Text style={styles.hojaTitulo}>{etiqueta}</Text>
            <FlatList
              data={[{ valor: '', texto: textoNinguna }, ...(opciones ?? [])]}
              keyExtractor={(o) => o.valor || 'ninguna'}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={styles.opcion}
                  onPress={() => {
                    alCambiar(item.valor);
                    setAbierto(false);
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: item.valor === valor }}
                >
                  <Text style={[styles.opcionTexto, item.valor === valor && styles.opcionElegida]} numberOfLines={2}>{item.texto}</Text>
                  {item.valor === valor ? <Ionicons name="checkmark" size={20} color={Colors.primaryDark} /> : null}
                </TouchableOpacity>
              )}
            />
          </SafeAreaView>
        </Pressable>
      </Modal>
    </View>
  );
};

const Formulario = () => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const { user, refreshUser } = useAuth();
  const params = useLocalSearchParams<{ evento?: string; grupo?: string }>();
  const eventoInicial = idDeRuta(params.evento);
  const grupoInicial = idDeRuta(params.grupo);
  const esAdmin = user?.role === 'admin';

  const [texto, setTexto] = useState('');
  const [fotos, setFotos] = useState<FotoElegida[]>([]);
  const [evento, setEvento] = useState(eventoInicial ?? '');
  const [grupo, setGrupo] = useState(grupoInicial ?? '');
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState('');
  const [publicando, setPublicando] = useState(false);
  const [eventos, setEventos] = useState<Carga<Opcion[]>>({ estado: 'cargando' });
  const [grupos, setGrupos] = useState<Carga<Grupo[]>>({ estado: 'cargando' });
  const [intentoListas, setIntentoListas] = useState(0);

  // Un 403 NO_VERIFICADO / EMAIL_NO_VERIFICADO dice que el perfil cargado estaba desfasado.
  const mensajeError = useCallback((e: unknown) => {
    const code = (e as { code?: string } | null)?.code;
    if (code === 'NO_VERIFICADO' || code === 'EMAIL_NO_VERIFICADO') refreshUser().catch(() => {});
    return mensajeErrorPublicar(e);
  }, [refreshUser]);
  const imagen = useSubidaImagen('publicacion', mensajeError);

  // Próximos eventos a los que voy (1.ª página, 20) y, si llega uno por parámetro, ese. Mis grupos.
  useEffect(() => {
    const control = new AbortController();
    setEventos({ estado: 'cargando' });
    setGrupos({ estado: 'cargando' });
    const elegido: Promise<Evento | null> = eventoInicial
      ? eventosService.detalle(eventoInicial, control.signal).catch(() => null)
      : Promise.resolve(null);
    Promise.all([eventosService.aLosQueVoy('proximos', 1, control.signal), elegido])
      .then(([pagina, inicial]) => {
        if (!control.signal.aborted) setEventos({ estado: 'listo', datos: opcionesEventoPublicacion(pagina.resultados, inicial) });
      })
      .catch(() => {
        if (!control.signal.aborted) setEventos({ estado: 'error' });
      });
    // El grupo que llega por parámetro (desde su página, F5.13) se pide aparte: puede no estar en la
    // 1.ª página de los míos, y el administrador puede publicar sin ser miembro.
    const grupoElegido: Promise<Grupo | null> = grupoInicial
      ? gruposService.detalle(grupoInicial, control.signal).catch(() => null)
      : Promise.resolve(null);
    Promise.all([gruposService.mios(1, control.signal), grupoElegido])
      .then(([pagina, inicial]) => {
        if (!control.signal.aborted) setGrupos({ estado: 'listo', datos: conGrupoInicial(pagina.resultados, inicial, esAdmin) });
      })
      .catch(() => {
        if (!control.signal.aborted) setGrupos({ estado: 'error' });
      });
    return () => control.abort();
  }, [eventoInicial, grupoInicial, esAdmin, intentoListas]);

  const opcionesGrupo = useMemo(
    () => (grupos.estado === 'listo' ? grupos.datos.map((g) => ({ valor: g._id, texto: nombreGrupo(g) })) : null),
    [grupos],
  );
  const opcionesEvento = eventos.estado === 'listo' ? eventos.datos : null;

  // Si lo preseleccionado no está entre las opciones (no voy, ya no soy miembro...), se quita.
  useEffect(() => {
    if (opcionesEvento && evento && !opcionesEvento.some((o) => o.valor === evento)) setEvento('');
  }, [opcionesEvento, evento]);
  useEffect(() => {
    if (opcionesGrupo && grupo && !opcionesGrupo.some((o) => o.valor === grupo)) setGrupo('');
  }, [opcionesGrupo, grupo]);

  // Salir con algo escrito o fotos elegidas pide confirmación (botón, gesto o atrás del sistema).
  const hayContenido = texto.trim().length > 0 || fotos.length > 0;
  const salirSinPreguntar = useRef(false);
  const contenidoRef = useRef(hayContenido);
  contenidoRef.current = hayContenido;
  useEffect(
    () =>
      navigation.addListener('beforeRemove', (e) => {
        if (salirSinPreguntar.current || !contenidoRef.current) return;
        e.preventDefault();
        Alert.alert(t('Publicación sin enviar'), t('¿Salir y descartar lo que has escrito?'), [
          { text: t('Seguir escribiendo'), style: 'cancel' },
          { text: t('Descartar'), style: 'destructive', onPress: () => navigation.dispatch(e.data.action) },
        ]);
      }),
    [navigation],
  );

  const huecos = huecosFotos(fotos.length);
  const ocupado = publicando || imagen.ocupado;

  const anadirFotos = async () => {
    if (huecos === 0 || ocupado) return;
    setError(null);
    setAviso('');
    // La galería deja elegir varias; la cámara hace una. Se reducen al publicar.
    const elegidas = await imagen.seleccionarVarias(huecos);
    if (elegidas.length === 0) return;
    const caben = elegidas.slice(0, huecos);
    setAviso(avisoFotosSobran(elegidas.length - caben.length));
    setFotos((actuales) => [
      ...actuales,
      ...caben.map((foto) => {
        siguienteFoto += 1;
        return { id: siguienteFoto, foto };
      }),
    ].slice(0, MAX_IMAGENES_PUBLICACION));
  };

  const quitarFoto = (id: number) => {
    setAviso('');
    setFotos((actuales) => actuales.filter((f) => f.id !== id));
  };

  const publicar = async () => {
    if (ocupado) return;
    setAviso('');
    imagen.limpiarError();
    const fallo = validarPublicacion({ texto, fotos: fotos.length });
    if (fallo) {
      setError(fallo);
      return;
    }
    setError(null);
    setPublicando(true);
    try {
      // Cada foto se reduce justo antes de enviar (1600 px, JPEG sin metadatos).
      const archivos: ArchivoLocal[] = [];
      for (const f of fotos) {
        const archivo = await imagen.preparar(f.foto);
        if (!archivo) return; // el motivo queda en imagen.error
        archivos.push(archivo);
      }
      const exceso = excesoPeticion(await Promise.all(archivos.map((a) => tamanoArchivo(a.uri))));
      if (exceso) {
        setError(exceso);
        return;
      }
      const datos = camposPublicacion({ texto, evento, grupo });
      const publicada = await imagen.enviar((opciones) => publicacionesService.publicar(datos, archivos, opciones));
      if (!publicada) return; // cancelada o con error (imagen.error)
      entregarPublicacion(publicada);
      salirSinPreguntar.current = true;
      router.back();
    } finally {
      setPublicando(false);
    }
  };

  const cerrar = () => router.back();
  const quedan = MAX_TEXTO_PUBLICACION - texto.trim().length;

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />
      <Cabecera alCerrar={cerrar} />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.contenido} keyboardShouldPersistTaps="handled">
          <TextInput
            style={styles.entrada}
            multiline
            maxLength={MAX_TEXTO_PUBLICACION + 200}
            value={texto}
            onChangeText={(t) => {
              setError(null);
              setTexto(t);
            }}
            placeholder={t('Comparte un caso, una duda, un congreso…')}
            placeholderTextColor={Colors.textSecondary}
            accessibilityLabel={t('Qué quieres contar')}
            textAlignVertical="top"
            editable={!ocupado}
            autoFocus
          />
          {quedan < 300 ? (
            <Text style={[styles.pequeno, quedan < 0 && styles.error]}>
              {quedan < 0 ? tn(-quedan, 'Sobra 1 carácter', 'Sobran {n} caracteres') : tn(quedan, 'Queda 1 carácter', 'Quedan {n} caracteres')}
            </Text>
          ) : null}

          <View style={styles.campo}>
            <View style={styles.filaFotos}>
              <Text style={styles.etiqueta}>{t('Fotos ({n}/{max})', { n: fotos.length, max: MAX_IMAGENES_PUBLICACION })}</Text>
              <TouchableOpacity
                style={[styles.botonFotos, (huecos === 0 || ocupado) && styles.inactivo]}
                onPress={anadirFotos}
                disabled={huecos === 0 || ocupado}
                accessibilityRole="button"
                accessibilityLabel={t('Añadir fotos')}
                accessibilityHint={t('Hacer una foto o elegirlas de la galería')}
              >
                <Ionicons name="images-outline" size={18} color={Colors.primaryDark} />
                <Text style={styles.botonFotosTexto}>{t('Añadir')}</Text>
              </TouchableOpacity>
            </View>
            {fotos.length > 0 ? (
              <View style={styles.previas} accessibilityLabel={t('Fotos elegidas')}>
                {fotos.map((f, i) => (
                  <View key={f.id} style={styles.previa}>
                    <Image source={{ uri: f.foto.uri }} style={styles.previaImagen} contentFit="cover" accessibilityLabel={t('Foto {n} elegida', { n: i + 1 })} />
                    <TouchableOpacity
                      style={styles.previaQuitar}
                      onPress={() => quitarFoto(f.id)}
                      disabled={ocupado}
                      hitSlop={10}
                      accessibilityRole="button"
                      accessibilityLabel={t('Quitar la foto {n}', { n: i + 1 })}
                    >
                      <Ionicons name="close" size={16} color={Colors.textLight} />
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            ) : (
              <Text style={styles.pequeno}>{t('Hasta {max} fotos. Antes de enviarlas se reducen y se les quita la ubicación.', { max: MAX_IMAGENES_PUBLICACION })}</Text>
            )}
            {aviso ? <Text style={styles.pequeno}>{aviso}</Text> : null}
          </View>

          <SelectorOpcion
            etiqueta={t('Evento (opcional)')}
            icono="calendar-outline"
            valor={evento}
            opciones={opcionesEvento}
            textoNinguna={t('Sin evento')}
            ayuda={t('Aquí salen los próximos eventos a los que vas.')}
            error={eventos.estado === 'error'}
            alReintentar={() => setIntentoListas((n) => n + 1)}
            alCambiar={setEvento}
          />
          <SelectorOpcion
            etiqueta={t('Grupo (opcional)')}
            icono="people-outline"
            valor={grupo}
            opciones={opcionesGrupo}
            textoNinguna={t('Sin grupo')}
            ayuda={t('Aquí salen los grupos de los que eres miembro.')}
            error={grupos.estado === 'error'}
            alReintentar={() => setIntentoListas((n) => n + 1)}
            alCambiar={setGrupo}
          />

          {error ? <Text style={styles.error} accessibilityRole="alert">{error}</Text> : null}
          <ProgresoSubida {...imagen} que={t('publicación')} />
        </ScrollView>
        <View style={[styles.pie, { paddingBottom: 12 + insets.bottom }]}>
          <TouchableOpacity
            style={[styles.botonPrincipal, ocupado && styles.inactivo]}
            onPress={publicar}
            disabled={ocupado}
            accessibilityRole="button"
            accessibilityState={{ disabled: ocupado, busy: ocupado }}
          >
            {ocupado ? <ActivityIndicator size="small" color={Colors.textLight} /> : <Ionicons name="send" size={18} color={Colors.textLight} />}
            <Text style={styles.botonPrincipalTexto}>{ocupado ? t('Publicando…') : t('Publicar')}</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
};

const LADO_PREVIA = 76;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  flex: { flex: 1 },
  cabecera: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
  },
  cabeceraTitulo: { color: Colors.text, fontSize: 18, fontWeight: '700' },
  icono: { width: Medidas.botonIcono, height: Medidas.botonIcono, alignItems: 'center', justifyContent: 'center' },
  contenido: { padding: 16, gap: 16 },
  bloqueo: { alignItems: 'center', gap: 8, paddingVertical: 16 },
  bloqueoTitulo: { color: Colors.text, fontSize: 18, fontWeight: '700', textAlign: 'center' },
  entrada: {
    minHeight: Medidas.altoMultilineaGrande,
    borderWidth: 1,
    borderColor: Colors.divider,
    borderRadius: 12,
    padding: 12,
    color: Colors.text,
    fontSize: 16,
    lineHeight: 22,
    backgroundColor: Colors.surface,
  },
  campo: { gap: 8 },
  etiqueta: { color: Colors.text, fontSize: 15, fontWeight: '600' },
  filaFotos: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  botonFotos: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    height: Medidas.altoControlSm,
    borderRadius: Medidas.altoControlSm / 2,
    borderWidth: 1,
    borderColor: Colors.primaryDark,
  },
  botonFotosTexto: { color: Colors.primaryDark, fontSize: 14, fontWeight: '600' },
  previas: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  previa: { width: LADO_PREVIA, height: LADO_PREVIA },
  previaImagen: { width: LADO_PREVIA, height: LADO_PREVIA, borderRadius: 10, backgroundColor: Colors.surfaceGray },
  previaQuitar: { // medida-libre: aspa de 24 sobre la miniatura; con hitSlop 10 el área táctil es 44
    position: 'absolute',
    top: 4,
    right: 4,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
  },
  selector: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: Medidas.altoControl,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: Colors.divider,
    borderRadius: 12,
    backgroundColor: Colors.surface,
  },
  selectorTexto: { flex: 1, color: Colors.text, fontSize: 15 },
  fondoModal: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0, 0, 0, 0.4)' },
  hoja: {
    maxHeight: '70%',
    paddingTop: 12,
    paddingBottom: 12,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    backgroundColor: Colors.background,
  },
  hojaTitulo: { color: Colors.text, fontSize: 17, fontWeight: '700', paddingHorizontal: 16, paddingBottom: 8 },
  opcion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 48,
    paddingHorizontal: 16,
    borderTopWidth: 1,
    borderTopColor: Colors.divider,
  },
  opcionTexto: { flex: 1, color: Colors.text, fontSize: 15 },
  opcionElegida: { color: Colors.primaryDark, fontWeight: '700' },
  enlace: { color: Colors.primaryDark, fontSize: 14, fontWeight: '600' },
  pie: { paddingHorizontal: 16, paddingTop: 12, borderTopWidth: 1, borderTopColor: Colors.divider },
  botonPrincipal: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 24,
    backgroundColor: Colors.primaryDark,
    minHeight: Medidas.altoControl,
  },
  botonPrincipalTexto: { color: Colors.textLight, fontSize: 16, fontWeight: '600' },
  inactivo: { opacity: 0.5 },
  error: { color: Colors.error, fontSize: 14, lineHeight: 20 },
  tenue: { color: Colors.textSecondary, fontSize: 15, lineHeight: 21, textAlign: 'center' },
  pequeno: { color: Colors.textSecondary, fontSize: 13, lineHeight: 18 },
});

export default NewPostScreen;
