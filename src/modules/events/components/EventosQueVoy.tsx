import React, { useCallback, useState } from 'react';
import { FlatList, RefreshControl, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import TarjetaEvento from '../../../components/TarjetaEvento';
import Colors from '../../../constants/Colors';
import { AREA_TOQUE_SM } from '../../../constants/Medidas';
import { useEspecialidades } from '../../../hooks/useEspecialidades';
import { useListaPaginada } from '../../../hooks/useListaPaginada';
import { t } from '../../../i18n';
import { eventosService } from '../../../services/eventos';
import type { Evento, PeriodoAsistencia } from '../../../types';
import { mensajeErrorEventos, TEXTO_PERIODO, textoTotalEventos } from '../../../utils/eventos';
import { abrirEvento, useRecargaTrasAsistencia } from '../navegacion';
import { Estado, estilosLista, MARGEN, PieLista, Separador } from './comunes';

// «A los que voy» (F4.09 sobre GET /events/attending, F4.03): próximos (en curso incluidos, el más
// cercano primero) o pasados (el más reciente primero). Salen también los cancelados a los que se
// apuntó (la tarjeta lo indica). No admite filtros.

const PERIODOS: PeriodoAsistencia[] = ['proximos', 'pasados'];

const EventosQueVoy = ({ alVerTodos }: { alVerTodos: () => void }) => {
  const { width } = useWindowDimensions();
  const [period, setPeriod] = useState<PeriodoAsistencia>('proximos');
  const especialidades = useEspecialidades();
  const lista = useListaPaginada<Evento>({
    clave: period,
    cargar: (pagina, signal) => eventosService.aLosQueVoy(period, pagina, signal),
    mensaje: mensajeErrorEventos,
    textoError: t('No se pudieron cargar tus eventos.'),
    textoErrorMas: t('No se pudieron cargar más eventos.'),
  });
  const { datos, cargando, error } = lista;
  // Al volver del detalle (F4.10) tras marcar o quitar la asistencia, se recarga.
  useRecargaTrasAsistencia(lista.reintentar);
  const anchoTarjeta = width - MARGEN * 2;
  const catalogo = especialidades.lista;

  const renderItem = useCallback(
    ({ item }: { item: Evento }) => <TarjetaEvento evento={item} ancho={anchoTarjeta} catalogo={catalogo} alAbrir={abrirEvento} />,
    [anchoTarjeta, catalogo],
  );

  let vacio: React.ReactElement | null = null;
  if (cargando) vacio = <Estado icono="calendar-outline" titulo={t('Cargando tus eventos…')} cargando />;
  else if (error && !datos) {
    vacio = <Estado icono="cloud-offline-outline" titulo={t('No se pudieron cargar tus eventos')} texto={error} accion={{ texto: t('Reintentar'), onPress: lista.reintentar }} />;
  } else if (datos) {
    vacio = (
      <Estado
        icono="calendar-outline"
        titulo={period === 'pasados' ? t('Todavía no has ido a ningún evento') : t('No te has apuntado a ningún evento próximo')}
        texto={t('Abre un evento y marca «Voy a asistir» para que aparezca aquí y otros colegas sepan que vas.')}
        accion={{ texto: t('Ver eventos'), onPress: alVerTodos }}
      />
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <View style={estilosLista.barra}>
        <View style={estilosLista.conmutador} accessibilityRole="tablist">
          {PERIODOS.map((p) => (
            <TouchableOpacity
              key={p}
              style={[estilosLista.conmutadorBoton, period === p && estilosLista.conmutadorActivo]}
              hitSlop={AREA_TOQUE_SM}
              onPress={() => setPeriod(p)}
              accessibilityRole="tab"
              accessibilityState={{ selected: period === p }}
            >
              <Text style={[estilosLista.conmutadorTexto, period === p && estilosLista.conmutadorTextoActivo]}>{TEXTO_PERIODO[p]}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <Text style={estilosLista.total} accessibilityLiveRegion="polite">
          {cargando ? t('Cargando…') : datos ? textoTotalEventos(datos.total) : ''}
        </Text>
      </View>
      {error && datos ? <Text style={estilosLista.errorBarra}>{error}</Text> : null}
      <FlatList
        data={datos?.resultados ?? []}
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
        refreshControl={<RefreshControl refreshing={lista.recargando} onRefresh={lista.recargar} tintColor={Colors.primary} colors={[Colors.primary]} />}
      />
    </View>
  );
};

export default EventosQueVoy;
