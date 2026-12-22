import { Ionicons } from '@expo/vector-icons';
import * as NavigationBar from 'expo-navigation-bar';
import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
import AvisoVerificacion from '../../../components/AvisoVerificacion';
import CalendarioAnfitrion from '../../../components/CalendarioAnfitrion';
import FotosAlojamiento from '../../../components/FotosAlojamiento';
import SelectorFechas from '../../../components/SelectorFechas';
import SelectorLista from '../../../components/SelectorLista';
import SelectorUbicacion from '../../../components/SelectorUbicacion';
import Colors from '../../../constants/Colors';
import { AREA_TOQUE_SM, Medidas } from '../../../constants/Medidas';
import { useAuth } from '../../../context/AuthContext';
import { alojamientosService } from '../../../services/alojamientos';
import { mensajeDeError } from '../../../services/errores';
import { NORMAS, SERVICIOS, TIPOS_ALOJAMIENTO, type AlojamientoPropio, type Norma, type Servicio } from '../../../types';
import { TEXTO_NORMA, textoFechasOfrecidas } from '../../../utils/alojamiento';
import {
  aFormulario, alternar, datosAlojamiento, esNoVerificado, FORM_NUEVO, type FormAlojamiento, hayCambios, LIMITES, MAX_HUESPEDES,
  MAX_IDIOMAS, MAX_NOCHES, normalizarHora, type Paso, PASOS, validarAlojamiento, validarPaso, zonaPublica,
} from '../../../utils/anfitrion';
import { hoyLocal, TEXTO_SERVICIO } from '../../../utils/busqueda';
import { estadoVerificacion, nombreIdioma, opcionesIdioma } from '../../../utils/perfil';
import { idDeRuta, TEXTO_TIPO_ALOJAMIENTO } from '../../../utils/perfilPublico';
import { porIdioma, t } from '../../../i18n';
import { rutaAlojamiento } from '../../search/navegacion';

// Alta y edición de un alojamiento propio (F2.11), como el formulario de «Anfitrión» de la web
// (F2.07) dividido en pasos para el móvil: Lo básico · Dónde · Servicios y normas · Estancias · Fotos.
// - Alta (`/mis-alojamientos/nuevo`): «Siguiente» valida cada paso; en Estancias, «Publicar» crea
//   el alojamiento (POST /listings; 403 NO_VERIFICADO → se recarga el perfil y sale el aviso) y
//   pasa a Fotos, que necesitan que exista.
// - Edición (`/mis-alojamientos/<id>`): los pasos se recorren libremente y «Guardar cambios»
//   guarda todo el formulario (PUT /listings/:id); si algo no vale, salta al paso del error.
// - Las fotos se guardan al momento (FotosAlojamiento). Salir con cambios sin guardar pregunta.
// - Ubicación en el mapa (F2.12, SelectorUbicacion): la posición exacta va con el resto del
//   formulario (`exactLocation`; null la quita). Los bloqueos del calendario (F2.12,
//   CalendarioAnfitrion) se guardan al momento, como las fotos, y solo con el alojamiento ya publicado.
// Los campos están definidos fuera de la pantalla (dentro, el teclado se cierra en cada tecla).

const UBICACION_DISPONIBLE = true; // F2.12: marcar la posición en el mapa (chincheta)
const CALENDARIO_DISPONIBLE = true; // F2.12: bloquear fechas

const TIPOS = porIdioma(() => TIPOS_ALOJAMIENTO.map((tipo) => ({ valor: tipo, texto: TEXTO_TIPO_ALOJAMIENTO[tipo] })));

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
      {...props}
    />
    {ayuda || contador ? (
      <Text style={styles.ayuda}>{[ayuda, contador ? t('{n}/{max} caracteres.', { n: (value ?? '').length, max: contador }) : ''].filter(Boolean).join(' ')}</Text>
    ) : null}
  </View>
);

const Contador = ({ etiqueta, valor, min, max, onChange, ayuda }: {
  etiqueta: string;
  valor: string;
  min: number;
  max: number;
  onChange: (v: string) => void;
  ayuda?: string;
}) => {
  const n = Number.isInteger(Number(valor)) ? Number(valor) : min;
  const poner = (v: number) => onChange(String(Math.min(max, Math.max(min, v))));
  return (
    <View style={styles.campo}>
      <Text style={styles.etiqueta}>{etiqueta}</Text>
      <View style={styles.contador}>
        <TouchableOpacity
          style={[styles.contadorBoton, n <= min && styles.inactivo]}
          onPress={() => poner(n - 1)}
          disabled={n <= min}
          accessibilityRole="button"
          accessibilityLabel={t('Menos: {etiqueta}', { etiqueta })}
        >
          <Ionicons name="remove" size={22} color={Colors.text} />
        </TouchableOpacity>
        <Text style={styles.contadorValor} accessibilityLabel={`${etiqueta}: ${n}`}>{String(n)}</Text>
        <TouchableOpacity
          style={[styles.contadorBoton, n >= max && styles.inactivo]}
          onPress={() => poner(n + 1)}
          disabled={n >= max}
          accessibilityRole="button"
          accessibilityLabel={t('Más: {etiqueta}', { etiqueta })}
        >
          <Ionicons name="add" size={22} color={Colors.text} />
        </TouchableOpacity>
      </View>
      {ayuda ? <Text style={styles.ayuda}>{ayuda}</Text> : null}
    </View>
  );
};

// Chips de opciones: una (radio) o varias (checkbox).
const Opciones = <T extends string>({ etiqueta, opciones, elegidas, alPulsar, unica = false }: {
  etiqueta: string;
  opciones: { valor: T; texto: string }[];
  elegidas: readonly T[];
  alPulsar: (valor: T) => void;
  unica?: boolean;
}) => (
  <View style={styles.campo}>
    <Text style={styles.etiqueta}>{etiqueta}</Text>
    <View style={styles.chips}>
      {opciones.map((o) => {
        const activa = elegidas.includes(o.valor);
        return (
          <TouchableOpacity
            key={o.valor}
            style={[styles.chip, activa && styles.chipActivo]}
            hitSlop={AREA_TOQUE_SM}
            onPress={() => alPulsar(o.valor)}
            accessibilityRole={unica ? 'radio' : 'checkbox'}
            accessibilityState={unica ? { selected: activa } : { checked: activa }}
          >
            {activa ? <Ionicons name="checkmark" size={16} color={Colors.textLight} /> : null}
            <Text style={[styles.chipTexto, activa && styles.chipTextoActivo]}>{o.texto}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  </View>
);

const Proximamente = ({ icono, titulo, texto }: { icono: keyof typeof Ionicons.glyphMap; titulo: string; texto: string }) => (
  <View style={styles.proximamente}>
    <Ionicons name={icono} size={22} color={Colors.primaryDark} />
    <View style={styles.flex}>
      <Text style={styles.proximamenteTitulo}>{titulo}</Text>
      <Text style={styles.textoTenue}>{texto}</Text>
    </View>
  </View>
);

// Barra de pasos: se desplaza sola para que el paso actual se vea siempre.
const BarraPasos = ({ actual, alElegir, disponible }: {
  actual: number;
  alElegir: (i: number) => void;
  disponible: (i: number) => boolean;
}) => {
  const barra = useRef<ScrollView>(null);
  const posiciones = useRef<number[]>([]);
  useEffect(() => {
    barra.current?.scrollTo({ x: Math.max(0, (posiciones.current[actual] ?? 0) - 12), animated: true });
  }, [actual]);
  return (
    <ScrollView ref={barra} horizontal showsHorizontalScrollIndicator={false} style={styles.barraPasos} contentContainerStyle={styles.pasos}>
      {PASOS.map((p, i) => {
        const activo = i === actual;
        const puede = disponible(i);
        return (
          <TouchableOpacity
            key={p.id}
            onLayout={(e) => { posiciones.current[i] = e.nativeEvent.layout.x; }}
            style={[styles.paso, activo && styles.pasoActivo, !puede && styles.inactivo]}
            onPress={() => alElegir(i)}
            disabled={!puede || activo}
            accessibilityRole="tab"
            accessibilityState={{ selected: activo, disabled: !puede }}
            accessibilityLabel={t('Paso {n} de {total}: {titulo}', { n: i + 1, total: PASOS.length, titulo: p.titulo })}
          >
            <Text style={[styles.pasoNumero, activo && styles.pasoNumeroActivo]}>{String(i + 1)}</Text>
            <Text style={[styles.pasoTexto, activo && styles.pasoTextoActivo]}>{p.titulo}</Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
};

const ListingFormScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const { user, refreshUser, isLoading, isAuthenticated } = useAuth();
  const parametro = useLocalSearchParams<{ id?: string }>().id;
  const esNuevo = parametro === 'nuevo';
  const idRuta = esNuevo ? null : idDeRuta(parametro);

  const [actual, setActual] = useState<AlojamientoPropio | null>(null);
  const [form, setForm] = useState<FormAlojamiento>(FORM_NUEVO);
  const [cargando, setCargando] = useState(!esNuevo);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [paso, setPaso] = useState(0);
  const [visitado, setVisitado] = useState(0);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState('');
  const [fechasAbiertas, setFechasAbiertas] = useState(false);
  const scroll = useRef<ScrollView>(null);

  const verificado = estadoVerificacion(user) === 'verificado';
  const id = actual?._id ?? null;
  const cambios = hayCambios(form, actual);
  const idiomas = useMemo(() => opcionesIdioma(form.languages), [form.languages]);
  const hoy = hoyLocal();
  const pasoActual: Paso = PASOS[paso].id;
  const conflictoMascotas = form.quickRules.includes('no_mascotas') && form.amenities.includes('admite_mascotas');

  // Abierta por deep link sin sesión: al login.
  useEffect(() => {
    if (!isLoading && !isAuthenticated) router.replace('/login');
  }, [isLoading, isAuthenticated]);

  useEffect(() => {
    if (Platform.OS === 'android') {
      NavigationBar.setBackgroundColorAsync(Colors.background).catch(() => {});
      NavigationBar.setButtonStyleAsync('dark').catch(() => {});
    }
  }, []);

  // Edición: el alojamiento se lee de GET /listings/mine (así solo se editan los propios).
  const cargar = async (): Promise<void> => {
    if (!idRuta) {
      setCargando(false);
      setErrorCarga(t('Este alojamiento no existe o no es tuyo.'));
      return;
    }
    setCargando(true);
    setErrorCarga(null);
    try {
      const mio = (await alojamientosService.mios()).find((a) => a._id === idRuta);
      if (!mio) {
        setErrorCarga(t('Este alojamiento no existe o no es tuyo.'));
        return;
      }
      setActual(mio);
      setForm(aFormulario(mio));
    } catch (e) {
      setErrorCarga(mensajeDeError(e, t('No se pudo cargar el alojamiento.')));
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    if (!esNuevo && isAuthenticated) cargar();
    // Solo al abrir (o al tener sesión).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated]);

  // Recarga lo guardado sin tocar lo que se está escribiendo (p. ej. fotos cambiadas desde la web).
  const recargarFotos = async () => {
    if (!id) return;
    const mio = (await alojamientosService.mios()).find((a) => a._id === id);
    if (mio) setActual(mio);
  };

  // Salir con cambios sin guardar pide confirmación (botón atrás, gesto o el del sistema).
  const salirSinPreguntar = useRef(false);
  const cambiosRef = useRef(cambios);
  cambiosRef.current = cambios;
  useEffect(
    () =>
      navigation.addListener('beforeRemove', (e) => {
        if (salirSinPreguntar.current || !cambiosRef.current) return;
        e.preventDefault();
        Alert.alert(t('Cambios sin guardar'), t('¿Salir sin guardar los cambios?'), [
          { text: t('Seguir editando'), style: 'cancel' },
          { text: t('Salir'), style: 'destructive', onPress: () => navigation.dispatch(e.data.action) },
        ]);
      }),
    [navigation],
  );

  const cambiar = <K extends keyof FormAlojamiento>(campo: K, valor: FormAlojamiento[K]) => {
    setError(null);
    setAviso('');
    setForm((f) => ({ ...f, [campo]: valor }));
  };
  const texto = (campo: keyof FormAlojamiento) => (valor: string) => cambiar(campo, valor as never);

  const irA = (i: number) => {
    setError(null);
    setAviso('');
    setPaso(i);
    setVisitado((v) => Math.max(v, i));
    scroll.current?.scrollTo({ y: 0, animated: false });
  };

  // En el alta solo se puede ir a los pasos ya vistos (las fotos, cuando ya está publicado);
  // editando, a cualquiera.
  const pasoDisponible = (i: number) => Boolean(id) || (i <= visitado && PASOS[i].id !== 'fotos');

  const siguiente = () => {
    const fallo = validarPaso(form, pasoActual);
    if (fallo) {
      setError(fallo);
      return;
    }
    irA(paso + 1);
  };

  const guardar = async () => {
    if (guardando) return;
    const fallo = validarAlojamiento(form);
    if (fallo) {
      const i = PASOS.findIndex((p) => p.id === fallo.paso);
      if (i !== paso) irA(i);
      setError(fallo.mensaje);
      return;
    }
    setGuardando(true);
    setError(null);
    setAviso('');
    try {
      const datos = datosAlojamiento(form);
      if (id) {
        const guardado = await alojamientosService.editar(id, datos);
        setActual(guardado);
        setForm(aFormulario(guardado));
        setAviso(t('Cambios guardados.'));
      } else {
        const creado = await alojamientosService.crear({ ...datos, isActive: true });
        setActual(creado);
        setForm(aFormulario(creado));
        router.setParams({ id: creado._id });
        irA(PASOS.findIndex((p) => p.id === 'fotos'));
        setAviso(t('¡Alojamiento publicado! Ahora añade algunas fotos: la primera será la portada.'));
      }
    } catch (e) {
      if (esNoVerificado(e)) refreshUser().catch(() => {});
      setError(mensajeDeError(e, id ? t('No se pudieron guardar los cambios. Inténtalo de nuevo.') : t('No se pudo publicar el alojamiento. Inténtalo de nuevo.')));
    } finally {
      setGuardando(false);
    }
  };

  const terminar = () => {
    salirSinPreguntar.current = !cambios;
    router.back();
  };

  const fechasOfrecidas = textoFechasOfrecidas({ availableFrom: form.availableFrom || null, availableTo: form.availableTo || null });

  const contenidoPaso = () => {
    switch (pasoActual) {
      case 'basico':
        return (
          <>
            <Campo
              etiqueta={t('Título')}
              value={form.title}
              onChangeText={texto('title')}
              maxLength={LIMITES.title}
              contador={LIMITES.title}
              placeholder={t('Habitación luminosa cerca del hospital')}
            />
            <Opciones etiqueta={t('Tipo de alojamiento')} opciones={TIPOS} elegidas={[form.type]} alPulsar={(tipo) => cambiar('type', tipo)} unica />
            <Contador etiqueta={t('Huéspedes como máximo')} valor={form.maxGuests} min={1} max={MAX_HUESPEDES} onChange={texto('maxGuests')} />
            <Campo
              etiqueta={t('Descripción')}
              value={form.description}
              onChangeText={texto('description')}
              maxLength={LIMITES.description}
              contador={LIMITES.description}
              placeholder={t('Cómo es la casa, qué incluye, cómo es el barrio…')}
              multiline
            />
          </>
        );
      case 'lugar':
        return (
          <>
            <Campo etiqueta={t('Ciudad')} value={form.city} onChangeText={texto('city')} maxLength={LIMITES.city} autoComplete="off" />
            <Campo etiqueta={t('País')} value={form.country} onChangeText={texto('country')} maxLength={LIMITES.country} autoComplete="off" />
            <Campo etiqueta={t('Zona o barrio (opcional)')} value={form.zone} onChangeText={texto('zone')} maxLength={LIMITES.zone} autoComplete="off" />
            <Campo
              etiqueta={t('Cerca de (opcional)')}
              value={form.nearby}
              onChangeText={texto('nearby')}
              maxLength={LIMITES.nearby}
              placeholder={t('Hospitales, recintos de congresos…')}
              ayuda={t('Lo ve todo el mundo: no escribas aquí la dirección exacta (va más abajo).')}
              autoComplete="off"
            />
            <Campo
              etiqueta={t('Dirección exacta (opcional)')}
              value={form.address}
              onChangeText={texto('address')}
              maxLength={LIMITES.address}
              placeholder={t('Calle, número, piso y puerta')}
              ayuda={t('Privada: solo la verá el huésped cuando confirme su estancia.')}
              autoComplete="street-address"
            />
            <Campo
              etiqueta={t('Instrucciones de llegada (opcional)')}
              value={form.arrivalInstructions}
              onChangeText={texto('arrivalInstructions')}
              maxLength={LIMITES.arrivalInstructions}
              contador={LIMITES.arrivalInstructions}
              placeholder={t('Dónde recoger las llaves, cómo entrar, aparcamiento…')}
              ayuda={t('También privadas: solo las ve el huésped con la estancia confirmada o en curso.')}
              multiline
            />
            {UBICACION_DISPONIBLE ? (
              <SelectorUbicacion
                valor={form.exactLocation}
                guardada={actual?.exactLocation ?? null}
                zona={zonaPublica(actual)}
                alCambiar={(p) => cambiar('exactLocation', p)}
              />
            ) : (
              <Proximamente
                icono="map-outline"
                titulo={t('Ubicación en el mapa')}
                texto={actual?.exactLocation
                  ? t('Ya tiene la ubicación marcada. Muy pronto podrás cambiarla desde aquí; mientras tanto, puedes hacerlo desde la web. Los demás solo ven una zona aproximada.')
                  : t('Muy pronto podrás marcarla aquí; mientras tanto, puedes hacerlo desde la web. Sin ubicación, el alojamiento sale al buscar por ciudad, pero no en el mapa. Los demás solo verán una zona aproximada.')}
              />
            )}
          </>
        );
      case 'normas':
        return (
          <>
            <Opciones
              etiqueta={t('Servicios')}
              opciones={SERVICIOS.map((s) => ({ valor: s, texto: TEXTO_SERVICIO[s] }))}
              elegidas={form.amenities}
              alPulsar={(s: Servicio) => cambiar('amenities', alternar(form.amenities, s))}
            />
            <Opciones
              etiqueta={t('Normas')}
              opciones={NORMAS.map((n) => ({ valor: n, texto: TEXTO_NORMA[n] }))}
              elegidas={form.quickRules}
              alPulsar={(n: Norma) => cambiar('quickRules', alternar(form.quickRules, n))}
            />
            {conflictoMascotas ? (
              <Text style={styles.avisoCampo} accessibilityRole="alert">{t('«Sin mascotas» no puede ir con el servicio «Admite mascotas».')}</Text>
            ) : null}
            <Campo
              etiqueta={t('Normas de la casa (opcional)')}
              value={form.houseRules}
              onChangeText={texto('houseRules')}
              maxLength={LIMITES.houseRules}
              contador={LIMITES.houseRules}
              placeholder={t('Horarios de silencio, uso de la cocina, llaves…')}
              multiline
            />
            <View style={styles.filaDos}>
              <View style={styles.flex}>
                <Campo
                  etiqueta={t('Llegada a partir de')}
                  value={form.checkInTime}
                  onChangeText={texto('checkInTime')}
                  onEndEditing={() => cambiar('checkInTime', normalizarHora(form.checkInTime))}
                  placeholder="15:00"
                  keyboardType="numbers-and-punctuation"
                  maxLength={5}
                />
              </View>
              <View style={styles.flex}>
                <Campo
                  etiqueta={t('Salida antes de')}
                  value={form.checkOutTime}
                  onChangeText={texto('checkOutTime')}
                  onEndEditing={() => cambiar('checkOutTime', normalizarHora(form.checkOutTime))}
                  placeholder="11:00"
                  keyboardType="numbers-and-punctuation"
                  maxLength={5}
                />
              </View>
            </View>
            <Text style={styles.ayuda}>{t('Opcional. Formato de 24 horas (HH:MM).')}</Text>
            <View style={styles.selector}>
              <SelectorLista
                etiqueta={t('Idiomas que hablas con los huéspedes')}
                titulo={t('Idiomas')}
                valores={form.languages}
                onChange={(v) => cambiar('languages', v)}
                opciones={idiomas}
                max={MAX_IDIOMAS}
                nombre={nombreIdioma}
                textoAnadir={t('Añadir idioma')}
                textoBuscar={t('Buscar idioma')}
                textoVacio={t('No hay idiomas con ese nombre.')}
              />
            </View>
          </>
        );
      case 'estancias':
        return (
          <>
            <Contador etiqueta={t('Noches mínimas por estancia')} valor={form.minNights} min={1} max={MAX_NOCHES} onChange={texto('minNights')} />
            <Contador
              etiqueta={t('Noches máximas por estancia')}
              valor={form.maxNights}
              min={1}
              max={MAX_NOCHES}
              onChange={texto('maxNights')}
              ayuda={t('Entre 1 y {max} noches.', { max: MAX_NOCHES })}
            />
            <View style={styles.campo}>
              <Text style={styles.etiqueta}>{t('Fechas en que lo ofreces')}</Text>
              <TouchableOpacity style={styles.botonFechas} onPress={() => setFechasAbiertas(true)} accessibilityRole="button" accessibilityHint={t('Abre el calendario')}>
                <Ionicons name="calendar-outline" size={20} color={Colors.primaryDark} />
                <Text style={styles.botonFechasTexto}>{fechasOfrecidas || t('Siempre (sin fechas límite)')}</Text>
              </TouchableOpacity>
              {fechasOfrecidas ? (
                <TouchableOpacity
                  onPress={() => {
                    cambiar('availableFrom', '');
                    cambiar('availableTo', '');
                  }}
                  accessibilityRole="button"
                  hitSlop={8}
                >
                  <Text style={styles.enlace}>{t('Quitar las fechas')}</Text>
                </TouchableOpacity>
              ) : null}
              <Text style={styles.ayuda}>{t('Elige el primer día de llegada y el último de salida. Sin fechas, se puede solicitar cualquier día.')}</Text>
            </View>
            {!CALENDARIO_DISPONIBLE ? (
              <Proximamente
                icono="calendar-clear-outline"
                titulo={t('Calendario y días bloqueados')}
                texto={t('Muy pronto podrás bloquear aquí los días en que no puedes recibir a nadie. Mientras tanto, puedes hacerlo desde la web.')}
              />
            ) : actual ? (
              <CalendarioAnfitrion hoy={hoy} alojamiento={actual} alCambiar={setActual} />
            ) : (
              <Proximamente
                icono="calendar-clear-outline"
                titulo={t('Calendario y días bloqueados')}
                texto={t('Cuando publiques el alojamiento podrás bloquear aquí los días en que no puedes recibir a nadie.')}
              />
            )}
          </>
        );
      case 'fotos':
        return actual ? (
          <FotosAlojamiento alojamiento={actual} alCambiar={setActual} recargar={recargarFotos} />
        ) : (
          <Text style={styles.textoTenue}>{t('Publica el alojamiento para añadir fotos.')}</Text>
        );
      default:
        return null;
    }
  };

  const titulo = id ? (esNuevo ? t('Nuevo alojamiento') : t('Editar alojamiento')) : t('Nuevo alojamiento');

  if (cargando || errorCarga) {
    return (
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <StatusBar style="dark" />
        <View style={styles.header}>
          <TouchableOpacity style={styles.headerBoton} onPress={() => router.back()} accessibilityRole="button" accessibilityLabel={t('Volver')}>
            <Ionicons name="arrow-back" size={24} color={Colors.text} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>{t('Editar alojamiento')}</Text>
          <View style={styles.headerHueco} />
        </View>
        {cargando ? (
          <ActivityIndicator style={styles.cargando} size="large" color={Colors.primary} />
        ) : (
          <View style={styles.estado}>
            <Ionicons name="alert-circle-outline" size={44} color={Colors.accent} />
            <Text style={styles.textoTenue}>{errorCarga}</Text>
            {idRuta ? (
              <TouchableOpacity style={styles.botonPrincipalSuelto} onPress={cargar} accessibilityRole="button">
                <Text style={styles.botonPrincipalTexto}>{t('Reintentar')}</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        )}
      </View>
    );
  }

  const enFotos = pasoActual === 'fotos';
  const ultimoDelAlta = !id && paso === PASOS.length - 2;

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />

      <View style={styles.header}>
        <TouchableOpacity style={styles.headerBoton} onPress={() => router.back()} accessibilityRole="button" accessibilityLabel={t('Volver')}>
          <Ionicons name="arrow-back" size={24} color={Colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{titulo}</Text>
        {id ? (
          <TouchableOpacity
            style={styles.headerBoton}
            onPress={() => router.push(rutaAlojamiento(id))}
            accessibilityRole="button"
            accessibilityLabel={t('Ver cómo lo ven los demás')}
          >
            <Ionicons name="eye-outline" size={22} color={Colors.text} />
          </TouchableOpacity>
        ) : (
          <View style={styles.headerHueco} />
        )}
      </View>

      <BarraPasos actual={paso} alElegir={irA} disponible={pasoDisponible} />

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          ref={scroll}
          style={styles.flex}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          {!id && !verificado ? <AvisoVerificacion accion={t('publicar un alojamiento')} /> : null}
          {actual && !actual.isActive ? (
            <Text style={styles.avisoCampo}>{t('Está desactivado: no sale en la búsqueda. Actívalo desde «Mis alojamientos».')}</Text>
          ) : null}
          <Text style={styles.pasoTitulo}>{`${paso + 1}. ${PASOS[paso].titulo}`}</Text>
          {contenidoPaso()}
        </ScrollView>

        <View style={[styles.pie, { paddingBottom: insets.bottom + 12 }]}>
          {aviso ? (
            <View style={styles.aviso} accessibilityLiveRegion="polite">
              <Ionicons name="checkmark-circle-outline" size={20} color={Colors.primaryDark} />
              <Text style={styles.avisoTexto}>{aviso}</Text>
            </View>
          ) : null}
          {error ? (
            <View style={styles.cajaError} accessibilityRole="alert">
              <Ionicons name="alert-circle-outline" size={20} color={Colors.error} />
              <Text style={styles.error}>{error}</Text>
            </View>
          ) : null}
          <View style={styles.pieBotones}>
            {!id && paso > 0 ? (
              <TouchableOpacity style={styles.botonSecundario} onPress={() => irA(paso - 1)} accessibilityRole="button">
                <Text style={styles.botonSecundarioTexto}>{t('Atrás')}</Text>
              </TouchableOpacity>
            ) : null}
            {enFotos ? (
              <TouchableOpacity style={styles.botonPrincipal} onPress={terminar} accessibilityRole="button">
                <Text style={styles.botonPrincipalTexto}>{t('Terminar')}</Text>
              </TouchableOpacity>
            ) : id ? (
              <TouchableOpacity
                style={[styles.botonPrincipal, (!cambios || guardando) && styles.inactivo]}
                onPress={guardar}
                disabled={!cambios || guardando}
                accessibilityRole="button"
              >
                {guardando ? <ActivityIndicator color={Colors.textLight} /> : (
                  <Text style={styles.botonPrincipalTexto}>{cambios ? t('Guardar cambios') : t('Sin cambios')}</Text>
                )}
              </TouchableOpacity>
            ) : ultimoDelAlta ? (
              <TouchableOpacity
                style={[styles.botonPrincipal, (guardando || !verificado) && styles.inactivo]}
                onPress={guardar}
                disabled={guardando || !verificado}
                accessibilityRole="button"
              >
                {guardando ? <ActivityIndicator color={Colors.textLight} /> : <Text style={styles.botonPrincipalTexto}>{t('Publicar')}</Text>}
              </TouchableOpacity>
            ) : (
              <TouchableOpacity style={styles.botonPrincipal} onPress={siguiente} accessibilityRole="button">
                <Text style={styles.botonPrincipalTexto}>{t('Siguiente')}</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </KeyboardAvoidingView>

      <SelectorFechas
        visible={fechasAbiertas}
        valor={{ from: form.availableFrom, to: form.availableTo }}
        hoy={hoy}
        titulo={t('Fechas en que lo ofreces')}
        maxNoches={Infinity}
        mesesVista={24}
        textoInicio={t('Elige el primer día de llegada')}
        textoFin={t('Ahora elige el último día de salida.')}
        alCerrar={() => setFechasAbiertas(false)}
        alAplicar={({ from, to }) => {
          setFechasAbiertas(false);
          cambiar('availableFrom', from);
          cambiar('availableTo', to);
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
  // Sin flexGrow 0, el ScrollView horizontal ocupa todo el alto libre.
  barraPasos: {
    flexGrow: 0,
    flexShrink: 0,
  },
  pasos: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  paso: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 18,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  pasoActivo: {
    backgroundColor: Colors.primaryDark,
    borderColor: Colors.primaryDark,
  },
  pasoNumero: {
    color: Colors.textSecondary,
    fontSize: 13,
    fontWeight: '700',
  },
  pasoNumeroActivo: {
    color: Colors.textLight,
  },
  pasoTexto: {
    color: Colors.text,
    fontSize: 13,
    fontWeight: '600',
  },
  pasoTextoActivo: {
    color: Colors.textLight,
  },
  content: {
    padding: 16,
    paddingBottom: 32,
    gap: 4,
  },
  pasoTitulo: {
    color: Colors.text,
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 4,
  },
  campo: {
    marginTop: 14,
  },
  selector: {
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
  contador: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  contadorBoton: {
    width: Medidas.botonIcono,
    height: Medidas.botonIcono,
    borderRadius: Medidas.botonIcono / 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.divider,
    backgroundColor: Colors.surface,
  },
  contadorValor: {
    minWidth: 32,
    textAlign: 'center',
    color: Colors.text,
    fontSize: 20,
    fontWeight: '700',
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
  proximamente: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 18,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: Colors.primary,
    backgroundColor: 'rgba(139, 195, 74, 0.06)',
  },
  proximamenteTitulo: {
    color: Colors.text,
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 4,
  },
  textoTenue: {
    color: Colors.textSecondary,
    fontSize: 14,
    lineHeight: 20,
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
  },
  enlace: {
    color: Colors.primaryDark,
    fontSize: 14,
    fontWeight: '700',
    marginTop: 8,
  },
  pie: {
    paddingHorizontal: 16,
    paddingTop: 10,
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: Colors.divider,
    backgroundColor: Colors.background,
  },
  pieBotones: {
    flexDirection: 'row',
    gap: 10,
  },
  botonPrincipal: {
    flex: 1,
    height: Medidas.altoControl,
    borderRadius: Medidas.altoControl / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primaryDark,
  },
  botonPrincipalSuelto: {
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
  botonSecundario: {
    paddingHorizontal: 22,
    height: Medidas.altoControl,
    borderRadius: Medidas.altoControl / 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.primaryDark,
  },
  botonSecundarioTexto: {
    color: Colors.primaryDark,
    fontSize: 16,
    fontWeight: '600',
  },
  inactivo: {
    opacity: 0.45,
  },
  aviso: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 12,
    backgroundColor: 'rgba(139, 195, 74, 0.12)',
  },
  avisoTexto: {
    flex: 1,
    color: Colors.text,
    fontSize: 14,
    lineHeight: 19,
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

export default ListingFormScreen;
