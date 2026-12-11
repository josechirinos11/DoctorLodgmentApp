import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Colors from '../constants/Colors';
import { estadoDia, MESES_DISPONIBILIDAD, mesVisible, TEXTO_ESTADO_DIA } from '../utils/alojamiento';
import { DIAS_SEMANA, diaCorto, MESES, semanasDelMes } from '../utils/busqueda';

// Calendario de disponibilidad del detalle del alojamiento (F2.10, como CalendarioDisponibilidad
// de la web tras F2.08): 12 meses desde hoy con los días libres y ocupados de
// GET /listings/:id/calendar. Aquí es SOLO de lectura: elegir llegada y salida para solicitar la
// estancia es F3.08 (mismos criterios que la web: un día ocupado no vale como llegada, pero sí
// como salida si la noche anterior está libre).

type Props = {
  hoy: string; // 'AAAA-MM-DD'
  // null mientras carga.
  noDisponibles: ReadonlySet<string> | null;
  error: string | null;
  reintentar: () => void;
};

const CalendarioDisponibilidad = ({ hoy, noDisponibles, error, reintentar }: Props) => {
  const [desplazamiento, setDesplazamiento] = useState(0);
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
          accessibilityLabel="Mes anterior"
        >
          <Ionicons name="chevron-back" size={22} color={Colors.text} />
        </TouchableOpacity>
        <Text style={styles.mes} accessibilityLiveRegion="polite">{titulo}</Text>
        <TouchableOpacity
          onPress={() => setDesplazamiento((m) => Math.min(MESES_DISPONIBILIDAD - 1, m + 1))}
          disabled={desplazamiento >= MESES_DISPONIBILIDAD - 1}
          style={[styles.icono, desplazamiento >= MESES_DISPONIBILIDAD - 1 && styles.inactivo]}
          accessibilityRole="button"
          accessibilityLabel="Mes siguiente"
        >
          <Ionicons name="chevron-forward" size={22} color={Colors.text} />
        </TouchableOpacity>
      </View>

      {error ? (
        <View style={styles.aviso}>
          <Text style={styles.error}>{`No se pudo cargar la disponibilidad: ${error}`}</Text>
          <TouchableOpacity onPress={reintentar} accessibilityRole="button" hitSlop={8}>
            <Text style={styles.enlace}>Reintentar</Text>
          </TouchableOpacity>
        </View>
      ) : !noDisponibles ? (
        <ActivityIndicator style={styles.cargando} color={Colors.primary} accessibilityLabel="Cargando la disponibilidad" />
      ) : (
        <View>
          <View style={styles.semana}>
            {DIAS_SEMANA.map((d) => <Text key={d} style={styles.diaSemana}>{d}</Text>)}
          </View>
          {semanas.map((semana, i) => (
            <View key={i} style={styles.semana}>
              {semana.map((dia, j) => {
                if (!dia) return <View key={j} style={styles.celda} />;
                const estado = estadoDia(dia, hoy, noDisponibles);
                return (
                  <View
                    key={dia}
                    style={styles.celda}
                    accessible
                    accessibilityLabel={`${diaCorto(dia)}: ${TEXTO_ESTADO_DIA[estado]}`}
                  >
                    <View style={[styles.circulo, estado === 'libre' && styles.libre, estado === 'no_disponible' && styles.ocupado, dia === hoy && styles.hoy]}>
                      <Text style={[styles.dia, estado === 'pasado' && styles.diaPasado, estado === 'no_disponible' && styles.diaOcupado]}>
                        {Number(dia.slice(8, 10))}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>
          ))}
        </View>
      )}

      <View style={styles.leyenda} accessibilityLabel="Leyenda: verde libre, gris tachado ocupado">
        <View style={styles.leyendaItem}>
          <View style={[styles.muestra, styles.libre]} />
          <Text style={styles.leyendaTexto}>Libre</Text>
        </View>
        <View style={styles.leyendaItem}>
          <View style={[styles.muestra, styles.ocupado]} />
          <Text style={styles.leyendaTexto}>Ocupado</Text>
        </View>
      </View>
      <Text style={styles.ayuda}>Los días marcados como ocupados no se pueden reservar como día de llegada.</Text>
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
    width: 40,
    height: 40,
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
