import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Colors from '../constants/Colors';
import { Medidas } from '../constants/Medidas';
import { t } from '../i18n';
import {
  ayudaCalendario,
  diaElegible,
  elegirEstancia,
  estadoDia,
  type FechasEstancia,
  MESES_DISPONIBILIDAD,
  mesVisible,
  SIN_FECHAS,
  TEXTO_ESTADO_DIA,
} from '../utils/alojamiento';
import { DIAS_SEMANA, diaCorto, MESES, semanasDelMes } from '../utils/busqueda';

// Calendario de disponibilidad del detalle del alojamiento (F2.10, como CalendarioDisponibilidad
// de la web tras F2.08): 12 meses desde hoy con los días libres y ocupados de
// GET /listings/:id/calendar. Sin `alElegir` es solo de lectura; con él (F3.08) el huésped elige la
// llegada y la salida con dos toques, con los criterios de la web: un día ocupado no vale como
// llegada, pero sí como salida si la noche anterior está libre (ocupan las noches).

type Props = {
  hoy: string; // 'AAAA-MM-DD'
  // null mientras carga.
  noDisponibles: ReadonlySet<string> | null;
  error: string | null;
  reintentar: () => void;
  // Elegir fechas (F3.08): las elegidas, quién las recibe y el problema que tienen (validarFechas).
  fechas?: FechasEstancia;
  alElegir?: ((fechas: FechasEstancia) => void) | null;
  aviso?: string | null;
};

// Meses desde el de hoy hasta el de `dia` (para abrir el calendario donde está la llegada).
const mesesHasta = (hoy: string, dia: string) =>
  dia ? Math.max(0, Math.min(MESES_DISPONIBILIDAD - 1, (Number(dia.slice(0, 4)) - Number(hoy.slice(0, 4))) * 12 + Number(dia.slice(5, 7)) - Number(hoy.slice(5, 7)))) : 0;

const CalendarioDisponibilidad = ({ hoy, noDisponibles, error, reintentar, fechas = SIN_FECHAS, alElegir = null, aviso = null }: Props) => {
  const [desplazamiento, setDesplazamiento] = useState(() => mesesHasta(hoy, fechas.checkIn));
  const { checkIn, checkOut } = fechas;
  // Si la llegada cambia desde fuera (F4.10: fechas del evento rellenadas al cargarlo), el
  // calendario salta a su mes. Al tocar un día ya está a la vista y no se mueve.
  const [llegadaVista, setLlegadaVista] = useState(checkIn);
  if (llegadaVista !== checkIn) {
    setLlegadaVista(checkIn);
    if (checkIn) setDesplazamiento(mesesHasta(hoy, checkIn));
  }
  const enRango = (dia: string) => Boolean(checkIn) && dia >= checkIn && dia <= (checkOut || checkIn);
  const { anio, mes } = mesVisible(hoy, desplazamiento);
  const semanas = useMemo(() => semanasDelMes(anio, mes), [anio, mes]);
  const titulo = `${MESES[mes]} ${anio}`;

  return (
    <View style={styles.caja}>
      <View style={styles.navMes}>
        <TouchableOpacity
          onPress={() => setDesplazamiento((m) => Math.max(0, m - 1))}
          disabled={desplazamiento === 0}
          style={[styles.icono, desplazamiento === 0 && styles.inactivo]}
          accessibilityRole="button"
          accessibilityLabel={t('Mes anterior')}
        >
          <Ionicons name="chevron-back" size={22} color={Colors.text} />
        </TouchableOpacity>
        <Text style={styles.mes} accessibilityLiveRegion="polite">{titulo}</Text>
        <TouchableOpacity
          onPress={() => setDesplazamiento((m) => Math.min(MESES_DISPONIBILIDAD - 1, m + 1))}
          disabled={desplazamiento >= MESES_DISPONIBILIDAD - 1}
          style={[styles.icono, desplazamiento >= MESES_DISPONIBILIDAD - 1 && styles.inactivo]}
          accessibilityRole="button"
          accessibilityLabel={t('Mes siguiente')}
        >
          <Ionicons name="chevron-forward" size={22} color={Colors.text} />
        </TouchableOpacity>
      </View>

      {error ? (
        <View style={styles.aviso}>
          <Text style={styles.error}>{t('No se pudo cargar la disponibilidad: {error}', { error })}</Text>
          <TouchableOpacity onPress={reintentar} accessibilityRole="button" hitSlop={8}>
            <Text style={styles.enlace}>{t('Reintentar')}</Text>
          </TouchableOpacity>
        </View>
      ) : !noDisponibles ? (
        <ActivityIndicator style={styles.cargando} color={Colors.primary} accessibilityLabel={t('Cargando la disponibilidad')} />
      ) : (
        <View>
          <View style={styles.semana}>
            {DIAS_SEMANA.map((d, i) => <Text key={i} style={styles.diaSemana}>{d}</Text>)}
          </View>
          {semanas.map((semana, i) => (
            <View key={i} style={styles.semana}>
              {semana.map((dia, j) => {
                if (!dia) return <View key={j} style={styles.celda} />;
                const estado = estadoDia(dia, hoy, noDisponibles);
                const elegible = Boolean(alElegir) && diaElegible(dia, { hoy, checkIn, checkOut, noDisponibles });
                const extremo = dia === checkIn || dia === checkOut;
                const dentro = enRango(dia);
                const marca = dia === checkIn ? `, ${t('llegada')}` : dia === checkOut ? `, ${t('salida')}` : '';
                const salidaOcupada = elegible && estado === 'no_disponible' ? `, ${t('puedes salir este día')}` : '';
                const etiqueta = `${diaCorto(dia)}: ${TEXTO_ESTADO_DIA[estado]}${salidaOcupada}${marca}`;
                const circulo = (
                  <View
                    style={[
                      styles.circulo,
                      estado === 'libre' && styles.libre,
                      estado === 'no_disponible' && styles.ocupado,
                      dentro && styles.enRango,
                      extremo && styles.extremo,
                      dia === hoy && styles.hoy,
                    ]}
                  >
                    <Text
                      style={[
                        styles.dia,
                        estado === 'pasado' && styles.diaPasado,
                        estado === 'no_disponible' && !extremo && styles.diaOcupado,
                        extremo && styles.diaExtremo,
                      ]}
                    >
                      {Number(dia.slice(8, 10))}
                    </Text>
                  </View>
                );
                if (!alElegir) {
                  return (
                    <View key={dia} style={styles.celda} accessible accessibilityLabel={etiqueta}>
                      {circulo}
                    </View>
                  );
                }
                return (
                  <TouchableOpacity
                    key={dia}
                    style={styles.celda}
                    disabled={!elegible}
                    onPress={() => alElegir(elegirEstancia(fechas, dia))}
                    accessibilityRole="button"
                    accessibilityLabel={etiqueta}
                    accessibilityState={{ disabled: !elegible, selected: dentro }}
                  >
                    {circulo}
                  </TouchableOpacity>
                );
              })}
            </View>
          ))}
        </View>
      )}

      <View style={styles.leyenda} accessibilityLabel={t('Leyenda: verde libre, gris tachado ocupado')}>
        <View style={styles.leyendaItem}>
          <View style={[styles.muestra, styles.libre]} />
          <Text style={styles.leyendaTexto}>{t('Libre')}</Text>
        </View>
        <View style={styles.leyendaItem}>
          <View style={[styles.muestra, styles.ocupado]} />
          <Text style={styles.leyendaTexto}>{t('Ocupado')}</Text>
        </View>
        {alElegir ? (
          <View style={styles.leyendaItem}>
            <View style={[styles.muestra, styles.extremo]} />
            <Text style={styles.leyendaTexto}>{t('Tus fechas')}</Text>
          </View>
        ) : null}
      </View>
      <Text style={styles.ayuda} accessibilityLiveRegion="polite">{ayudaCalendario(fechas, Boolean(alElegir))}</Text>
      {alElegir && (checkIn || checkOut) ? (
        <TouchableOpacity onPress={() => alElegir(SIN_FECHAS)} accessibilityRole="button" hitSlop={8} style={styles.borrar}>
          <Text style={styles.enlace}>{t('Borrar fechas')}</Text>
        </TouchableOpacity>
      ) : null}
      {aviso ? <Text style={styles.avisoFechas} accessibilityLiveRegion="polite">{aviso}</Text> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  caja: {
    padding: 12,
    borderRadius: 12,
    backgroundColor: Colors.surface,
    gap: 6,
  },
  navMes: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  icono: {
    width: Medidas.botonIcono,
    height: Medidas.botonIcono,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inactivo: {
    opacity: 0.3,
  },
  mes: {
    color: Colors.text,
    fontSize: 16,
    fontWeight: '700',
    textTransform: 'capitalize',
  },
  semana: {
    flexDirection: 'row',
  },
  diaSemana: {
    flex: 1,
    textAlign: 'center',
    color: Colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
    paddingVertical: 4,
  },
  celda: {
    flex: 1,
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circulo: {
    width: '84%',
    height: '84%',
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  libre: {
    backgroundColor: 'rgba(139, 195, 74, 0.22)',
  },
  ocupado: {
    backgroundColor: 'rgba(0, 0, 0, 0.1)',
  },
  enRango: {
    backgroundColor: 'rgba(104, 159, 56, 0.35)',
  },
  extremo: {
    backgroundColor: Colors.primaryDark,
  },
  diaExtremo: {
    color: Colors.textLight,
    fontWeight: '700',
  },
  borrar: {
    alignSelf: 'flex-start',
  },
  avisoFechas: {
    color: Colors.error,
    fontSize: 14,
    lineHeight: 20,
  },
  hoy: {
    borderWidth: 2,
    borderColor: Colors.primaryDark,
  },
  dia: {
    color: Colors.text,
    fontSize: 14,
  },
  diaPasado: {
    color: Colors.divider,
  },
  diaOcupado: {
    color: Colors.textSecondary,
    textDecorationLine: 'line-through',
  },
  cargando: {
    paddingVertical: 40,
  },
  aviso: {
    paddingVertical: 16,
    gap: 8,
    alignItems: 'center',
  },
  error: {
    color: Colors.error,
    fontSize: 14,
    textAlign: 'center',
  },
  enlace: {
    color: Colors.primaryDark,
    fontSize: 15,
    fontWeight: '700',
  },
  leyenda: {
    flexDirection: 'row',
    gap: 16,
    marginTop: 4,
  },
  leyendaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  muestra: {
    width: 14,
    height: 14,
    borderRadius: 7,
  },
  leyendaTexto: {
    color: Colors.textSecondary,
    fontSize: 13,
  },
  ayuda: {
    color: Colors.textSecondary,
    fontSize: 13,
    lineHeight: 18,
  },
});

export default CalendarioDisponibilidad;
