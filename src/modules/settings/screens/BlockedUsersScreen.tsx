import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import FilaMedico from '../../../components/seguir/FilaMedico';
import Colors from '../../../constants/Colors';
import { Medidas } from '../../../constants/Medidas';
import { useAuth } from '../../../context/AuthContext';
import { useEspecialidades } from '../../../hooks/useEspecialidades';
import { useListaPaginada } from '../../../hooks/useListaPaginada';
import { moderacionService } from '../../../services/moderacion';
import type { UsuarioBloqueado } from '../../../types';
import { fechaCorta } from '../../../utils/perfilPublico';
import { mensajeErrorBloqueo, textoBloqueados } from '../../../utils/moderacion';
import { nombreCompleto } from '../../../utils/perfil';
import { Estado, estilosLista, MARGEN, PieLista } from '../../events/components/comunes';
import { abrirMedico } from '../../doctors/navegacion';
import { t } from '../../../i18n';

// Usuarios bloqueados (F7.09, como el bloque «Usuarios bloqueados» de Mi perfil en la web F7.06): ruta
// /bloqueados (app/bloqueados.tsx), enlazada desde Ajustes › Seguridad. GET /blocks (20 por página, los
// últimos primero) con scroll infinito y «Desbloquear» en cada fila. Al desbloquear, la fila se queda
// marcada como «Desbloqueado» (se puede volver a bloquear desde su perfil); al volver a entrar ya no sale.

const volver = () => {
  if (router.canGoBack()) router.back();
  else router.replace('/settings');
};

const BotonDesbloquear = ({ usuario, alDesbloquear }: { usuario: UsuarioBloqueado; alDesbloquear: (id: string) => void }) => {
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nombre = nombreCompleto(usuario) || t('este usuario');
  const desbloquear = async () => {
    if (enviando) return;
    setEnviando(true);
    setError(null);
    try {
      await moderacionService.desbloquear(usuario._id);
      alDesbloquear(usuario._id);
    } catch (e) {
      // El error sale en la fila.
      setError(mensajeErrorBloqueo(e));
    } finally {
      setEnviando(false);
    }
  };
  return (
    <View style={styles.accion}>
      <TouchableOpacity
        style={[styles.boton, enviando && styles.inactivo]}
        onPress={desbloquear}
        disabled={enviando}
        accessibilityRole="button"
        accessibilityLabel={t('Desbloquear a {nombre}', { nombre })}
        accessibilityState={{ disabled: enviando, busy: enviando }}
      >
        {enviando ? <ActivityIndicator size="small" color={Colors.primaryDark} /> : null}
        <Text style={styles.botonTexto}>{t('Desbloquear')}</Text>
      </TouchableOpacity>
      {error ? <Text style={styles.error} numberOfLines={3}>{error}</Text> : null}
    </View>
  );
};

const BlockedUsersScreen = () => {
  const insets = useSafeAreaInsets();
  const { isLoading, isAuthenticated } = useAuth();
  const { lista: catalogo } = useEspecialidades();
  const [desbloqueados, setDesbloqueados] = useState<Record<string, boolean>>({});

  // Abierta por deep link sin sesión: al login.
  useEffect(() => {
    if (!isLoading && !isAuthenticated) router.replace('/login');
  }, [isLoading, isAuthenticated]);

  const filas = useListaPaginada<UsuarioBloqueado>({
    clave: 'bloqueados',
    cargar: (pagina, signal) => moderacionService.bloqueados(pagina, signal),
    mensaje: (e) => mensajeErrorBloqueo(e),
    textoError: t('No se pudo cargar la lista.'),
    textoErrorMas: t('No se pudieron cargar más usuarios.'),
  });

  const alDesbloquear = useCallback((id: string) => setDesbloqueados((d) => ({ ...d, [id]: true })), []);

  const recargar = useCallback(() => {
    setDesbloqueados({});
    filas.recargar();
  }, [filas]);

  const { datos, cargando, error } = filas;
  const resultados = useMemo(() => datos?.resultados ?? [], [datos]);
  const quedan = datos ? Math.max(0, datos.total - Object.keys(desbloqueados).length) : 0;

  const renderItem = useCallback(({ item }: { item: UsuarioBloqueado }) => (
    <View>
      <FilaMedico usuario={item} catalogo={catalogo} alAbrir={abrirMedico}>
        {desbloqueados[item._id] ? (
          <Text style={styles.chip}>{t('Desbloqueado')}</Text>
        ) : (
          <BotonDesbloquear usuario={item} alDesbloquear={alDesbloquear} />
        )}
      </FilaMedico>
      {item.blockedAt && !desbloqueados[item._id] ? <Text style={styles.fecha}>{t('Bloqueado el {fecha}', { fecha: fechaCorta(item.blockedAt) })}</Text> : null}
    </View>
  ), [catalogo, desbloqueados, alDesbloquear]);

  let vacio: React.ReactElement | null = null;
  if (cargando && !datos) vacio = <Estado icono="ban-outline" titulo={t('Cargando…')} cargando />;
  else if (error && !datos) {
    vacio = <Estado icono="cloud-offline-outline" titulo={t('No se pudo cargar la lista')} texto={error} accion={{ texto: t('Reintentar'), onPress: filas.reintentar }} />;
  } else if (datos) {
    vacio = (
      <Estado
        icono="ban-outline"
        titulo={t('No has bloqueado a nadie')}
        texto={t('Puedes bloquear a un usuario desde su perfil o desde vuestra conversación, en el botón «…».')}
      />
    );
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerBoton} onPress={volver} accessibilityRole="button" accessibilityLabel={t('Volver')}>
          <Ionicons name="arrow-back" size={24} color={Colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1} accessibilityRole="header">{t('Usuarios bloqueados')}</Text>
        <View style={styles.headerHueco} />
      </View>
      <Text style={styles.sub}>
        {datos && datos.total > 0
          ? t('{cuantos}. No pueden ver tu perfil ni escribirte, y tú no ves lo suyo. No se les avisa al desbloquearlos.', { cuantos: textoBloqueados(quedan) })
          : t('Quien bloqueas no puede ver tu perfil ni escribirte, y tú dejas de ver lo suyo.')}
      </Text>
      {error && datos ? <Text style={estilosLista.errorBarra} accessibilityRole="alert">{error}</Text> : null}
      <FlatList
        data={resultados}
        keyExtractor={(u) => u._id}
        renderItem={renderItem}
        ItemSeparatorComponent={Separador}
        ListEmptyComponent={vacio ?? undefined}
        ListFooterComponent={
          <PieLista
            masCargando={filas.masCargando}
            errorMas={filas.errorMas}
            alReintentar={() => filas.pedirMas(true)}
            fin={Boolean(datos && datos.pagina >= datos.paginas && resultados.length > 0 && datos.paginas > 1)}
            textoFin={t('No hay más usuarios.')}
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
  sub: {
    color: Colors.textSecondary,
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
    paddingHorizontal: MARGEN,
    paddingBottom: 10,
  },
  accion: {
    alignItems: 'flex-end',
    maxWidth: 150,
    gap: 4,
  },
  boton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: Medidas.altoControlSm,
    paddingHorizontal: 14,
    borderRadius: Medidas.altoControlSm / 2,
    borderWidth: 1,
    borderColor: Colors.primaryDark,
  },
  botonTexto: {
    color: Colors.primaryDark,
    fontSize: 14,
    fontWeight: '600',
  },
  inactivo: { opacity: 0.6 },
  error: {
    color: Colors.error,
    fontSize: 12,
    textAlign: 'right',
  },
  chip: {
    color: Colors.textSecondary,
    fontSize: 12,
    fontWeight: '700',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: Colors.surfaceGray,
  },
  fecha: {
    color: Colors.textSecondary,
    fontSize: 12,
    marginLeft: 60,
    marginTop: -6,
    paddingBottom: 8,
  },
  separador: {
    height: 1,
    backgroundColor: Colors.divider,
  },
});

export default BlockedUsersScreen;
