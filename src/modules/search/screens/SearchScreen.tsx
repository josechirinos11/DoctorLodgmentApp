import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Linking,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import BuscadorLugar from '../../../components/BuscadorLugar';
import FiltrosAlojamiento from '../../../components/FiltrosAlojamiento';
import MapaZonas from '../../../components/mapa/MapaZonas';
import SelectorFechas from '../../../components/SelectorFechas';
import TarjetaAlojamiento from '../../../components/TarjetaAlojamiento';
import Colors from '../../../constants/Colors';
import { AREA_TOQUE_SM, Medidas } from '../../../constants/Medidas';
import { TEXTO_UBICACION, ubicacionActual } from '../../../hooks/ubicacionActual';
import { t } from '../../../i18n';
import { alojamientosService } from '../../../services/alojamientos';
import { mensajeDeError } from '../../../services/errores';
import type { AlojamientoConAnfitrion, Lugar, PaginaAlojamientos } from '../../../types';
import {
  BUSQUEDA_INICIAL,
  type Busqueda,
  consulta,
  cuantosFiltros,
  hoyLocal,
  textoDonde,
  textoFechas,
  textoHuespedesBusqueda,
  textoTotal,
  textoVacio,
  unirPaginas,
  validarBusqueda,
} from '../../../utils/busqueda';
import { bboxDeLugar, puntosDe, textoSinUbicacion } from '../../../utils/mapa';
import { abrirAlojamiento, abrirAnfitrion } from '../navegacion';

// Pestaña Buscar (F2.09): alojamientos por lugar (buscador de lugares F2.02, ciudad o «cerca de
// mí»), fechas, huéspedes, tipo y servicios (F2.05), en lista paginada o en un mapa de zonas
// aproximadas (F2.01; Leaflet + OpenStreetMap en un WebView, como la web). El detalle es F2.10:
// ver `../navegacion.ts`.

type Vista = 'lista' | 'mapa';
type AvisoUbicacion = { texto: string; ajustes: boolean } | null;

const MARGEN = 16;

const Chip = ({ icono, texto, activo, onPress, insignia, etiqueta }: {
  icono: keyof typeof Ionicons.glyphMap;
  texto: string;
  activo: boolean;
  onPress: () => void;
  insignia?: number;
  etiqueta?: string;
}) => (
  <TouchableOpacity
    style={[styles.chip, activo && styles.chipActivo]}
    hitSlop={AREA_TOQUE_SM}
    onPress={onPress}
    accessibilityRole="button"
    accessibilityLabel={etiqueta ?? texto}
  >
    <Ionicons name={icono} size={16} color={activo ? Colors.textLight : Colors.text} />
    <Text style={[styles.chipTexto, activo && styles.chipTextoActivo]} numberOfLines={1}>{texto}</Text>
    {insignia ? <Text style={styles.insignia}>{insignia}</Text> : null}
  </TouchableOpacity>
);

const Estado = ({ icono, titulo, texto, accion, cargando }: {
  icono: keyof typeof Ionicons.glyphMap;
  titulo: string;
  texto?: string;
  accion?: { texto: string; onPress: () => void };
  cargando?: boolean;
}) => (
  <View style={styles.estado}>
    {cargando ? <ActivityIndicator size="large" color={Colors.primary} /> : <Ionicons name={icono} size={48} color={Colors.accent} />}
    <Text style={styles.estadoTitulo}>{titulo}</Text>
    {texto ? <Text style={styles.estadoTexto}>{texto}</Text> : null}
    {accion ? (
      <TouchableOpacity style={styles.botonSecundario} onPress={accion.onPress} accessibilityRole="button">
        <Text style={styles.botonSecundarioTexto}>{accion.texto}</Text>
      </TouchableOpacity>
    ) : null}
  </View>
);

const Separador = () => <View style={styles.separador} />;

const SearchScreen = () => {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [busqueda, setBusqueda] = useState<Busqueda>(BUSQUEDA_INICIAL);
  const [datos, setDatos] = useState<PaginaAlojamientos | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [intento, setIntento] = useState(0);
  const [recargando, setRecargando] = useState(false);
  const [masCargando, setMasCargando] = useState(false);
  const [errorMas, setErrorMas] = useState<string | null>(null);
  const [vista, setVista] = useState<Vista>('lista');
  const [mapaMontado, setMapaMontado] = useState(false);
  const [seleccionado, setSeleccionado] = useState<string | null>(null);
  const [zonaMovida, setZonaMovida] = useState<string | null>(null);
  const [modal, setModal] = useState<'fechas' | 'filtros' | null>(null);
  const [ubicando, setUbicando] = useState(false);
  const [avisoUbicacion, setAvisoUbicacion] = useState<AvisoUbicacion>(null);
  const hoy = hoyLocal();

  const clave = JSON.stringify(consulta(busqueda));
  const claveActual = useRef(clave);
  claveActual.current = clave;
  const controlMas = useRef<AbortController | null>(null);

  // Búsqueda nueva (página 1) cada vez que cambian los filtros; la anterior se cancela.
  useEffect(() => {
    controlMas.current?.abort();
    setMasCargando(false);
    setErrorMas(null);
    const problema = validarBusqueda(busqueda, hoy);
    if (problema) {
      setError(problema);
      setCargando(false);
      setRecargando(false);
      return undefined;
    }
    const control = new AbortController();
    setCargando(true);
    setError(null);
    alojamientosService
      .buscar(consulta(busqueda), control.signal)
      .then((pagina) => {
        if (control.signal.aborted) return;
        setDatos(pagina);
        setSeleccionado(null);
        setZonaMovida(null);
      })
      .catch((e) => {
        if (control.signal.aborted) return;
        setError(mensajeDeError(e, t('No se pudo hacer la búsqueda.')));
      })
      .finally(() => {
        if (control.signal.aborted) return;
        setCargando(false);
        setRecargando(false);
      });
    return () => control.abort();
    // La búsqueda entra por `clave` (son sus parámetros para la API).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave, intento]);

  // Página siguiente (scroll infinito). Tras un error solo se reintenta con el botón.
  const pedirMas = useCallback((reintento: boolean) => {
    if (!datos || cargando || masCargando || (errorMas && !reintento) || datos.pagina >= datos.paginas) return;
    const deClave = clave;
    const control = new AbortController();
    controlMas.current = control;
    setMasCargando(true);
    setErrorMas(null);
    alojamientosService
      .buscar(consulta(busqueda, datos.pagina + 1), control.signal)
      .then((pagina) => {
        if (control.signal.aborted || claveActual.current !== deClave) return;
        setDatos((d) => (d ? { ...pagina, resultados: unirPaginas(d.resultados, pagina.resultados) } : pagina));
      })
      .catch((e) => {
        if (control.signal.aborted) return;
        setErrorMas(mensajeDeError(e, t('No se pudieron cargar más alojamientos.')));
      })
      .finally(() => {
        if (!control.signal.aborted) setMasCargando(false);
      });
  }, [datos, cargando, masCargando, errorMas, clave, busqueda]);

  useEffect(() => () => controlMas.current?.abort(), []);

  const reintentar = useCallback(() => setIntento((n) => n + 1), []);
  const recargar = useCallback(() => {
    setRecargando(true);
    setIntento((n) => n + 1);
  }, []);

  const cambiar = useCallback((cambios: Partial<Busqueda>) => setBusqueda((b) => ({ ...b, ...cambios })), []);

  const elegirLugar = useCallback((lugar: Lugar) => {
    const bbox = bboxDeLugar(lugar);
    setAvisoUbicacion(null);
    if (bbox) cambiar({ donde: { modo: 'zona', bbox, etiqueta: lugar.name } });
  }, [cambiar]);

  // El permiso de ubicación se pide aquí, al pulsar el botón (nunca al abrir la pestaña).
  const cercaDeMi = useCallback(async () => {
    if (ubicando) return;
    setUbicando(true);
    setAvisoUbicacion(null);
    const u = await ubicacionActual();
    setUbicando(false);
    if (u.ok) cambiar({ donde: { modo: 'cerca', lat: u.lat, lng: u.lng }, orden: 'distancia' });
    else setAvisoUbicacion({ texto: TEXTO_UBICACION[u.motivo], ajustes: u.motivo === 'permiso' && !u.puedePreguntar });
  }, [ubicando, cambiar]);

  const verVista = (v: Vista) => {
    setVista(v);
    if (v === 'mapa') setMapaMontado(true);
  };

  const resultados = useMemo(() => datos?.resultados ?? [], [datos]);
  const puntos = useMemo(() => puntosDe(resultados), [resultados]);
  const sinUbicacion = resultados.length - puntos.length;
  const elegido = seleccionado ? resultados.find((a) => a._id === seleccionado) ?? null : null;
  const { donde } = busqueda;
  const bboxBuscado = donde.modo === 'zona' ? donde.bbox : null;
  const cerca = useMemo(() => (donde.modo === 'cerca' ? { lat: donde.lat, lng: donde.lng } : null), [donde]);
  const nFiltros = cuantosFiltros(busqueda);
  const anchoTarjeta = width - MARGEN * 2;

  const renderItem = useCallback(
    ({ item }: { item: AlojamientoConAnfitrion }) => (
      <TarjetaAlojamiento alojamiento={item} ancho={anchoTarjeta} alAbrir={abrirAlojamiento} alAbrirAnfitrion={abrirAnfitrion} />
    ),
    [anchoTarjeta],
  );

  let pieLista: React.ReactElement | null = null;
  if (masCargando) pieLista = <ActivityIndicator style={styles.pie} color={Colors.primary} />;
  else if (errorMas) {
    pieLista = (
      <View style={styles.pie}>
        <Text style={styles.errorTexto}>{errorMas}</Text>
        <TouchableOpacity style={styles.botonSecundario} onPress={() => pedirMas(true)} accessibilityRole="button">
          <Text style={styles.botonSecundarioTexto}>{t('Reintentar')}</Text>
        </TouchableOpacity>
      </View>
    );
  } else if (datos && datos.total > 0 && datos.pagina >= datos.paginas && datos.paginas > 1) {
    pieLista = <Text style={[styles.pie, styles.textoTenue]}>{t('No hay más resultados.')}</Text>;
  }

  let vacioLista: React.ReactElement | null = null;
  if (cargando) vacioLista = <Estado icono="search-outline" titulo={t('Buscando alojamientos…')} cargando />;
  else if (error && !datos) {
    vacioLista = <Estado icono="cloud-offline-outline" titulo={t('No se pudo buscar')} texto={error} accion={{ texto: t('Reintentar'), onPress: reintentar }} />;
  } else if (datos) {
    vacioLista = <Estado icono="home-outline" titulo={t('No hay alojamientos con esos filtros')} texto={textoVacio(busqueda)} />;
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <Text style={styles.headerTitle} accessibilityRole="header">{t('Buscar')}</Text>
      </View>

      <View style={styles.panel}>
        <BuscadorLugar
          texto={textoDonde(donde, busqueda.radio)}
          alElegir={elegirLugar}
          alBuscarCiudad={(city) => cambiar({ donde: { modo: 'ciudad', city } })}
          alLimpiar={() => cambiar({ donde: { modo: 'todas' } })}
          accesorio={(
            <TouchableOpacity
              style={[styles.botonCerca, donde.modo === 'cerca' && styles.botonCercaActivo]}
              onPress={cercaDeMi}
              disabled={ubicando}
              accessibilityRole="button"
              accessibilityLabel={t('Buscar cerca de mí')}
            >
              {ubicando ? (
                <ActivityIndicator size="small" color={Colors.primaryDark} />
              ) : (
                <Ionicons name="locate" size={22} color={donde.modo === 'cerca' ? Colors.textLight : Colors.primaryDark} />
              )}
            </TouchableOpacity>
          )}
        />
        {avisoUbicacion ? (
          <View style={styles.aviso} accessibilityLiveRegion="polite">
            <Text style={styles.avisoTexto}>{avisoUbicacion.texto}</Text>
            <View style={styles.avisoAcciones}>
              {avisoUbicacion.ajustes ? (
                <TouchableOpacity onPress={() => Linking.openSettings().catch(() => {})} accessibilityRole="button">
                  <Text style={styles.enlace}>{t('Abrir ajustes')}</Text>
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity onPress={() => setAvisoUbicacion(null)} accessibilityRole="button">
                <Text style={styles.enlace}>{t('Cerrar')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}
        <View style={styles.chips}>
          <Chip
            icono="calendar-outline"
            texto={textoFechas(busqueda.from, busqueda.to) || t('Fechas')}
            activo={Boolean(busqueda.from)}
            onPress={() => setModal('fechas')}
          />
          <Chip
            icono="people-outline"
            texto={textoHuespedesBusqueda(busqueda.guests)}
            activo={busqueda.guests > 0}
            onPress={() => setModal('filtros')}
          />
          <Chip
            icono="options-outline"
            texto={t('Filtros')}
            activo={nFiltros > 0}
            insignia={nFiltros}
            etiqueta={nFiltros ? t('Filtros, {n} marcados', { n: nFiltros }) : t('Filtros')}
            onPress={() => setModal('filtros')}
          />
        </View>
      </View>

      <View style={styles.barra}>
        <Text style={styles.total} accessibilityLiveRegion="polite">
          {cargando ? t('Buscando…') : datos ? textoTotal(datos.total) : ''}
        </Text>
        <View style={styles.conmutador} accessibilityRole="tablist">
          {(['lista', 'mapa'] as Vista[]).map((v) => (
            <TouchableOpacity
              key={v}
              style={[styles.conmutadorBoton, vista === v && styles.conmutadorActivo]}
              hitSlop={AREA_TOQUE_SM}
              onPress={() => verVista(v)}
              accessibilityRole="tab"
              accessibilityState={{ selected: vista === v }}
            >
              <Ionicons name={v === 'lista' ? 'list' : 'map-outline'} size={16} color={vista === v ? Colors.textLight : Colors.text} />
              <Text style={[styles.conmutadorTexto, vista === v && styles.conmutadorTextoActivo]}>{v === 'lista' ? t('Lista') : t('Mapa')}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>
      {error && datos ? <Text style={[styles.errorTexto, styles.errorBarra]}>{error}</Text> : null}

      <View style={styles.cuerpo}>
        {/* El mapa se crea la primera vez que se abre y luego se queda debajo de la lista. */}
        {mapaMontado ? (
          <View style={StyleSheet.absoluteFill}>
            <Text style={styles.notaMapa}>
              {`${t('Las zonas son aproximadas: la dirección exacta se comparte al confirmar la estancia.')}${sinUbicacion > 0 ? ` ${textoSinUbicacion(sinUbicacion)}` : ''}`}
            </Text>
            <View style={styles.mapa}>
              <MapaZonas
                puntos={puntos}
                encuadre={bboxBuscado}
                cerca={cerca}
                claveBusqueda={clave}
                seleccionado={seleccionado}
                alSeleccionar={setSeleccionado}
                alMover={setZonaMovida}
              />
              {zonaMovida && zonaMovida !== bboxBuscado && !cargando ? (
                <TouchableOpacity
                  style={styles.buscarZona}
                  onPress={() => cambiar({ donde: { modo: 'zona', bbox: zonaMovida, etiqueta: t('Zona del mapa') } })}
                  accessibilityRole="button"
                >
                  <Ionicons name="search" size={16} color={Colors.textLight} />
                  <Text style={styles.buscarZonaTexto}>{t('Buscar en esta zona')}</Text>
                </TouchableOpacity>
              ) : null}
              {cargando ? <ActivityIndicator style={styles.cargandoMapa} color={Colors.primaryDark} /> : null}
              {elegido ? (
                <View style={styles.flotante}>
                  <TarjetaAlojamiento alojamiento={elegido} ancho={anchoTarjeta} alAbrir={abrirAlojamiento} compacta />
                  <TouchableOpacity
                    style={styles.cerrarFlotante}
                    onPress={() => setSeleccionado(null)}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={t('Cerrar la tarjeta')}
                  >
                    <Ionicons name="close" size={18} color={Colors.text} />
                  </TouchableOpacity>
                </View>
              ) : null}
            </View>
          </View>
        ) : null}

        {vista === 'lista' ? (
          <View style={[StyleSheet.absoluteFill, styles.lista]}>
            <FlatList
              data={resultados}
              keyExtractor={(a) => a._id}
              renderItem={renderItem}
              contentContainerStyle={[styles.listaContenido, cargando && datos ? styles.recargandoLista : null]}
              ItemSeparatorComponent={Separador}
              ListEmptyComponent={vacioLista ?? undefined}
              ListFooterComponent={pieLista ?? undefined}
              onEndReached={() => pedirMas(false)}
              onEndReachedThreshold={0.5}
              keyboardShouldPersistTaps="handled"
              refreshControl={<RefreshControl refreshing={recargando} onRefresh={recargar} tintColor={Colors.primary} colors={[Colors.primary]} />}
            />
          </View>
        ) : null}
      </View>

      <SelectorFechas
        visible={modal === 'fechas'}
        valor={{ from: busqueda.from, to: busqueda.to }}
        hoy={hoy}
        alCerrar={() => setModal(null)}
        alAplicar={(rango) => {
          setModal(null);
          cambiar(rango);
        }}
      />
      <FiltrosAlojamiento
        visible={modal === 'filtros'}
        valor={busqueda}
        cerca={donde.modo === 'cerca'}
        alCerrar={() => setModal(null)}
        alAplicar={(f) => {
          setModal(null);
          cambiar(f);
        }}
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
    paddingHorizontal: MARGEN,
    paddingTop: 12,
    paddingBottom: 4,
  },
  headerTitle: {
    color: Colors.text,
    fontSize: 26,
    fontWeight: '700',
  },
  panel: {
    paddingHorizontal: MARGEN,
    paddingTop: 8,
    gap: 10,
  },
  botonCerca: {
    width: Medidas.altoControl,
    height: Medidas.altoControl,
    borderRadius: Medidas.altoControl / 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.primaryDark,
    backgroundColor: Colors.background,
  },
  botonCercaActivo: {
    backgroundColor: Colors.primaryDark,
  },
  aviso: {
    padding: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 193, 7, 0.15)',
    gap: 8,
  },
  avisoTexto: {
    color: Colors.text,
    fontSize: 14,
    lineHeight: 20,
  },
  avisoAcciones: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 20,
  },
  enlace: {
    color: Colors.primaryDark,
    fontSize: 14,
    fontWeight: '700',
  },
  chips: {
    flexDirection: 'row',
    gap: 8,
  },
  chip: {
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.divider,
    backgroundColor: Colors.surface,
    minHeight: Medidas.altoChip,
    justifyContent: 'center',
  },
  chipActivo: {
    borderColor: Colors.primaryDark,
    backgroundColor: Colors.primaryDark,
  },
  chipTexto: {
    flexShrink: 1,
    color: Colors.text,
    fontSize: 13,
    fontWeight: '500',
  },
  chipTextoActivo: {
    color: Colors.textLight,
    fontWeight: '600',
  },
  insignia: {
    minWidth: 18,
    textAlign: 'center',
    color: Colors.primaryDark,
    backgroundColor: Colors.textLight,
    fontSize: 12,
    fontWeight: '700',
    borderRadius: 9,
    overflow: 'hidden',
    paddingHorizontal: 4,
  },
  barra: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: MARGEN,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
  },
  total: {
    color: Colors.textSecondary,
    fontSize: 14,
    fontWeight: '600',
  },
  conmutador: {
    flexDirection: 'row',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.divider,
    overflow: 'hidden',
  },
  conmutadorBoton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 14,
    minHeight: Medidas.altoChip,
    justifyContent: 'center',
  },
  conmutadorActivo: {
    backgroundColor: Colors.primaryDark,
  },
  conmutadorTexto: {
    color: Colors.text,
    fontSize: 14,
    fontWeight: '500',
  },
  conmutadorTextoActivo: {
    color: Colors.textLight,
    fontWeight: '600',
  },
  errorBarra: {
    paddingHorizontal: MARGEN,
    paddingVertical: 6,
  },
  cuerpo: {
    flex: 1,
  },
  lista: {
    backgroundColor: Colors.background,
  },
  listaContenido: {
    padding: MARGEN,
    flexGrow: 1,
  },
  recargandoLista: {
    opacity: 0.5,
  },
  separador: {
    height: 14,
  },
  pie: {
    paddingVertical: 20,
    alignItems: 'center',
    textAlign: 'center',
    gap: 10,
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
  textoTenue: {
    color: Colors.textSecondary,
    fontSize: 14,
  },
  errorTexto: {
    color: Colors.error,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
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
  notaMapa: {
    color: Colors.textSecondary,
    fontSize: 12,
    lineHeight: 16,
    paddingHorizontal: MARGEN,
    paddingVertical: 6,
    backgroundColor: Colors.surface,
  },
  mapa: {
    flex: 1,
  },
  buscarZona: {
    position: 'absolute',
    top: 12,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 22,
    backgroundColor: Colors.primaryDark,
    elevation: 4,
    shadowColor: '#000000',
    shadowOpacity: 0.2,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  buscarZonaTexto: {
    color: Colors.textLight,
    fontSize: 14,
    fontWeight: '700',
  },
  cargandoMapa: {
    position: 'absolute',
    top: 16,
    left: 16,
  },
  flotante: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 28, // deja ver la atribución de OpenStreetMap
  },
  cerrarFlotante: {
    position: 'absolute',
    top: -10,
    right: -6,
    width: Medidas.botonIconoSm,
    height: Medidas.botonIconoSm,
    borderRadius: Medidas.botonIconoSm / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.divider,
    elevation: 7,
  },
});

export default SearchScreen;
