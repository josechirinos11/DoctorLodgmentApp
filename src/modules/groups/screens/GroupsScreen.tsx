import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import TarjetaGrupo from '../../../components/grupos/TarjetaGrupo';
import SelectorEspecialidades from '../../../components/SelectorEspecialidades';
import Colors from '../../../constants/Colors';
import { Medidas } from '../../../constants/Medidas';
import { useAuth } from '../../../context/AuthContext';
import { useListaPaginada } from '../../../hooks/useListaPaginada';
import { gruposService } from '../../../services/grupos';
import { t } from '../../../i18n';
import type { Grupo } from '../../../types';
import {
  conCambiosGrupos, consultaGrupos, especialidadesParaSugerir, esSoloMios, FORM_GRUPOS_VACIO, type FormGrupos, hayFiltrosGrupos,
  MAX_TEXTO_GRUPOS, mensajeErrorGrupos, motivoSinUnirse, PAUSA_BUSQUEDA_GRUPOS_MS, sugeridosDe, textoTotalGrupos,
} from '../../../utils/grupos';
import { Estado, estilosLista, MARGEN, PieLista } from '../../events/components/comunes';
import { abrirGrupo, abrirGrupos, useCambiosGrupos } from '../navegacion';

// Grupos por especialidad (F5.13 sobre la API de F5.04; como /grupos de la web, F5.09): «Mis grupos»,
// «Sugeridos para ti» (los de mis especialidades a los que no pertenezco: una consulta por
// especialidad) y el listado completo con buscador (nombre, especialidad, solo los míos), 20 por
// página con scroll infinito. Unirse o salir en una sección (o en la página del grupo) se refleja en
// las demás (cambios por id). Sin el título verificado se pueden ver los grupos pero no unirse.
// Ruta /grupos (app/grupos/index.tsx); con ?mine=1 sale ya con «Solo mis grupos».

type Carga<T> = { estado: 'cargando' } | { estado: 'listo'; datos: T } | { estado: 'error'; mensaje: string };

const volver = () => {
  if (router.canGoBack()) router.back();
  else router.replace('/home');
};

const abrir = (g: Grupo) => abrirGrupo(g._id, g);

const GroupsScreen = () => {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ mine?: string | string[] }>();
  const { user, isLoading, isAuthenticated } = useAuth();

  // Abierta por deep link sin sesión: al login.
  useEffect(() => {
    if (!isLoading && !isAuthenticated) router.replace('/login');
  }, [isLoading, isAuthenticated]);

  const [busqueda, setBusqueda] = useState<FormGrupos>(() => ({ ...FORM_GRUPOS_VACIO, mine: esSoloMios(params.mine) }));
  const [texto, setTexto] = useState('');
  const [cambios, setCambios] = useState<Record<string, Grupo>>({});
  const [mios, setMios] = useState<Carga<{ resultados: Grupo[]; total: number; paginas: number }>>({ estado: 'cargando' });
  const [sugeridos, setSugeridos] = useState<Grupo[]>([]);
  const [intentoSecciones, setIntentoSecciones] = useState(0);
  const refLista = useRef<FlatList<Grupo>>(null);

  // El nombre se busca tras una pausa al escribir (no una petición por letra) o al pulsar «Buscar».
  useEffect(() => {
    const t = setTimeout(() => setBusqueda((b) => (b.q === texto ? b : { ...b, q: texto })), PAUSA_BUSQUEDA_GRUPOS_MS);
    return () => clearTimeout(t);
  }, [texto]);
  const buscarYa = () => setBusqueda((b) => ({ ...b, q: texto }));

  const clave = JSON.stringify(consultaGrupos(busqueda));
  const lista = useListaPaginada<Grupo>({
    clave,
    cargar: (pagina, signal) => gruposService.buscar(consultaGrupos(busqueda, pagina), signal),
    mensaje: (e) => mensajeErrorGrupos(e),
    textoError: t('No se pudieron cargar los grupos.'),
    textoErrorMas: t('No se pudieron cargar más grupos.'),
  });
  const { datos, cargando, error } = lista;

  // Búsqueda nueva: la lista vuelve arriba.
  useEffect(() => {
    refLista.current?.scrollToOffset({ offset: 0, animated: false });
  }, [clave]);

  // Mis grupos (1.ª página) y sugeridos de mis especialidades.
  const misEspecialidades = especialidadesParaSugerir(user).join(',');
  useEffect(() => {
    const control = new AbortController();
    gruposService
      .mios(1, control.signal)
      .then((r) => !control.signal.aborted && setMios({ estado: 'listo', datos: r }))
      .catch((e) => !control.signal.aborted && setMios({ estado: 'error', mensaje: mensajeErrorGrupos(e) }));
    return () => control.abort();
  }, [user?._id, intentoSecciones]);
  useEffect(() => {
    const control = new AbortController();
    const codigos = misEspecialidades ? misEspecialidades.split(',') : [];
    Promise.all(codigos.map((s) => gruposService.buscar({ specialty: s }, control.signal)))
      .then((rs) => !control.signal.aborted && setSugeridos(sugeridosDe(rs.map((r) => r.resultados ?? []))))
      .catch(() => !control.signal.aborted && setSugeridos([]));
    return () => control.abort();
  }, [misEspecialidades, intentoSecciones]);

  // Cambios de membresía hechos aquí o en la página de un grupo: la fila usa el último conocido y
  // «Mis grupos» se recarga (al salir, el grupo se queda donde estaba con «Unirme» hasta recargar).
  const alVolver = useCallback((cambiados: Record<string, Grupo>) => {
    setCambios((c) => ({ ...c, ...cambiados }));
    setIntentoSecciones((n) => n + 1);
  }, []);
  const marcarVistos = useCambiosGrupos(alVolver);
  const alCambiar = useCallback((g: Grupo) => {
    marcarVistos();
    setCambios((c) => ({ ...c, [g._id]: g }));
    if (g.member) setIntentoSecciones((n) => n + 1);
  }, [marcarVistos]);

  const limpiar = () => {
    setTexto('');
    setBusqueda(FORM_GRUPOS_VACIO);
  };
  const recargar = () => {
    lista.recargar();
    setIntentoSecciones((n) => n + 1);
  };

  const conFiltros = hayFiltrosGrupos(busqueda) || Boolean(texto.trim());
  const resultados = useMemo(() => conCambiosGrupos(datos?.resultados ?? [], cambios), [datos, cambios]);
  const misGrupos = mios.estado === 'listo' ? conCambiosGrupos(mios.datos.resultados, cambios) : [];
  const listaSugeridos = conCambiosGrupos(sugeridos, cambios);
  const motivo = motivoSinUnirse(user);

  const renderItem = useCallback(
    ({ item }: { item: Grupo }) => <TarjetaGrupo grupo={item} alAbrir={abrir} alCambiar={alCambiar} />,
    [alCambiar],
  );

  const secciones = conFiltros ? null : (
    <View style={styles.secciones}>
      <Text style={styles.seccionTitulo} accessibilityRole="header">
        {mios.estado === 'listo' ? t('Mis grupos ({n})', { n: mios.datos.total }) : t('Mis grupos')}
      </Text>
      {mios.estado === 'cargando' ? <ActivityIndicator color={Colors.primary} style={styles.cargandoSeccion} /> : null}
      {mios.estado === 'error' ? <Text style={styles.error}>{mios.mensaje}</Text> : null}
      {mios.estado === 'listo' && misGrupos.length === 0 ? (
        <Text style={styles.ayuda}>
          {listaSugeridos.length > 0
            ? t('Aún no estás en ningún grupo. Los de tus especialidades aparecen abajo como sugeridos.')
            : t('Aún no estás en ningún grupo. Busca el de tu especialidad más abajo.')}
        </Text>
      ) : null}
      {misGrupos.map((g) => <TarjetaGrupo key={g._id} grupo={g} alAbrir={abrir} alCambiar={alCambiar} />)}
      {mios.estado === 'listo' && mios.datos.paginas > 1 ? (
        <TouchableOpacity onPress={() => abrirGrupos({ soloMios: true })} accessibilityRole="button" hitSlop={6}>
          <Text style={styles.enlace}>{t('Ver todos mis grupos')}</Text>
        </TouchableOpacity>
      ) : null}

      {listaSugeridos.length > 0 ? (
        <>
          <Text style={[styles.seccionTitulo, styles.seccionSiguiente]} accessibilityRole="header">{t('Sugeridos para ti')}</Text>
          <Text style={styles.ayuda}>{t('De tus especialidades.')}</Text>
          {listaSugeridos.map((g) => <TarjetaGrupo key={g._id} grupo={g} alAbrir={abrir} alCambiar={alCambiar} />)}
        </>
      ) : null}

      <Text style={[styles.seccionTitulo, styles.seccionSiguiente]} accessibilityRole="header">{t('Explorar grupos')}</Text>
    </View>
  );

  let vacio: React.ReactElement | null = null;
  if (cargando && !datos) vacio = <Estado icono="people-outline" titulo={t('Cargando grupos…')} cargando />;
  else if (error && !datos) {
    vacio = <Estado icono="cloud-offline-outline" titulo={t('No se pudieron cargar los grupos')} texto={error} accion={{ texto: t('Reintentar'), onPress: lista.reintentar }} />;
  } else if (datos) {
    vacio = (
      <Estado
        icono="people-outline"
        titulo={hayFiltrosGrupos(busqueda) ? t('No hay grupos con estos filtros') : t('Todavía no hay grupos')}
        texto={busqueda.mine ? t('No estás en ningún grupo que coincida.') : t('Prueba con otro nombre u otra especialidad.')}
        accion={conFiltros ? { texto: t('Quitar filtros'), onPress: limpiar } : undefined}
      />
    );
  }

  let total = '';
  if (cargando) total = t('Buscando…');
  else if (datos) {
    total = hayFiltrosGrupos(busqueda)
      ? t('{total} con estos filtros', { total: textoTotalGrupos(datos.total) })
      : textoTotalGrupos(datos.total);
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerBoton} onPress={volver} accessibilityRole="button" accessibilityLabel={t('Volver')}>
          <Ionicons name="arrow-back" size={24} color={Colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} accessibilityRole="header">{t('Grupos')}</Text>
        <View style={styles.headerHueco} />
      </View>

      <View style={styles.panel}>
        <Text style={styles.ayuda}>{t('Un grupo por especialidad: únete para ver y compartir casos, dudas y congresos con colegas.')}</Text>
        {motivo ? (
          <Text style={styles.aviso}>{t('{motivo} Mientras tanto puedes ver los grupos y lo que se publica en ellos.', { motivo })}</Text>
        ) : null}
        <View style={styles.campoTexto}>
          <Ionicons name="search" size={20} color={Colors.textSecondary} />
          <TextInput
            style={styles.entrada}
            value={texto}
            onChangeText={setTexto}
            onSubmitEditing={buscarYa}
            placeholder={t('Cardiología, pediatría…')}
            placeholderTextColor={Colors.textSecondary}
            returnKeyType="search"
            maxLength={MAX_TEXTO_GRUPOS}
            autoCorrect={false}
            accessibilityLabel={t('Buscar grupos por nombre')}
          />
          {texto ? (
            <TouchableOpacity onPress={() => setTexto('')} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('Borrar la búsqueda')}>
              <Ionicons name="close-circle" size={20} color={Colors.accent} />
            </TouchableOpacity>
          ) : null}
        </View>
        <SelectorEspecialidades
          etiqueta={t('Especialidad')}
          valores={busqueda.specialty ? [busqueda.specialty] : []}
          onChange={(v) => setBusqueda((b) => ({ ...b, specialty: v[v.length - 1] ?? '' }))}
          max={1}
          textoError={t('No se pudo cargar la lista de especialidades.')}
        />
      </View>

      <View style={estilosLista.barra}>
        <Text style={estilosLista.total} accessibilityLiveRegion="polite">{total}</Text>
        <View style={estilosLista.conmutador} accessibilityRole="radiogroup">
          {[{ mine: false, texto: t('Todos') }, { mine: true, texto: t('Mis grupos') }].map((o) => {
            const activo = busqueda.mine === o.mine;
            return (
              <TouchableOpacity
                key={o.texto}
                style={[estilosLista.conmutadorBoton, activo && estilosLista.conmutadorActivo]}
                onPress={() => setBusqueda((b) => ({ ...b, mine: o.mine }))}
                accessibilityRole="radio"
                accessibilityState={{ checked: activo }}
              >
                <Text style={[estilosLista.conmutadorTexto, activo && estilosLista.conmutadorTextoActivo]}>{o.texto}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
      {conFiltros ? (
        <TouchableOpacity style={styles.quitar} onPress={limpiar} accessibilityRole="button" hitSlop={6}>
          <Text style={styles.enlace}>{t('Quitar filtros')}</Text>
        </TouchableOpacity>
      ) : null}
      {error && datos ? <Text style={estilosLista.errorBarra} accessibilityRole="alert">{error}</Text> : null}

      <FlatList
        ref={refLista}
        data={resultados}
        keyExtractor={(g) => g._id}
        renderItem={renderItem}
        ItemSeparatorComponent={Separador}
        ListHeaderComponent={secciones ?? undefined}
        ListEmptyComponent={vacio ?? undefined}
        ListFooterComponent={
          <PieLista
            masCargando={lista.masCargando}
            errorMas={lista.errorMas}
            alReintentar={() => lista.pedirMas(true)}
            fin={Boolean(datos && datos.pagina >= datos.paginas && resultados.length > 0)}
            textoFin={t('No hay más grupos.')}
          />
        }
        contentContainerStyle={[estilosLista.contenido, { paddingBottom: insets.bottom + 24 }, cargando && datos ? estilosLista.recargando : null]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        onEndReached={() => lista.pedirMas(false)}
        onEndReachedThreshold={0.5}
        refreshControl={<RefreshControl refreshing={lista.recargando} onRefresh={recargar} tintColor={Colors.primary} colors={[Colors.primary]} />}
      />
    </View>
  );
};

const Separador = () => <View style={styles.separador} />;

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
  panel: {
    paddingHorizontal: MARGEN,
    paddingTop: 12,
    gap: 10,
  },
  ayuda: {
    color: Colors.textSecondary,
    fontSize: 13,
    lineHeight: 18,
  },
  aviso: {
    color: Colors.text,
    fontSize: 13,
    lineHeight: 18,
    padding: 10,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 193, 7, 0.15)',
  },
  campoTexto: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.divider,
    minHeight: Medidas.altoControl,
  },
  entrada: {
    flex: 1,
    color: Colors.text,
    fontSize: 15,
    alignSelf: 'stretch',
  },
  quitar: {
    alignSelf: 'flex-end',
    paddingHorizontal: MARGEN,
    paddingTop: 8,
  },
  enlace: {
    color: Colors.primaryDark,
    fontSize: 14,
    fontWeight: '600',
  },
  secciones: {
    gap: 4,
    marginBottom: 4,
  },
  seccionTitulo: {
    color: Colors.text,
    fontSize: 17,
    fontWeight: '700',
  },
  seccionSiguiente: {
    marginTop: 18,
  },
  cargandoSeccion: {
    alignSelf: 'flex-start',
    marginVertical: 8,
  },
  error: {
    color: Colors.error,
    fontSize: 14,
    lineHeight: 20,
  },
  separador: {
    height: 1,
    backgroundColor: Colors.divider,
  },
});

export default GroupsScreen;
