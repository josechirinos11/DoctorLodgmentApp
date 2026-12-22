import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import BotonSeguir from '../../../components/seguir/BotonSeguir';
import FilaMedico from '../../../components/seguir/FilaMedico';
import Colors from '../../../constants/Colors';
import { Medidas } from '../../../constants/Medidas';
import { useAuth } from '../../../context/AuthContext';
import { useEspecialidades } from '../../../hooks/useEspecialidades';
import { useListaPaginada } from '../../../hooks/useListaPaginada';
import { perfilesService } from '../../../services/perfiles';
import { t } from '../../../i18n';
import type { MedicoSeguimiento, PerfilPublico, Seguimiento } from '../../../types';
import { nombreCompleto } from '../../../utils/perfil';
import { esPerfilNoDisponible, idDeRuta, textoNoDisponible, textoPerfilNoDisponible } from '../../../utils/perfilPublico';
import {
  conCambiosSeguimiento, LISTAS_SEGUIMIENTO, type ListaSeguimiento, mensajeErrorListaSeguimiento, textoListaVacia, textoSeguidores,
  textoSeguidos,
} from '../../../utils/seguir';
import { Estado, estilosLista, MARGEN, PieLista } from '../../events/components/comunes';
import { abrirMedico, abrirMedicos, useCambiosSeguimiento } from '../navegacion';

// Seguidores y seguidos de un médico (F5.12; como /medicos/:id/seguidores|siguiendo de la web, F5.08):
// rutas /medicos/<id>/seguidores y /medicos/<id>/siguiendo (app/medicos/[id]/...), con pestañas para
// pasar de una a otra. GET /profiles/:id/followers|following (F5.01), 20 por página con scroll
// infinito. Cada fila abre el perfil y lleva su botón seguir (la API dice si ya lo sigo); al dejar de
// seguir, la fila se queda (se puede volver a seguir). Si la lista es la mía, mis contadores cambian
// al seguir o dejar a alguien, así que se recarga la cabecera.

type Cabecera =
  | { estado: 'cargando' }
  | { estado: 'listo'; perfil: PerfilPublico }
  | { estado: 'no_disponible' }
  | { estado: 'error'; mensaje: string };

const volver = () => {
  if (router.canGoBack()) router.back();
  else router.replace('/home');
};

const FollowListScreen = ({ lista: listaInicial }: { lista: ListaSeguimiento }) => {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = idDeRuta(params.id);
  const { user, isLoading, isAuthenticated } = useAuth();

  // Abierta por deep link sin sesión: al login.
  useEffect(() => {
    if (!isLoading && !isAuthenticated) router.replace('/login');
  }, [isLoading, isAuthenticated]);
  const { lista: catalogo } = useEspecialidades();
  const [lista, setLista] = useState<ListaSeguimiento>(listaInicial);
  const [cabecera, setCabecera] = useState<Cabecera>({ estado: 'cargando' });
  const [intentoCabecera, setIntentoCabecera] = useState(0);
  // Seguir/dejar hechos aquí o en otra pantalla: la fila usa el último conocido.
  const [cambios, setCambios] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!id) {
      setCabecera({ estado: 'no_disponible' });
      return undefined;
    }
    const control = new AbortController();
    perfilesService
      .ver(id, control.signal)
      .then((perfil) => !control.signal.aborted && setCabecera({ estado: 'listo', perfil }))
      .catch((e) => {
        if (control.signal.aborted) return;
        if (esPerfilNoDisponible(e)) setCabecera({ estado: 'no_disponible' });
        else setCabecera((c) => (c.estado === 'listo' ? c : { estado: 'error', mensaje: mensajeErrorListaSeguimiento(e) }));
      });
    return () => control.abort();
  }, [id, intentoCabecera]);
  const recargarCabecera = useCallback(() => setIntentoCabecera((n) => n + 1), []);

  const filas = useListaPaginada<MedicoSeguimiento>({
    clave: `${id}:${lista}`,
    cargar: (pagina, signal) => (lista === 'siguiendo' ? perfilesService.seguidos(id ?? '', pagina, signal) : perfilesService.seguidores(id ?? '', pagina, signal)),
    problema: id ? null : textoNoDisponible(),
    mensaje: (e) => mensajeErrorListaSeguimiento(e),
    textoError: t('No se pudo cargar la lista.'),
    textoErrorMas: t('No se pudieron cargar más médicos.'),
  });

  const propia = Boolean(id && user?._id === id);

  // Al volver de un perfil donde se siguió o dejó a alguien: se aplica a sus filas y, si la lista es la
  // mía, se recargan mis contadores.
  const alVolver = useCallback((cambiados: Record<string, boolean>) => {
    setCambios((c) => ({ ...c, ...cambiados }));
    if (propia) recargarCabecera();
  }, [propia, recargarCabecera]);
  const marcarVistos = useCambiosSeguimiento(alVolver);

  const alCambiar = useCallback((filaId: string) => (nuevo: Seguimiento) => {
    marcarVistos();
    setCambios((c) => ({ ...c, [filaId]: nuevo.following }));
    if (propia) recargarCabecera();
  }, [marcarVistos, propia, recargarCabecera]);

  const resultados = useMemo(() => conCambiosSeguimiento(filas.datos?.resultados ?? [], cambios), [filas.datos, cambios]);

  const renderItem = useCallback(
    ({ item }: { item: MedicoSeguimiento }) => (
      <FilaMedico usuario={item} catalogo={catalogo} alAbrir={abrirMedico}>
        {item._id === user?._id ? (
          <Text style={styles.chipTu}>{t('Tú')}</Text>
        ) : (
          <BotonSeguir perfil={item} estado={{ following: item.following }} alCambiar={alCambiar(item._id)} compacto />
        )}
      </FilaMedico>
    ),
    [catalogo, user?._id, alCambiar],
  );

  const recargar = () => {
    filas.recargar();
    recargarCabecera();
  };

  if (cabecera.estado === 'no_disponible') {
    return (
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <StatusBar style="dark" />
        <Encabezado titulo={textoPerfilNoDisponible()} />
        <Estado icono="person-remove-outline" titulo={textoPerfilNoDisponible()} texto={textoNoDisponible()} />
      </View>
    );
  }

  const perfil = cabecera.estado === 'listo' ? cabecera.perfil : null;
  const seguimiento = perfil?.seguimiento;
  const nombre = perfil ? nombreCompleto(perfil.usuario) || t('Médico sin nombre') : t('Médico');
  const contadores: Record<ListaSeguimiento, string> = {
    seguidores: seguimiento ? textoSeguidores(seguimiento.followersCount) : '',
    siguiendo: seguimiento ? textoSeguidos(seguimiento.followingCount) : '',
  };
  const numeros: Record<ListaSeguimiento, number | null> = {
    seguidores: seguimiento ? seguimiento.followersCount : null,
    siguiendo: seguimiento ? seguimiento.followingCount : null,
  };
  const { datos, cargando, error } = filas;

  let vacio: React.ReactElement | null = null;
  if (cargando && !datos) vacio = <Estado icono="people-outline" titulo={t('Cargando…')} cargando />;
  else if (error && !datos) {
    vacio = <Estado icono="cloud-offline-outline" titulo={t('No se pudo cargar la lista')} texto={error} accion={{ texto: t('Reintentar'), onPress: filas.reintentar }} />;
  } else if (datos) {
    vacio = (
      <Estado
        icono="people-outline"
        titulo={textoListaVacia(lista, propia)}
        accion={propia && lista === 'siguiendo' ? { texto: t('Buscar médicos'), onPress: () => abrirMedicos() } : undefined}
      />
    );
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />
      <Encabezado titulo={nombre} />
      {cabecera.estado === 'cargando' ? <ActivityIndicator style={styles.cargandoCabecera} color={Colors.primary} /> : null}
      {cabecera.estado === 'error' ? <Text style={estilosLista.errorBarra}>{cabecera.mensaje}</Text> : null}
      <Text style={styles.sub}>{propia ? t('Quién te sigue y a quién sigues.') : t('Quién le sigue y a quién sigue.')}</Text>

      <View style={styles.pestanas} accessibilityRole="tablist">
        {(Object.keys(LISTAS_SEGUIMIENTO) as ListaSeguimiento[]).map((l) => {
          const activa = l === lista;
          return (
            <TouchableOpacity
              key={l}
              style={[styles.pestana, activa && styles.pestanaActiva]}
              onPress={() => setLista(l)}
              accessibilityRole="tab"
              accessibilityState={{ selected: activa }}
              accessibilityLabel={contadores[l] ? `${LISTAS_SEGUIMIENTO[l].texto}: ${contadores[l]}` : LISTAS_SEGUIMIENTO[l].texto}
            >
              <Text style={[styles.pestanaTexto, activa && styles.pestanaTextoActiva]}>
                {numeros[l] !== null ? `${LISTAS_SEGUIMIENTO[l].texto} (${numeros[l]})` : LISTAS_SEGUIMIENTO[l].texto}
              </Text>
            </TouchableOpacity>
          );
        })}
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
            masCargando={filas.masCargando}
            errorMas={filas.errorMas}
            alReintentar={() => filas.pedirMas(true)}
            fin={Boolean(datos && datos.pagina >= datos.paginas && resultados.length > 0 && datos.paginas > 1)}
            textoFin={t('No hay más médicos.')}
          />
        }
        contentContainerStyle={[estilosLista.contenido, { paddingBottom: insets.bottom + 24 }, cargando && datos ? estilosLista.recargando : null]}
        onEndReached={() => filas.pedirMas(false)}
        onEndReachedThreshold={0.5}
        refreshControl={<RefreshControl refreshing={filas.recargando} onRefresh={recargar} tintColor={Colors.primary} colors={[Colors.primary]} />}
      />
    </View>
  );
};

const Encabezado = ({ titulo }: { titulo: string }) => (
  <View style={styles.header}>
    <TouchableOpacity style={styles.headerBoton} onPress={volver} accessibilityRole="button" accessibilityLabel={t('Volver')}>
      <Ionicons name="arrow-back" size={24} color={Colors.text} />
    </TouchableOpacity>
    <Text style={styles.headerTitle} numberOfLines={1} accessibilityRole="header">{titulo}</Text>
    <View style={styles.headerHueco} />
  </View>
);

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
  cargandoCabecera: {
    paddingBottom: 4,
  },
  sub: {
    color: Colors.textSecondary,
    fontSize: 13,
    textAlign: 'center',
    paddingHorizontal: MARGEN,
    paddingBottom: 10,
  },
  pestanas: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
  },
  pestana: {
    flex: 1,
    alignItems: 'center',
    borderBottomWidth: 3,
    borderBottomColor: 'transparent',
    minHeight: Medidas.altoControlSm,
    justifyContent: 'center',
  },
  pestanaActiva: {
    borderBottomColor: Colors.primaryDark,
  },
  pestanaTexto: {
    color: Colors.textSecondary,
    fontSize: 15,
    fontWeight: '600',
  },
  pestanaTextoActiva: {
    color: Colors.primaryDark,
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

export default FollowListScreen;
