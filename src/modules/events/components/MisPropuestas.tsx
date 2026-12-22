import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useState } from 'react';
import { Alert, FlatList, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import TarjetaEvento from '../../../components/TarjetaEvento';
import Colors from '../../../constants/Colors';
import { Medidas } from '../../../constants/Medidas';
import { useAuth } from '../../../context/AuthContext';
import { useEspecialidades } from '../../../hooks/useEspecialidades';
import { useListaPaginada } from '../../../hooks/useListaPaginada';
import { t } from '../../../i18n';
import { eventosService } from '../../../services/eventos';
import type { EstadoPropuesta, Evento } from '../../../types';
import {
  debeRecargarPropuesta, esAdminEventos, ESTADOS_MIOS, explicacionPropuesta, mensajeErrorEventos, mensajeErrorPropuesta, puedeEditarEvento,
  puedeRetirarEvento, textoPropuestas,
} from '../../../utils/eventos';
import { abrirEvento, abrirFormEvento, avisarCambioPropuestas, useRecargaTrasPropuestas } from '../navegacion';
import { Estado, estilosLista, MARGEN, PieLista, Separador } from './comunes';

// «Mis propuestas» (F4.11 sobre GET /events/mine, F4.02; como la pestaña `?vista=mias` de la web,
// F4.08): los eventos que dio de alta el usuario (sin los retirados), los más recientes primero,
// con su estado y el motivo si se rechazaron. Editar mientras está pendiente; retirar si está
// pendiente o rechazado (pasa a «retirado» y deja de salir aquí). Se recarga al volver del
// formulario o del detalle si algo cambió.

const MisPropuestas = () => {
  const { width } = useWindowDimensions();
  const { user } = useAuth();
  const [status, setStatus] = useState<EstadoPropuesta | ''>('');
  const [hecho, setHecho] = useState('');
  const [errorAccion, setErrorAccion] = useState('');
  const [retirando, setRetirando] = useState<string | null>(null);
  const especialidades = useEspecialidades();
  const lista = useListaPaginada<Evento>({
    clave: status || 'todas',
    cargar: (pagina, signal) => eventosService.mias(status, pagina, signal),
    mensaje: mensajeErrorEventos,
    textoError: t('No se pudieron cargar tus propuestas.'),
    textoErrorMas: t('No se pudieron cargar más propuestas.'),
  });
  const { datos, cargando, error, reintentar } = lista;
  useRecargaTrasPropuestas(reintentar);
  const anchoTarjeta = width - MARGEN * 2;
  const catalogo = especialidades.lista;
  const maximo = (datos as { maxPropuestasDia?: number } | null)?.maxPropuestasDia ?? 0;

  const cambiarEstado = (s: EstadoPropuesta | '') => {
    setHecho('');
    setErrorAccion('');
    setStatus(s);
  };

  const retirar = useCallback((e: Evento) => {
    Alert.alert(
      t('Retirar la propuesta'),
      t('¿Retirar la propuesta «{titulo}»? No se publicará y no podrás recuperarla.', { titulo: e.title }),
      [
        { text: t('Cancelar'), style: 'cancel' },
        {
          text: t('Retirar'),
          style: 'destructive',
          onPress: async () => {
            setRetirando(e._id);
            setHecho('');
            setErrorAccion('');
            try {
              await eventosService.retirar(e._id);
              setHecho(t('Has retirado «{titulo}».', { titulo: e.title }));
              avisarCambioPropuestas();
              reintentar();
            } catch (err) {
              setErrorAccion(mensajeErrorPropuesta(err));
              if (debeRecargarPropuesta(err)) reintentar();
            } finally {
              setRetirando(null);
            }
          },
        },
      ],
    );
  }, [reintentar]);

  const renderItem = useCallback(({ item: e }: { item: Evento }) => {
    const editar = puedeEditarEvento(e, user);
    const retirable = puedeRetirarEvento(e, user);
    return (
      <TarjetaEvento
        evento={e}
        ancho={anchoTarjeta}
        catalogo={catalogo}
        alAbrir={abrirEvento}
        propuesta
        extra={(
          <>
            <Text style={[styles.explicacion, e.status === 'rechazado' && styles.motivo]}>{explicacionPropuesta(e)}</Text>
            {editar || retirable ? (
              <View style={styles.acciones}>
                {editar ? (
                  <TouchableOpacity style={styles.boton} onPress={() => abrirFormEvento(e._id)} accessibilityRole="button" accessibilityLabel={t('Editar «{titulo}»', { titulo: e.title })}>
                    <Ionicons name="create-outline" size={18} color={Colors.primaryDark} />
                    <Text style={styles.botonTexto}>{t('Editar')}</Text>
                  </TouchableOpacity>
                ) : null}
                {retirable ? (
                  <TouchableOpacity
                    style={[styles.boton, styles.botonPeligro, retirando === e._id && styles.inactivo]}
                    onPress={() => retirar(e)}
                    disabled={Boolean(retirando)}
                    accessibilityRole="button"
                    accessibilityLabel={t('Retirar «{titulo}»', { titulo: e.title })}
                  >
                    <Ionicons name="close-circle-outline" size={18} color={Colors.error} />
                    <Text style={[styles.botonTexto, styles.botonTextoPeligro]}>{retirando === e._id ? t('Retirando…') : t('Retirar')}</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            ) : null}
          </>
        )}
      />
    );
  }, [anchoTarjeta, catalogo, user, retirando, retirar]);

  let vacio: React.ReactElement | null = null;
  if (cargando) vacio = <Estado icono="calendar-outline" titulo={t('Cargando tus propuestas…')} cargando />;
  else if (error && !datos) {
    vacio = <Estado icono="cloud-offline-outline" titulo={t('No se pudieron cargar tus propuestas')} texto={error} accion={{ texto: t('Reintentar'), onPress: lista.reintentar }} />;
  } else if (datos) {
    vacio = (
      <Estado
        icono="megaphone-outline"
        titulo={status ? t('No tienes propuestas en este estado') : t('Todavía no has propuesto ningún evento')}
        texto={t('¿Conoces un congreso, una jornada o un curso que falte? Propónlo y, cuando un administrador lo apruebe, lo verán todos.')}
        accion={{ texto: t('Proponer un evento'), onPress: () => abrirFormEvento() }}
      />
    );
  }

  return (
    <View style={styles.flex}>
      <View style={estilosLista.barra}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.estados} accessibilityRole="tablist">
          {ESTADOS_MIOS.map((s) => (
            <TouchableOpacity
              key={s.valor || 'todas'}
              style={[styles.estado, status === s.valor && styles.estadoActivo]}
              onPress={() => cambiarEstado(s.valor)}
              accessibilityRole="tab"
              accessibilityState={{ selected: status === s.valor }}
            >
              <Text style={[styles.estadoTexto, status === s.valor && styles.estadoTextoActivo]}>{s.texto}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>
      <View style={styles.resumen}>
        <Text style={estilosLista.total} accessibilityLiveRegion="polite">
          {cargando ? t('Cargando…') : datos ? textoPropuestas(datos.total) : ''}
        </Text>
        {maximo > 0 && !esAdminEventos(user) ? (
          <Text style={styles.tenue}>{t('Puedes proponer hasta {n} eventos cada 24 horas. Un administrador revisa cada propuesta antes de publicarla.', { n: maximo })}</Text>
        ) : null}
        {hecho ? <Text style={styles.hecho} accessibilityLiveRegion="polite">{hecho}</Text> : null}
        {errorAccion ? <Text style={styles.errorAccion} accessibilityRole="alert">{errorAccion}</Text> : null}
      </View>
      {error && datos ? <Text style={estilosLista.errorBarra}>{error}</Text> : null}
      <FlatList
        data={datos?.resultados ?? []}
        keyExtractor={(e) => e._id}
        renderItem={renderItem}
        extraData={retirando}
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
        refreshControl={<RefreshControl refreshing={lista.recargando} onRefresh={lista.recargar} tintColor={Colors.primary} colors={[Colors.primary]} />}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  estados: {
    gap: 8,
  },
  estado: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  estadoActivo: {
    backgroundColor: Colors.primaryDark,
    borderColor: Colors.primaryDark,
  },
  estadoTexto: {
    color: Colors.text,
    fontSize: 14,
    fontWeight: '500',
  },
  estadoTextoActivo: {
    color: Colors.textLight,
    fontWeight: '600',
  },
  resumen: {
    paddingHorizontal: MARGEN,
    paddingTop: 10,
    gap: 6,
  },
  tenue: {
    color: Colors.textSecondary,
    fontSize: 13,
    lineHeight: 18,
  },
  hecho: {
    color: Colors.primaryDark,
    fontSize: 14,
    fontWeight: '600',
  },
  errorAccion: {
    color: Colors.error,
    fontSize: 14,
    lineHeight: 20,
  },
  explicacion: {
    color: Colors.textSecondary,
    fontSize: 14,
    lineHeight: 20,
  },
  motivo: {
    color: '#B71C1C',
  },
  acciones: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  boton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    height: Medidas.altoControlSm,
    borderRadius: Medidas.altoControlSm / 2,
    borderWidth: 1,
    borderColor: Colors.primaryDark,
  },
  botonPeligro: {
    borderColor: Colors.error,
  },
  botonTexto: {
    color: Colors.primaryDark,
    fontSize: 15,
    fontWeight: '600',
  },
  botonTextoPeligro: {
    color: Colors.error,
  },
  inactivo: {
    opacity: 0.45,
  },
});

export default MisPropuestas;
