import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, FlatList, RefreshControl, StyleSheet, Text, TextInput, TouchableOpacity, useWindowDimensions, View,
} from 'react-native';
import BuscadorLugar from '../../../components/BuscadorLugar';
import FiltrosEventos from '../../../components/FiltrosEventos';
import MapaZonas from '../../../components/mapa/MapaZonas';
import SelectorFechas from '../../../components/SelectorFechas';
import TarjetaEvento from '../../../components/TarjetaEvento';
import Colors from '../../../constants/Colors';
import { AREA_TOQUE_SM, Medidas } from '../../../constants/Medidas';
import { useEspecialidades } from '../../../hooks/useEspecialidades';
import { useListaPaginada } from '../../../hooks/useListaPaginada';
import { t } from '../../../i18n';
import { eventosService } from '../../../services/eventos';
import type { Evento, Lugar } from '../../../types';
import { hoyLocal } from '../../../utils/busqueda';
import {
  BUSQUEDA_EVENTOS_INICIAL, type BusquedaEventos, consultaEventos, cuantosFiltrosEventos, elegirDiaEventos, hayFiltrosEventos, MAX_TEXTO,
  MIN_TEXTO, mensajeErrorEventos, puntosEventos, textoBuscable, textoRangoEventos, textoSinUbicacionEventos, textoTotalBusqueda,
  textoVacioEventos, validarBusquedaEventos,
} from '../../../utils/eventos';
import { bboxDeLugar } from '../../../utils/mapa';
import { abrirEvento, useRecargaTrasAsistencia } from '../navegacion';
import { Estado, estilosLista, MARGEN, PieLista, Separador } from './comunes';

// «Todos los eventos» de la pestaña Congresos (F4.09): GET /events con texto, lugar (buscador de
// lugares F2.02 o ciudad), fechas, país, especialidad, idioma, tipo y modalidad, en lista
// paginada (scroll infinito) o en un mapa con la sede de cada evento (punto exacto: es pública).
// Mismos criterios que la página de eventos de la web (F4.06).

type Vista = 'lista' | 'mapa';

const PAUSA_TEXTO_MS = 600;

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

const BuscarEventos = () => {
  const { width } = useWindowDimensions();
  const [busqueda, setBusqueda] = useState<BusquedaEventos>(BUSQUEDA_EVENTOS_INICIAL);
  const [texto, setTexto] = useState('');
  const [vista, setVista] = useState<Vista>('lista');
  const [mapaMontado, setMapaMontado] = useState(false);
  const [seleccionado, setSeleccionado] = useState<string | null>(null);
  const [zonaMovida, setZonaMovida] = useState<string | null>(null);
  const [modal, setModal] = useState<'fechas' | 'filtros' | null>(null);
  const especialidades = useEspecialidades();
  const refLista = useRef<FlatList<Evento>>(null);
  const hoy = hoyLocal();

  const cambiar = useCallback((cambios: Partial<BusquedaEventos>) => setBusqueda((b) => ({ ...b, ...cambios })), []);

  // El texto se busca tras una pausa al escribir (o al pulsar «Buscar» del teclado), y solo si
  // tiene al menos MIN_TEXTO letras (o está vacío).
  useEffect(() => {
    if (!textoBuscable(texto)) return undefined;
    const temporizador = setTimeout(() => cambiar({ q: texto.trim() }), PAUSA_TEXTO_MS);
    return () => clearTimeout(temporizador);
  }, [texto, cambiar]);
  const textoCorto = texto.trim().length > 0 && texto.trim().length < MIN_TEXTO;

  const clave = JSON.stringify(consultaEventos(busqueda));
  const lista = useListaPaginada<Evento>({
    clave,
    cargar: (pagina, signal) => eventosService.buscar(consultaEventos(busqueda, pagina), signal),
    problema: validarBusquedaEventos(busqueda),
    mensaje: mensajeErrorEventos,
    textoError: t('No se pudieron cargar los eventos.'),
    textoErrorMas: t('No se pudieron cargar más eventos.'),
  });
  const { datos, cargando, error } = lista;
  // Al volver del detalle (F4.10) tras marcar o quitar la asistencia, se recarga.
  useRecargaTrasAsistencia(lista.reintentar);

  // Búsqueda nueva: se olvida la selección del mapa y la zona movida, y la lista vuelve arriba.
  useEffect(() => {
    setSeleccionado(null);
    setZonaMovida(null);
    refLista.current?.scrollToOffset({ offset: 0, animated: false });
  }, [clave]);

  const elegirLugar = useCallback((lugar: Lugar) => {
    const bbox = bboxDeLugar(lugar);
    if (bbox) cambiar({ donde: { modo: 'zona', bbox, etiqueta: lugar.name }, country: '' });
  }, [cambiar]);

  const verVista = (v: Vista) => {
    setVista(v);
    if (v === 'mapa') setMapaMontado(true);
  };

  const limpiar = () => {
    setTexto('');
    setBusqueda(BUSQUEDA_EVENTOS_INICIAL);
  };

  const resultados = useMemo(() => datos?.resultados ?? [], [datos]);
  const puntos = useMemo(() => puntosEventos(resultados), [resultados]);
  const sinUbicacion = resultados.length - puntos.length;
  const elegido = seleccionado ? resultados.find((e) => e._id === seleccionado) ?? null : null;
  const { donde } = busqueda;
  const bboxBuscado = donde.modo === 'zona' ? donde.bbox : null;
  const nFiltros = cuantosFiltrosEventos(busqueda);
  const conFiltros = hayFiltrosEventos(busqueda);
  const anchoTarjeta = width - MARGEN * 2;
  const catalogo = especialidades.lista;

  const renderItem = useCallback(
    ({ item }: { item: Evento }) => <TarjetaEvento evento={item} ancho={anchoTarjeta} catalogo={catalogo} alAbrir={abrirEvento} />,
    [anchoTarjeta, catalogo],
  );

  let vacio: React.ReactElement | null = null;
  if (cargando) vacio = <Estado icono="calendar-outline" titulo={t('Buscando eventos…')} cargando />;
  else if (error && !datos) {
    vacio = <Estado icono="cloud-offline-outline" titulo={t('No se pudieron cargar los eventos')} texto={error} accion={{ texto: t('Reintentar'), onPress: lista.reintentar }} />;
  } else if (datos) {
    const v = textoVacioEventos(busqueda);
    vacio = <Estado icono="calendar-outline" titulo={v.titulo} texto={v.texto} accion={conFiltros ? { texto: t('Quitar filtros'), onPress: limpiar } : undefined} />;
  }

  let total = '';
  if (cargando) total = t('Buscando…');
  else if (datos) total = textoTotalBusqueda(datos.total, !busqueda.from && !busqueda.to);

  return (
    <View style={styles.contenedor}>
      <View style={styles.panel}>
        <View style={styles.campoTexto}>
          <Ionicons name="search" size={20} color={Colors.textSecondary} />
          <TextInput
            style={styles.entrada}
            value={texto}
            onChangeText={setTexto}
            onSubmitEditing={() => textoBuscable(texto) && cambiar({ q: texto.trim() })}
            placeholder={t('Título, organizador, sede…')}
            placeholderTextColor={Colors.textSecondary}
            returnKeyType="search"
            maxLength={MAX_TEXTO}
            autoCorrect={false}
            accessibilityLabel={t('Buscar eventos por texto')}
          />
          {texto ? (
            <TouchableOpacity onPress={() => setTexto('')} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('Borrar el texto')}>
              <Ionicons name="close-circle" size={20} color={Colors.accent} />
            </TouchableOpacity>
          ) : null}
        </View>
        {textoCorto ? <Text style={styles.ayuda}>{t('Escribe al menos {n} letras para buscar por texto.', { n: MIN_TEXTO })}</Text> : null}
        <BuscadorLugar
          texto={donde.modo === 'ciudad' ? donde.city : donde.modo === 'zona' ? donde.etiqueta : ''}
          alElegir={elegirLugar}
          alBuscarCiudad={(city) => cambiar({ donde: { modo: 'ciudad', city } })}
          alLimpiar={() => cambiar({ donde: { modo: 'todas' } })}
          placeholder={t('¿Dónde? Ciudad, país, sede…')}
        />
        <View style={styles.chips}>
          <Chip
            icono="calendar-outline"
            texto={textoRangoEventos(busqueda.from, busqueda.to) || t('Fechas')}
            activo={Boolean(busqueda.from || busqueda.to)}
            onPress={() => setModal('fechas')}
          />
          <Chip
            icono="options-outline"
            texto={t('Filtros')}
            activo={nFiltros > 0}
            insignia={nFiltros}
            etiqueta={nFiltros ? t('Filtros, {n} marcados', { n: nFiltros }) : t('Filtros')}
            onPress={() => setModal('filtros')}
          />
          {conFiltros ? <Chip icono="close" texto={t('Quitar')} activo={false} etiqueta={t('Quitar todos los filtros')} onPress={limpiar} /> : null}
        </View>
      </View>

      <View style={estilosLista.barra}>
        <Text style={estilosLista.total} accessibilityLiveRegion="polite">{total}</Text>
        <View style={estilosLista.conmutador} accessibilityRole="tablist">
          {(['lista', 'mapa'] as Vista[]).map((v) => (
            <TouchableOpacity
              key={v}
              style={[estilosLista.conmutadorBoton, vista === v && estilosLista.conmutadorActivo]}
              hitSlop={AREA_TOQUE_SM}
              onPress={() => verVista(v)}
              accessibilityRole="tab"
              accessibilityState={{ selected: vista === v }}
            >
              <Ionicons name={v === 'lista' ? 'list' : 'map-outline'} size={16} color={vista === v ? Colors.textLight : Colors.text} />
              <Text style={[estilosLista.conmutadorTexto, vista === v && estilosLista.conmutadorTextoActivo]}>{v === 'lista' ? t('Lista') : t('Mapa')}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>
      {error && datos ? <Text style={estilosLista.errorBarra}>{error}</Text> : null}

      <View style={styles.cuerpo}>
        {/* El mapa se crea la primera vez que se abre y luego se queda debajo de la lista. */}
        {mapaMontado ? (
          <View style={StyleSheet.absoluteFill}>
            <Text style={styles.notaMapa}>
              {sinUbicacion > 0 ? `${t('Cada punto es la sede del evento.')} ${textoSinUbicacionEventos(sinUbicacion)}` : t('Cada punto es la sede del evento.')}
            </Text>
            <View style={styles.mapa}>
              <MapaZonas
                exactos
                puntos={puntos}
                encuadre={bboxBuscado}
                cerca={null}
                claveBusqueda={clave}
                seleccionado={seleccionado}
                alSeleccionar={setSeleccionado}
                alMover={setZonaMovida}
                etiqueta={t('Mapa con la sede de los eventos encontrados')}
              />
              {zonaMovida && zonaMovida !== bboxBuscado && !cargando ? (
                <TouchableOpacity
                  style={styles.buscarZona}
                  onPress={() => cambiar({ donde: { modo: 'zona', bbox: zonaMovida, etiqueta: t('Zona del mapa') }, country: '' })}
                  accessibilityRole="button"
                >
                  <Ionicons name="search" size={16} color={Colors.textLight} />
                  <Text style={styles.buscarZonaTexto}>{t('Buscar en esta zona')}</Text>
                </TouchableOpacity>
              ) : null}
              {cargando ? <ActivityIndicator style={styles.cargandoMapa} color={Colors.primaryDark} /> : null}
              {elegido ? (
                <View style={styles.flotante}>
                  <TarjetaEvento evento={elegido} ancho={anchoTarjeta} catalogo={catalogo} alAbrir={abrirEvento} compacta />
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
              ref={refLista}
              data={resultados}
              keyExtractor={(e) => e._id}
              renderItem={renderItem}
              contentContainerStyle={[estilosLista.contenido, cargando && datos ? estilosLista.recargando : null]}
              ItemSeparatorComponent={Separador}
              ListEmptyComponent={vacio ?? undefined}
              ListFooterComponent={(
                <PieLista
                  masCargando={lista.masCargando}
                  errorMas={lista.errorMas}
                  alReintentar={() => lista.pedirMas(true)}
                  fin={Boolean(datos && datos.total > 0 && datos.paginas > 1 && datos.pagina >= datos.paginas)}
                />
              )}
              onEndReached={() => lista.pedirMas(false)}
              onEndReachedThreshold={0.5}
              keyboardShouldPersistTaps="handled"
              refreshControl={<RefreshControl refreshing={lista.recargando} onRefresh={lista.recargar} tintColor={Colors.primary} colors={[Colors.primary]} />}
            />
          </View>
        ) : null}
      </View>

      <SelectorFechas
        visible={modal === 'fechas'}
        valor={{ from: busqueda.from, to: busqueda.to }}
        hoy={hoy}
        titulo={t('Fechas del evento')}
        maxNoches={Infinity}
        mesesVista={24}
        textoInicio={t('Elige desde qué día')}
        textoFin={t('Ahora elige hasta qué día (puede ser el mismo) o aplica solo «desde».')}
        elegir={elegirDiaEventos}
        resumir={textoRangoEventos}
        admiteSoloInicio
        nombresDia={[t('desde'), t('hasta')]}
        alCerrar={() => setModal(null)}
        alAplicar={(rango) => {
          setModal(null);
          cambiar(rango);
        }}
      />
      <FiltrosEventos
        visible={modal === 'filtros'}
        valor={busqueda}
        alCerrar={() => setModal(null)}
        alAplicar={(f) => {
          setModal(null);
          // Con un país, la zona del mapa deja de aplicarse (como en la web): se quita también aquí.
          cambiar({ ...f, ...(f.country && busqueda.donde.modo === 'zona' ? { donde: { modo: 'todas' } as const } : {}) });
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  contenedor: {
    flex: 1,
  },
  panel: {
    paddingHorizontal: MARGEN,
    paddingTop: 8,
    gap: 10,
  },
  campoTexto: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    borderRadius: Medidas.altoControl / 2,
    borderWidth: 1,
    borderColor: Colors.divider,
    backgroundColor: Colors.surface,
    minHeight: Medidas.altoControl,
  },
  entrada: {
    flex: 1,
    color: Colors.text,
    fontSize: 15,
    paddingVertical: 0,
    alignSelf: 'stretch',
  },
  ayuda: {
    color: Colors.textSecondary,
    fontSize: 13,
    marginTop: -4,
    paddingHorizontal: 6,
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
  cuerpo: {
    flex: 1,
  },
  lista: {
    backgroundColor: Colors.background,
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

export default BuscarEventos;
