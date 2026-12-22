import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import FilaMedico from '../../../components/seguir/FilaMedico';
import Colors from '../../../constants/Colors';
import { Medidas } from '../../../constants/Medidas';
import { useAuth } from '../../../context/AuthContext';
import { useEspecialidades } from '../../../hooks/useEspecialidades';
import { useListaPaginada } from '../../../hooks/useListaPaginada';
import { gruposService } from '../../../services/grupos';
import { t } from '../../../i18n';
import type { MiembroGrupo } from '../../../types';
import { mensajeErrorMiembros, textoGrupoNoDisponible, textoMiembros } from '../../../utils/grupos';
import { idDeRuta } from '../../../utils/perfilPublico';
import { abrirMedico } from '../../doctors/navegacion';
import { Estado, estilosLista, PieLista } from '../../events/components/comunes';

// Miembros de un grupo (F5.13; el bloque «Miembros» de la web, F5.09): ruta /grupos/<id>/miembros
// (app/grupos/[id]/miembros.tsx). GET /groups/:id/members, 20 por página (los últimos en unirse
// primero) con scroll infinito; cada fila abre el perfil del médico (allí está el botón seguir).

const volver = () => {
  if (router.canGoBack()) router.back();
  else router.replace('/home');
};

const GroupMembersScreen = () => {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = idDeRuta(params.id);
  const { user, isLoading, isAuthenticated } = useAuth();

  // Abierta por deep link sin sesión: al login.
  useEffect(() => {
    if (!isLoading && !isAuthenticated) router.replace('/login');
  }, [isLoading, isAuthenticated]);
  const { lista: catalogo } = useEspecialidades();

  const lista = useListaPaginada<MiembroGrupo>({
    clave: id ?? '',
    cargar: (pagina, signal) => gruposService.miembros(id ?? '', pagina, signal),
    problema: id ? null : textoGrupoNoDisponible(),
    mensaje: (e) => mensajeErrorMiembros(e),
    textoError: t('No se pudieron cargar los miembros.'),
    textoErrorMas: t('No se pudieron cargar más miembros.'),
  });
  const { datos, cargando, error } = lista;
  const resultados = datos?.resultados ?? [];

  const renderItem = useCallback(
    ({ item }: { item: MiembroGrupo }) => (
      <FilaMedico usuario={item} catalogo={catalogo} alAbrir={abrirMedico}>
        {item._id === user?._id ? <Text style={styles.chipTu}>{t('Tú')}</Text> : <Ionicons name="chevron-forward" size={20} color={Colors.accent} />}
      </FilaMedico>
    ),
    [catalogo, user?._id],
  );

  let vacio: React.ReactElement | null = null;
  if (cargando && !datos) vacio = <Estado icono="people-outline" titulo={t('Cargando miembros…')} cargando />;
  else if (error && !datos) {
    vacio = <Estado icono="cloud-offline-outline" titulo={t('No se pudieron cargar los miembros')} texto={error} accion={{ texto: t('Reintentar'), onPress: lista.reintentar }} />;
  } else if (datos) {
    vacio = <Estado icono="people-outline" titulo={t('Todavía no hay miembros')} texto={t('Cuando alguien se una al grupo aparecerá aquí.')} />;
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerBoton} onPress={volver} accessibilityRole="button" accessibilityLabel={t('Volver')}>
          <Ionicons name="arrow-back" size={24} color={Colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} accessibilityRole="header">{t('Miembros')}</Text>
        <View style={styles.headerHueco} />
      </View>
      <View style={estilosLista.barra}>
        <Text style={estilosLista.total} accessibilityLiveRegion="polite">
          {cargando ? t('Cargando…') : datos ? textoMiembros(datos.total) : ''}
        </Text>
      </View>
      {error && datos ? <Text style={estilosLista.errorBarra} accessibilityRole="alert">{error}</Text> : null}
      <FlatList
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
            textoFin={t('No hay más miembros.')}
          />
        }
        contentContainerStyle={[estilosLista.contenido, { paddingBottom: insets.bottom + 24 }, cargando && datos ? estilosLista.recargando : null]}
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

export default GroupMembersScreen;
