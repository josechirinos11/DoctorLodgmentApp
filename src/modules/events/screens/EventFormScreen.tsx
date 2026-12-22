import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AvisoEmail from '../../../components/AvisoEmail';
import AvisoVerificacion from '../../../components/AvisoVerificacion';
import ProgresoSubida from '../../../components/ProgresoSubida';
import SelectorEspecialidades from '../../../components/SelectorEspecialidades';
import SelectorFechas from '../../../components/SelectorFechas';
import SelectorLista from '../../../components/SelectorLista';
import SelectorUbicacion, { type TextosUbicacion } from '../../../components/SelectorUbicacion';
import Colors from '../../../constants/Colors';
import { AREA_TOQUE_SM, Medidas } from '../../../constants/Medidas';
import { useAuth } from '../../../context/AuthContext';
import { preguntarOrigen, useSubidaImagen } from '../../../hooks/useSubidaImagen';
import { t } from '../../../i18n';
import { eventosService } from '../../../services/eventos';
import type { ArchivoLocal } from '../../../services/peticion';
import { MODALIDADES_EVENTO, TIPOS_EVENTO, type Evento, type Lugar } from '../../../types';
import { hoyLocal } from '../../../utils/busqueda';
import {
  aFormularioEvento, cambiosPorLugar, datosEvento, debeRecargarPropuesta, elegirDiaEventos, esAdminEventos, type FormEvento,
  hayCambiosEvento, hoyUTC, LIMITES_EVENTO, MAX_DIAS_EVENTO, MAX_ESPECIALIDADES_EVENTO, MAX_IDIOMAS_EVENTO, mensajeErrorPropuesta,
  motivoSinProponer, notaUbicacionEvento, puedeEditarEvento, puntoSede, TEXTO_ESTADO_EVENTO, TEXTO_MODALIDAD, TEXTO_TIPO_EVENTO,
  textoDiasEvento, validarEvento,
} from '../../../utils/eventos';
import { esUrl, nombreIdioma, opcionesIdioma } from '../../../utils/perfil';
import { idDeRuta } from '../../../utils/perfilPublico';
import { avisarCambioPropuestas, rutaEvento } from '../navegacion';

// Proponer un evento (`/mis-eventos/nuevo`) o editar una propuesta (`/mis-eventos/<id>`), F4.11
// sobre la API de F4.02, con los criterios de la web (F4.08, FormEvento.jsx):
// - Un médico con email y título verificados propone → queda pendiente de revisión (se le avisa);
//   un administrador crea → se publica directamente. El autor solo edita mientras está pendiente;
//   un administrador, cualquiera salvo los retirados.
// - Fechas: primer y último día (incluido), como mucho 60 días. Sede (presencial/híbrido): nombre,
//   dirección, ciudad y país, y el punto en el mapa, que es PÚBLICO (es la sede, no la casa de nadie).
// - Portada opcional: se elige al momento (reducida a 1600 px, uso `evento`) pero se sube al guardar,
//   después de los datos. Si falla la portada, el evento ya está guardado y el formulario pasa a edición.
// - Salir con cambios sin guardar pregunta. Los campos se definen fuera de la pantalla (dentro, el
//   teclado se cierra en cada tecla).

// Funciones (no constantes): los textos salen en el idioma activo (F9.11).
const tipos = () => TIPOS_EVENTO.map((tipo) => ({ valor: tipo, texto: TEXTO_TIPO_EVENTO[tipo] }));
const modalidades = () => MODALIDADES_EVENTO.map((m) => ({ valor: m, texto: TEXTO_MODALIDAD[m] }));

const textosSede = (): TextosUbicacion => ({
  etiqueta: t('Sede en el mapa'),
  info: t('La sede es un lugar público: el punto que marques se verá en el mapa del evento y servirá para buscar alojamiento cerca.'),
  iconoInfo: 'business-outline',
  sinPunto: '',
  tituloModal: t('Sede del evento'),
  placeholder: t('Palacio de congresos, hospital, hotel, dirección…'),
  quitar: t('Quitar el punto'),
  mapa: {
    fijo: t('Vista previa de la sede del evento'),
    editable: t('Mapa para marcar la sede del evento: toca el mapa o arrastra la chincheta'),
  },
});

type PropsCampo = TextInputProps & { etiqueta: string; ayuda?: string; contador?: number };

const Campo = ({ etiqueta, ayuda, contador, multiline, style, value, maxLength, ...props }: PropsCampo) => (
  <View style={styles.campo}>
    <Text style={styles.etiqueta}>{etiqueta}</Text>
    <TextInput
      style={[styles.entrada, multiline ? styles.entradaMultilinea : null, style]}
      placeholderTextColor={Colors.textSecondary}
      multiline={multiline}
      value={value}
      maxLength={maxLength}
      accessibilityLabel={etiqueta}
      {...props}
    />
    {ayuda || contador ? (
      <Text style={styles.ayuda}>{[ayuda, contador ? t('{actual}/{max} caracteres.', { actual: (value ?? '').length, max: contador }) : ''].filter(Boolean).join(' ')}</Text>
    ) : null}
  </View>
);

// Chips de una opción (radio).
const Opciones = <T extends string>({ etiqueta, opciones, elegida, alPulsar }: {
  etiqueta: string;
  opciones: { valor: T; texto: string }[];
  elegida: T;
  alPulsar: (valor: T) => void;
}) => (
  <View style={styles.campo}>
    <Text style={styles.etiqueta}>{etiqueta}</Text>
    <View style={styles.chips} accessibilityRole="radiogroup">
      {opciones.map((o) => {
        const activa = elegida === o.valor;
        return (
          <TouchableOpacity
            key={o.valor}
            style={[styles.chip, activa && styles.chipActivo]}
            hitSlop={AREA_TOQUE_SM}
            onPress={() => alPulsar(o.valor)}
            accessibilityRole="radio"
            accessibilityState={{ selected: activa }}
          >
            {activa ? <Ionicons name="checkmark" size={16} color={Colors.textLight} /> : null}
            <Text style={[styles.chipTexto, activa && styles.chipTextoActivo]}>{o.texto}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  </View>
);

const Seccion = ({ titulo, children }: { titulo: string; children: React.ReactNode }) => (
  <View style={styles.seccion}>
    <Text style={styles.seccionTitulo} accessibilityRole="header">{titulo}</Text>
    {children}
  </View>
);

const Cabecera = ({ titulo, alVer }: { titulo: string; alVer?: () => void }) => (
  <View style={styles.header}>
    <TouchableOpacity style={styles.headerBoton} onPress={() => router.back()} accessibilityRole="button" accessibilityLabel={t('Volver')}>
      <Ionicons name="arrow-back" size={24} color={Colors.text} />
    </TouchableOpacity>
    <Text style={styles.headerTitle} numberOfLines={1}>{titulo}</Text>
    {alVer ? (
      <TouchableOpacity style={styles.headerBoton} onPress={alVer} accessibilityRole="button" accessibilityLabel={t('Ver el evento')}>
        <Ionicons name="eye-outline" size={22} color={Colors.text} />
      </TouchableOpacity>
    ) : (
      <View style={styles.headerHueco} />
    )}
  </View>
);

const Bloqueo = ({ icono, titulo, texto, children }: {
  icono: keyof typeof Ionicons.glyphMap;
  titulo: string;
  texto?: string;
  children?: React.ReactNode;
}) => (
  <View style={styles.estado}>
    <Ionicons name={icono} size={44} color={Colors.accent} />
    <Text style={styles.estadoTitulo}>{titulo}</Text>
    {texto ? <Text style={styles.textoTenue}>{texto}</Text> : null}
    {children}
  </View>
);

type Carga = { estado: 'cargando' } | { estado: 'listo'; evento: Evento | null } | { estado: 'error'; mensaje: string; noDisponible?: boolean };

const EventFormScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const { user, isLoading, isAuthenticated } = useAuth();
  const parametro = useLocalSearchParams<{ id?: string }>().id;
  const esNuevo = parametro === 'nuevo' || !parametro;
  const idRuta = esNuevo ? null : idDeRuta(parametro);
  const [carga, setCarga] = useState<Carga>(esNuevo ? { estado: 'listo', evento: null } : { estado: 'cargando' });
  const [intento, setIntento] = useState(0);
  const admin = esAdminEventos(user);

  // Abierta por deep link sin sesión: al login.
  useEffect(() => {
    if (!isLoading && !isAuthenticated) router.replace('/login');
  }, [isLoading, isAuthenticated]);

  useEffect(() => {
    if (esNuevo || isLoading || !isAuthenticated) return undefined;
    if (!idRuta) {
      setCarga({ estado: 'error', mensaje: t('Este evento no existe o ya no está disponible.'), noDisponible: true });
      return undefined;
    }
    const control = new AbortController();
    setCarga({ estado: 'cargando' });
    eventosService
      .detalle(idRuta, control.signal)
      .then((evento) => setCarga({ estado: 'listo', evento }))
      .catch((e) => {
        if (control.signal.aborted) return;
        const status = (e as { status?: number } | null)?.status;
        if (status === 404 || status === 400) setCarga({ estado: 'error', mensaje: t('Este evento no existe o ya no está disponible.'), noDisponible: true });
        else setCarga({ estado: 'error', mensaje: (e as { message?: string } | null)?.message || t('No se pudo cargar el evento.') });
      });
    return () => control.abort();
  }, [esNuevo, idRuta, intento, isLoading, isAuthenticated]);

  const titulo = esNuevo ? (admin ? t('Nuevo evento') : t('Proponer un evento')) : t('Editar evento');

  const marco = (contenido: React.ReactNode, alVer?: () => void) => (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />
      <Cabecera titulo={titulo} alVer={alVer} />
      {contenido}
    </View>
  );

  if (esNuevo) {
    const motivo = motivoSinProponer(user);
    if (motivo && user) {
      return marco(
        <ScrollView contentContainerStyle={styles.content}>
          {/* Los avisos explican qué falta (email y/o título) y llevan a resolverlo. */}
          <Bloqueo icono="shield-checkmark-outline" titulo={t('Todavía no puedes proponer eventos')} />
          <AvisoEmail />
          <AvisoVerificacion accion={t('proponer eventos')} />
        </ScrollView>,
      );
    }
  }
  if (carga.estado === 'cargando' || !user) return marco(<ActivityIndicator style={styles.cargando} size="large" color={Colors.primary} />);
  if (carga.estado === 'error') {
    return marco(
      <Bloqueo icono={carga.noDisponible ? 'calendar-outline' : 'cloud-offline-outline'} titulo={carga.noDisponible ? t('Evento no disponible') : t('No se pudo cargar el evento')} texto={carga.mensaje}>
        {!carga.noDisponible ? (
          <TouchableOpacity style={styles.botonSuelto} onPress={() => setIntento((n) => n + 1)} accessibilityRole="button">
            <Text style={styles.botonPrincipalTexto}>{t('Reintentar')}</Text>
          </TouchableOpacity>
        ) : null}
      </Bloqueo>,
    );
  }
  const evento = carga.evento;
  if (evento && !puedeEditarEvento(evento, user)) {
    const estado = (TEXTO_ESTADO_EVENTO[evento.status] ?? evento.status).toLowerCase();
    return marco(
      <Bloqueo
        icono="lock-closed-outline"
        titulo={t('Este evento ya no se puede editar')}
        texto={admin
          ? t('Los eventos retirados por su autor no se pueden editar.')
          : t('Solo se pueden editar las propuestas pendientes de revisión (esta está «{estado}»).', { estado })}
      >
        <TouchableOpacity style={styles.botonSuelto} onPress={() => router.replace(rutaEvento(evento._id))} accessibilityRole="button">
          <Text style={styles.botonPrincipalTexto}>{t('Ver el evento')}</Text>
        </TouchableOpacity>
      </Bloqueo>,
    );
  }
  return <Formulario key={evento?._id ?? 'nuevo'} evento={evento} admin={admin} titulo={titulo} />;
};

const Formulario = ({ evento, admin, titulo }: { evento: Evento | null; admin: boolean; titulo: string }) => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const { refreshUser } = useAuth();
  const [form, setForm] = useState<FormEvento>(() => aFormularioEvento(evento));
  const [actual, setActual] = useState<Evento | null>(evento); // última respuesta de la API (null si aún no existe)
  const [portada, setPortada] = useState<ArchivoLocal | null>(null); // elegida y sin subir
  const [quitarPortada, setQuitarPortada] = useState(false);
  const [fallo, setFallo] = useState(false); // la portada guardada no se pudo mostrar
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fechasAbiertas, setFechasAbiertas] = useState(false);
  const imagen = useSubidaImagen('evento');
  const scroll = useRef<ScrollView>(null);

  const online = form.modality === 'online';
  const guardada = puntoSede(actual);
  const idiomas = useMemo(() => opcionesIdioma(form.languages), [form.languages]);
  const urlGuardada = quitarPortada || !esUrl(actual?.coverImage) ? '' : actual?.coverImage ?? '';
  const vistaPortada = portada?.uri || urlGuardada;
  const cambios = hayCambiosEvento(form, actual) || Boolean(portada) || quitarPortada;
  const textoBoton = actual ? t('Guardar cambios') : admin ? t('Publicar evento') : t('Enviar propuesta');

  // Salir con cambios sin guardar pide confirmación (botón atrás, gesto o el del sistema).
  const salirSinPreguntar = useRef(false);
  const cambiosRef = useRef(cambios);
  cambiosRef.current = cambios;
  useEffect(
    () =>
      navigation.addListener('beforeRemove', (e) => {
        if (salirSinPreguntar.current || !cambiosRef.current) return;
        e.preventDefault();
        Alert.alert(t('Cambios sin guardar'), t('¿Salir sin guardar el evento?'), [
          { text: t('Seguir editando'), style: 'cancel' },
          { text: t('Salir'), style: 'destructive', onPress: () => navigation.dispatch(e.data.action) },
        ]);
      }),
    [navigation],
  );

  const cambiar = <K extends keyof FormEvento>(campo: K, valor: FormEvento[K]) => {
    setError(null);
    setForm((f) => ({ ...f, [campo]: valor }));
  };
  const texto = (campo: keyof FormEvento) => (valor: string) => cambiar(campo, valor as never);
  const elegirLugar = useCallback((lugar: Lugar) => setForm((f) => ({ ...f, ...cambiosPorLugar(f, lugar) })), []);

  const elegirPortada = async () => {
    const origen = await preguntarOrigen(t('Portada del evento'));
    if (!origen) return;
    const archivo = await imagen.seleccionar(origen);
    if (!archivo) return;
    setError(null);
    setQuitarPortada(false);
    setPortada(archivo);
  };
  const quitar = () => {
    setPortada(null);
    if (esUrl(actual?.coverImage)) setQuitarPortada(true);
  };

  const terminar = (guardado: Evento, nuevo: boolean) => {
    avisarCambioPropuestas(nuevo);
    salirSinPreguntar.current = true;
    const pendiente = guardado.status === 'pendiente';
    const [cabecera, mensaje] = pendiente
      ? nuevo
        ? [t('Propuesta enviada'), t('Un administrador la revisará antes de publicarla y te avisaremos por correo. Mientras tanto puedes verla, editarla o retirarla en «Mis propuestas».')]
        : [t('Cambios guardados'), t('Tu propuesta sigue pendiente de revisión.')]
      : nuevo
        ? [t('Evento publicado'), t('Ya aparece en la lista de eventos.')]
        : [t('Cambios guardados'), ''];
    Alert.alert(cabecera, mensaje || undefined);
    router.back();
  };

  const guardar = async () => {
    if (guardando || imagen.ocupado) return;
    const problema = validarEvento(form, { hoy: hoyUTC(), original: actual ? aFormularioEvento(actual) : null });
    if (problema) {
      setError(problema);
      return;
    }
    setGuardando(true);
    setError(null);
    const nuevo = !evento;
    let guardado = actual;
    try {
      if (!actual) guardado = await eventosService.proponer(datosEvento(form));
      else if (hayCambiosEvento(form, actual)) guardado = await eventosService.editar(actual._id, datosEvento(form, guardada));
    } catch (e) {
      const code = (e as { code?: string } | null)?.code;
      if (code === 'NO_VERIFICADO' || code === 'EMAIL_NO_VERIFICADO') refreshUser().catch(() => {});
      setError(mensajeErrorPropuesta(e));
      if (actual && debeRecargarPropuesta(e)) {
        // Lo ha revisado un administrador o ya no se puede editar: se avisa a las listas.
        avisarCambioPropuestas();
      }
      setGuardando(false);
      return;
    }
    if (!guardado) {
      setGuardando(false);
      return;
    }
    setActual(guardado);
    const idGuardado = guardado._id;
    try {
      if (portada) {
        const conPortada = await imagen.subir(portada, (archivo, opciones) => eventosService.subirPortada(idGuardado, archivo, opciones));
        if (!conPortada) {
          // Los datos ya están guardados: el formulario sigue abierto (ya como edición) para reintentar.
          setForm(aFormularioEvento(guardado));
          avisarCambioPropuestas(nuevo);
          setError(t('El evento se ha guardado, pero la portada no. Vuelve a intentarlo o quítala.'));
          return;
        }
        guardado = conPortada;
      } else if (quitarPortada && esUrl(guardado.coverImage)) {
        guardado = await eventosService.quitarPortada(guardado._id);
      }
    } catch (e) {
      setForm(aFormularioEvento(guardado));
      avisarCambioPropuestas(nuevo);
      setError(t('El evento se ha guardado, pero la portada no: {detalle}', { detalle: mensajeErrorPropuesta(e) }));
      return;
    } finally {
      setGuardando(false);
    }
    terminar(guardado, nuevo);
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />
      <Cabecera titulo={titulo} alVer={actual ? () => router.push(rutaEvento(actual._id)) : undefined} />

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView ref={scroll} style={styles.flex} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.info}>
            <Ionicons name={admin ? 'megaphone-outline' : 'time-outline'} size={20} color={Colors.primaryDark} />
            <Text style={styles.infoTexto}>
              {admin
                ? t('Como administrador, el evento se publica directamente (si editas uno publicado, sigue publicado).')
                : t('Tu propuesta quedará pendiente hasta que un administrador la revise. Te avisaremos por correo cuando se publique.')}
            </Text>
          </View>
          {actual && !evento ? (
            <Text style={styles.avisoCampo}>
              {t('El evento ya está guardado ({estado}): solo falta la portada. Vuelve a intentarlo o quítala.', { estado: (TEXTO_ESTADO_EVENTO[actual.status] ?? actual.status).toLowerCase() })}
            </Text>
          ) : null}

          <Seccion titulo={t('El evento')}>
            <Campo
              etiqueta={t('Título')}
              value={form.title}
              onChangeText={texto('title')}
              maxLength={LIMITES_EVENTO.title}
              placeholder={t('Congreso Nacional de…')}
            />
            <Opciones etiqueta={t('Tipo')} opciones={tipos()} elegida={form.type} alPulsar={(tipo) => cambiar('type', tipo)} />
            <Opciones etiqueta={t('Modalidad')} opciones={modalidades()} elegida={form.modality} alPulsar={(m) => cambiar('modality', m)} />
            <View style={styles.campo}>
              <Text style={styles.etiqueta}>{t('Fechas')}</Text>
              <TouchableOpacity
                style={styles.botonFechas}
                onPress={() => setFechasAbiertas(true)}
                accessibilityRole="button"
                accessibilityLabel={t('Fechas: {fechas}', { fechas: textoDiasEvento(form.startDate, form.endDate) || t('sin elegir') })}
                accessibilityHint={t('Abre el calendario')}
              >
                <Ionicons name="calendar-outline" size={20} color={Colors.primaryDark} />
                <Text style={[styles.botonFechasTexto, !form.startDate && styles.sinElegir]}>
                  {textoDiasEvento(form.startDate, form.endDate) || t('Elige el primer y el último día')}
                </Text>
              </TouchableOpacity>
              <Text style={styles.ayuda}>{t('El último día está incluido. Si dura un solo día, elige solo ese. Como mucho {n} días.', { n: MAX_DIAS_EVENTO })}</Text>
            </View>
            <Campo
              etiqueta={t('Descripción (opcional)')}
              value={form.description}
              onChangeText={texto('description')}
              maxLength={LIMITES_EVENTO.description}
              contador={LIMITES_EVENTO.description}
              placeholder={t('Programa, a quién va dirigido, inscripción…')}
              multiline
            />
          </Seccion>

          <Seccion titulo={t('A quién va dirigido')}>
            <View style={styles.campo}>
              <SelectorEspecialidades
                valores={form.specialties}
                onChange={(v) => cambiar('specialties', v)}
                etiqueta={t('Especialidades (opcional)')}
                ayuda={t('Déjalo vacío si es para cualquier especialidad.')}
                textoError={t('No se pudieron cargar las especialidades: puedes enviar el evento sin ellas.')}
                max={MAX_ESPECIALIDADES_EVENTO}
              />
            </View>
            <View style={styles.campo}>
              <SelectorLista
                etiqueta={t('Idiomas (opcional)')}
                titulo={t('Idiomas')}
                valores={form.languages}
                onChange={(v) => cambiar('languages', v)}
                opciones={idiomas}
                max={MAX_IDIOMAS_EVENTO}
                nombre={nombreIdioma}
                ayuda={t('En qué idiomas son las sesiones.')}
                textoAnadir={t('Añadir idioma')}
                textoBuscar={t('Buscar idioma')}
                textoVacio={t('No hay idiomas con ese nombre.')}
              />
            </View>
            <Campo
              etiqueta={t('Organiza (opcional)')}
              value={form.organizer}
              onChangeText={texto('organizer')}
              maxLength={LIMITES_EVENTO.organizer}
              placeholder={t('Sociedad científica, hospital…')}
            />
            <Campo
              etiqueta={t('Web oficial (opcional)')}
              value={form.website}
              onChangeText={texto('website')}
              maxLength={LIMITES_EVENTO.website}
              placeholder="https://…"
              keyboardType="url"
              autoCapitalize="none"
              autoCorrect={false}
              ayuda={t('Dirección completa que empiece por https://')}
            />
          </Seccion>

          <Seccion titulo={t('Sede')}>
            {online ? (
              <Text style={styles.textoTenue}>{t('Evento solo online: no tiene sede ni aparece en el mapa.')}</Text>
            ) : (
              <>
                <Campo
                  etiqueta={t('Nombre de la sede (opcional)')}
                  value={form.venue}
                  onChangeText={texto('venue')}
                  maxLength={LIMITES_EVENTO.venue}
                  placeholder={t('Palacio de congresos, hospital, hotel…')}
                />
                <Campo
                  etiqueta={t('Dirección de la sede (opcional)')}
                  value={form.address}
                  onChangeText={texto('address')}
                  maxLength={LIMITES_EVENTO.address}
                  autoComplete="off"
                />
                <View style={styles.filaDos}>
                  <View style={styles.flex}>
                    <Campo etiqueta={t('Ciudad')} value={form.city} onChangeText={texto('city')} maxLength={LIMITES_EVENTO.city} autoComplete="off" />
                  </View>
                  <View style={styles.flex}>
                    <Campo etiqueta={t('País')} value={form.country} onChangeText={texto('country')} maxLength={LIMITES_EVENTO.country} autoComplete="off" />
                  </View>
                </View>
                <SelectorUbicacion
                  valor={form.location}
                  guardada={guardada}
                  zona={null}
                  alCambiar={(p) => cambiar('location', p)}
                  alElegirLugar={elegirLugar}
                  textos={textosSede()}
                  nota={notaUbicacionEvento({ punto: form.location, guardada, nuevo: !actual })}
                />
              </>
            )}
          </Seccion>

          <Seccion titulo={t('Portada (opcional)')}>
            <View style={styles.portada}>
              {vistaPortada && !(fallo && !portada) ? (
                <Image
                  source={{ uri: vistaPortada }}
                  style={styles.portadaImagen}
                  resizeMode="cover"
                  onError={() => setFallo(true)}
                  accessibilityLabel={portada ? t('Portada elegida (sin guardar)') : t('Portada actual del evento')}
                />
              ) : (
                <View style={[styles.portadaImagen, styles.portadaVacia]}>
                  <Ionicons name="image-outline" size={40} color={Colors.accent} />
                </View>
              )}
            </View>
            <Text style={styles.ayuda}>{t('Una imagen apaisada (16:9) queda mejor. Se reduce antes de subirla.')}</Text>
            <View style={styles.botonesFila}>
              <TouchableOpacity style={styles.botonSecundarioPeq} onPress={elegirPortada} disabled={imagen.ocupado || guardando} accessibilityRole="button">
                <Ionicons name="image-outline" size={18} color={Colors.primaryDark} />
                <Text style={styles.botonSecundarioTexto}>{vistaPortada ? t('Cambiar portada') : t('Elegir portada')}</Text>
              </TouchableOpacity>
              {vistaPortada ? (
                <TouchableOpacity style={styles.botonSecundarioPeq} onPress={quitar} disabled={imagen.ocupado || guardando} accessibilityRole="button">
                  <Ionicons name="trash-outline" size={18} color={Colors.primaryDark} />
                  <Text style={styles.botonSecundarioTexto}>{t('Quitar')}</Text>
                </TouchableOpacity>
              ) : null}
            </View>
            {portada || quitarPortada ? <Text style={styles.ayuda}>{t('Se guardará al pulsar «{boton}».', { boton: textoBoton })}</Text> : null}
            <ProgresoSubida {...imagen} que={t('la portada')} />
          </Seccion>
        </ScrollView>

        <View style={[styles.pie, { paddingBottom: insets.bottom + 12 }]}>
          {error ? (
            <View style={styles.cajaError} accessibilityRole="alert">
              <Ionicons name="alert-circle-outline" size={20} color={Colors.error} />
              <Text style={styles.error}>{error}</Text>
            </View>
          ) : null}
          <TouchableOpacity
            style={[styles.botonPrincipal, (guardando || imagen.ocupado || (actual && !cambios)) && styles.inactivo]}
            onPress={guardar}
            disabled={guardando || imagen.ocupado || Boolean(actual && !cambios)}
            accessibilityRole="button"
          >
            {guardando ? <ActivityIndicator color={Colors.textLight} /> : (
              <Text style={styles.botonPrincipalTexto}>{actual && !cambios ? t('Sin cambios') : textoBoton}</Text>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>

      <SelectorFechas
        visible={fechasAbiertas}
        valor={{ from: form.startDate, to: form.endDate }}
        hoy={hoyLocal()}
        titulo={t('Fechas del evento')}
        maxNoches={MAX_DIAS_EVENTO - 1}
        mesesVista={24}
        textoInicio={t('Elige el primer día')}
        textoFin={t('Ahora elige el último día, o aplica si dura un solo día.')}
        textoDemasiadas={t('Un evento puede durar como mucho {n} días.', { n: MAX_DIAS_EVENTO })}
        elegir={elegirDiaEventos}
        resumir={textoDiasEvento}
        admiteSoloInicio
        nombresDia={[t('primer día'), t('último día')]}
        alCerrar={() => setFechasAbiertas(false)}
        alAplicar={({ from, to }) => {
          setFechasAbiertas(false);
          setError(null);
          setForm((f) => ({ ...f, startDate: from, endDate: from ? to || from : '' }));
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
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
    flexShrink: 1,
    color: Colors.text,
    fontSize: 18,
    fontWeight: '700',
  },
  cargando: {
    marginTop: 48,
  },
  estado: {
    alignItems: 'center',
    gap: 12,
    padding: 32,
  },
  estadoTitulo: {
    color: Colors.text,
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
  content: {
    padding: 16,
    paddingBottom: 32,
    gap: 4,
  },
  info: {
    flexDirection: 'row',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(139, 195, 74, 0.12)',
  },
  infoTexto: {
    flex: 1,
    color: Colors.text,
    fontSize: 14,
    lineHeight: 20,
  },
  seccion: {
    marginTop: 22,
  },
  seccionTitulo: {
    color: Colors.text,
    fontSize: 20,
    fontWeight: '700',
  },
  campo: {
    marginTop: 14,
  },
  etiqueta: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.text,
    marginBottom: 8,
  },
  entrada: {
    minHeight: Medidas.altoControl,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.divider,
    backgroundColor: Colors.surface,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 16,
    color: Colors.text,
  },
  entradaMultilinea: {
    minHeight: Medidas.altoMultilinea,
    textAlignVertical: 'top',
  },
  ayuda: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 6,
    lineHeight: 17,
  },
  filaDos: {
    flexDirection: 'row',
    gap: 12,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.divider,
    backgroundColor: Colors.surface,
    minHeight: Medidas.altoChip,
    justifyContent: 'center',
  },
  chipActivo: {
    backgroundColor: Colors.primaryDark,
    borderColor: Colors.primaryDark,
  },
  chipTexto: {
    color: Colors.text,
    fontSize: 14,
  },
  chipTextoActivo: {
    color: Colors.textLight,
    fontWeight: '600',
  },
  avisoCampo: {
    marginTop: 8,
    color: '#8D6E00',
    fontSize: 13,
    lineHeight: 18,
    padding: 10,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: 'rgba(255, 193, 7, 0.15)',
  },
  textoTenue: {
    color: Colors.textSecondary,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  botonFechas: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: Medidas.altoControl,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.divider,
    backgroundColor: Colors.surface,
  },
  botonFechasTexto: {
    flex: 1,
    color: Colors.text,
    fontSize: 15,
    textAlign: 'left',
  },
  sinElegir: {
    color: Colors.textSecondary,
  },
  portada: {
    marginTop: 12,
    borderRadius: 12,
    overflow: 'hidden',
  },
  portadaImagen: {
    width: '100%',
    aspectRatio: 16 / 9,
    backgroundColor: Colors.surfaceGray,
  },
  portadaVacia: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  botonesFila: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 10,
    marginBottom: 8,
  },
  botonSecundarioPeq: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    height: Medidas.altoControlSm,
    borderRadius: Medidas.altoControlSm / 2,
    borderWidth: 1,
    borderColor: Colors.primaryDark,
  },
  botonSecundarioTexto: {
    color: Colors.primaryDark,
    fontSize: 15,
    fontWeight: '600',
  },
  pie: {
    paddingHorizontal: 16,
    paddingTop: 10,
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: Colors.divider,
    backgroundColor: Colors.background,
  },
  botonPrincipal: {
    height: Medidas.altoControl,
    borderRadius: Medidas.altoControl / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primaryDark,
  },
  botonSuelto: {
    paddingHorizontal: 24,
    height: Medidas.altoControl,
    borderRadius: Medidas.altoControl / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primaryDark,
  },
  botonPrincipalTexto: {
    color: Colors.textLight,
    fontSize: 16,
    fontWeight: '600',
  },
  inactivo: {
    opacity: 0.45,
  },
  cajaError: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 12,
    backgroundColor: 'rgba(244, 67, 54, 0.08)',
  },
  error: {
    flex: 1,
    color: Colors.error,
    fontSize: 14,
  },
});

export default EventFormScreen;
