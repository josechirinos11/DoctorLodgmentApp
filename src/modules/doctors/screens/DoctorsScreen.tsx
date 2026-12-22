import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import SelectorEspecialidades from '../../../components/SelectorEspecialidades';
import FilaMedico from '../../../components/seguir/FilaMedico';
import Colors from '../../../constants/Colors';
import { Medidas } from '../../../constants/Medidas';
import { useAuth } from '../../../context/AuthContext';
import { useEspecialidades } from '../../../hooks/useEspecialidades';
import { useListaPaginada } from '../../../hooks/useListaPaginada';
import { perfilesService } from '../../../services/perfiles';
import { t } from '../../../i18n';
import type { UsuarioPublico } from '../../../types';
import {
  consultaMedicos, especialidadDeRuta, FORM_MEDICOS_VACIO, type FormMedicos, hayFiltrosMedicos, MAX_TEXTO_MEDICOS, mensajeErrorMedicos,
  PAUSA_BUSQUEDA_MS, textoTotalMedicos,
} from '../../../utils/seguir';
import { Estado, estilosLista, MARGEN, PieLista } from '../../events/components/comunes';
import { abrirMedico } from '../navegacion';

// Directorio de colegas (F5.12; sustituye a la antigua pantalla de contactos con datos inventados;
// como /medicos de la web, F5.08): GET /profiles (F1.02) con médicos de título verificado por nombre,
// especialidad y país, 20 por página ordenados por nombre, con scroll infinito. Cada fila abre el
// perfil público, donde está el botón seguir (la API del directorio no dice si ya lo sigo).
// Ruta /medicos (app/medicos/index.tsx); con ?specialty=<código> sale ya filtrado (aviso del feed).

const volver = () => {
  if (router.canGoBack()) router.back();
  else router.replace('/home');
};

const DoctorsScreen = () => {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ specialty?: string | string[] }>();
  const { user, isLoading, isAuthenticated } = useAuth();

  // Abierta por deep link sin sesión: al login.
  useEffect(() => {
    if (!isLoading && !isAuthenticated) router.replace('/login');
  }, [isLoading, isAuthenticated]);
  const especialidades = useEspecialidades();
  const [busqueda, setBusqueda] = useState<FormMedicos>(() => ({ ...FORM_MEDICOS_VACIO, specialty: especialidadDeRuta(params.specialty) }));
  const [texto, setTexto] = useState('');
  const [pais, setPais] = useState('');
  const refLista = useRef<FlatList<UsuarioPublico>>(null);

  // Nombre y país se buscan tras una pausa al escribir (no una petición por letra) o al pulsar «Buscar».
  useEffect(() => {
    const t = setTimeout(() => setBusqueda((b) => (b.q === texto && b.country === pais ? b : { ...b, q: texto, country: pais })), PAUSA_BUSQUEDA_MS);
    return () => clearTimeout(t);
  }, [texto, pais]);
  const buscarYa = () => setBusqueda((b) => ({ ...b, q: texto, country: pais }));

  const clave = JSON.stringify(consultaMedicos(busqueda));
  const lista = useListaPaginada<UsuarioPublico>({
    clave,
    cargar: (pagina, signal) => perfilesService.buscar(consultaMedicos(busqueda, pagina), signal),
    mensaje: (e) => mensajeErrorMedicos(e),
    textoError: t('No se pudo hacer la búsqueda.'),
    textoErrorMas: t('No se pudieron cargar más médicos.'),
  });
  const { datos, cargando, error } = lista;

  // Búsqueda nueva: la lista vuelve arriba.
  useEffect(() => {
    refLista.current?.scrollToOffset({ offset: 0, animated: false });
  }, [clave]);

  const limpiar = () => {
    setTexto('');
    setPais('');
    setBusqueda(FORM_MEDICOS_VACIO);
  };

  const catalogo = especialidades.lista;
  const resultados = useMemo(() => datos?.resultados ?? [], [datos]);
  const conFiltros = hayFiltrosMedicos(busqueda) || Boolean(texto.trim() || pais.trim());

  const renderItem = useCallback(
    ({ item }: { item: UsuarioPublico }) => (
      <FilaMedico usuario={item} catalogo={catalogo} alAbrir={abrirMedico}>
        {item._id === user?._id ? <Text style={styles.chipTu}>{t('Tú')}</Text> : <Ionicons name="chevron-forward" size={20} color={Colors.accent} />}
      </FilaMedico>
    ),
    [catalogo, user?._id],
  );

  let vacio: React.ReactElement | null = null;
  if (cargando && !datos) vacio = <Estado icono="people-outline" titulo={t('Buscando médicos…')} cargando />;
  else if (error && !datos) {
    vacio = <Estado icono="cloud-offline-outline" titulo={t('No se pudo hacer la búsqueda')} texto={error} accion={{ texto: t('Reintentar'), onPress: lista.reintentar }} />;
  } else if (datos) {
    vacio = (
      <Estado
        icono="people-outline"
        titulo={hayFiltrosMedicos(busqueda) ? t('No hay médicos con estos filtros') : t('Todavía no hay médicos verificados')}
        texto={t('Prueba con otro nombre, otra especialidad o sin país. Solo aparecen médicos con el título verificado.')}
        accion={conFiltros ? { texto: t('Quitar filtros'), onPress: limpiar } : undefined}
      />
    );
  }

  let total = '';
  if (cargando) total = t('Buscando…');
  else if (datos) {
    total = hayFiltrosMedicos(busqueda)
      ? t('{total} con estos filtros', { total: textoTotalMedicos(datos.total) })
      : textoTotalMedicos(datos.total);
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerBoton} onPress={volver} accessibilityRole="button" accessibilityLabel={t('Volver')}>
          <Ionicons name="arrow-back" size={24} color={Colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} accessibilityRole="header">{t('Médicos')}</Text>
        <View style={styles.headerHueco} />
      </View>

      <View style={styles.panel}>
        <Text style={styles.ayuda}>{t('Busca colegas con el título verificado y síguelos para ver lo que publican.')}</Text>
        <View style={styles.campoTexto}>
          <Ionicons name="search" size={20} color={Colors.textSecondary} />
          <TextInput
            style={styles.entrada}
            value={texto}
            onChangeText={setTexto}
            onSubmitEditing={buscarYa}
            placeholder={t('Nombre o apellidos')}
            placeholderTextColor={Colors.textSecondary}
            returnKeyType="search"
            maxLength={MAX_TEXTO_MEDICOS}
            autoCorrect={false}
            accessibilityLabel={t('Buscar médicos por nombre')}
          />
          {texto ? (
            <TouchableOpacity onPress={() => setTexto('')} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('Borrar el nombre')}>
              <Ionicons name="close-circle" size={20} color={Colors.accent} />
            </TouchableOpacity>
          ) : null}
        </View>
        <View style={styles.campoTexto}>
          <Ionicons name="flag-outline" size={20} color={Colors.textSecondary} />
          <TextInput
            style={styles.entrada}
            value={pais}
            onChangeText={setPais}
            onSubmitEditing={buscarYa}
            placeholder={t('País (p. ej. España)')}
            placeholderTextColor={Colors.textSecondary}
            returnKeyType="search"
            maxLength={MAX_TEXTO_MEDICOS}
            autoCorrect={false}
            autoComplete="country"
            accessibilityLabel={t('Filtrar por país')}
          />
          {pais ? (
            <TouchableOpacity onPress={() => setPais('')} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('Borrar el país')}>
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
        {conFiltros ? (
          <TouchableOpacity onPress={limpiar} accessibilityRole="button" hitSlop={6}>
            <Text style={styles.enlace}>{t('Quitar filtros')}</Text>
          </TouchableOpacity>
        ) : null}
      </View>
      {error && datos ? <Text style={estilosLista.errorBarra} accessibilityRole="alert">{error}</Text> : null}

      <FlatList
        ref={refLista}
        data={resultados}
        keyExtractor={(m) => m._id}
        renderItem={renderItem}
        ItemSeparatorComponent={Separador}
        ListEmptyComponent={vacio ?? undefined}
        ListFooterComponent={
          <PieLista
            masCargando={lista.masCargando}
            errorMas={lista.errorMas}
            alReintentar={() => lista.pedirMas(true)}
            fin={Boolean(datos && datos.pagina >= datos.paginas && resultados.length > 0)}
            textoFin={t('No hay más médicos.')}
          />
        }
        contentContainerStyle={[estilosLista.contenido, { paddingBottom: insets.bottom + 24 }, cargando && datos ? estilosLista.recargando : null]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        onEndReached={() => lista.pedirMas(false)}
        onEndReachedThreshold={0.5}
        refreshControl={<RefreshControl refreshing={lista.recargando} onRefresh={lista.recargar} tintColor={Colors.primary} colors={[Colors.primary]} />}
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
  enlace: {
    color: Colors.primaryDark,
    fontSize: 14,
    fontWeight: '600',
  },
  chipTu: {
    color: Colors.primaryDark,
    fontSize: 12,
    fontWeight: '700',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: 'rgba(139, 195, 74, 0.2)',
  },
  separador: {
    height: 1,
    backgroundColor: Colors.divider,
  },
});

export default DoctorsScreen;
