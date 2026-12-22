import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Colors from '../constants/Colors';
import { Medidas } from '../constants/Medidas';
import { t } from '../i18n';
import {
  DIAS_SEMANA,
  diaCorto,
  elegirDia,
  MAX_NOCHES,
  MESES,
  noches,
  semanasDelMes,
  textoFechas,
} from '../utils/busqueda';

// Calendario para elegir llegada y salida (F2.09) sin librerías nativas: un toque marca la
// llegada y el siguiente (posterior) la salida. Solo desde hoy y hasta 12 meses vista. No sabe
// de disponibilidad: la API ya excluye los alojamientos ocupados en esas fechas.
// F2.11: el anfitrión lo usa para las fechas en que ofrece su alojamiento (sin límite de noches,
// 24 meses vista) con `titulo`, `maxNoches`, `mesesVista` y los textos de ayuda.
// F4.09: el filtro de fechas de los eventos lo usa con `elegir`/`resumir` propios (rango con los
// dos días incluidos), `admiteSoloInicio` («desde» sin «hasta») y `nombresDia`.
// F4.11: fechas de un evento propuesto (primer y último día, máx. 60 días) con `textoDemasiadas`.

type Rango = { from: string; to: string };

type Props = {
  visible: boolean;
  valor: Rango;
  hoy: string; // 'AAAA-MM-DD'
  alCerrar: () => void;
  alAplicar: (rango: Rango) => void;
  titulo?: string;
  maxNoches?: number;
  mesesVista?: number;
  textoInicio?: string; // antes de elegir nada
  textoFin?: string; // elegido el primer día
  // Cómo cambia el rango al tocar un día y su resumen (por defecto, llegada y salida de una estancia).
  elegir?: (actual: Rango, dia: string) => Rango;
  resumir?: (from: string, to: string) => string;
  // Se puede aplicar con solo el primer día elegido.
  admiteSoloInicio?: boolean;
  // Cómo se lee cada extremo para el lector de pantalla.
  nombresDia?: [string, string];
  // Aviso al pasarse de maxNoches (por defecto, el de una estancia). F4.11: duración de un evento.
  textoDemasiadas?: string;
};

const SelectorFechas = ({
  visible, valor, hoy, alCerrar, alAplicar, titulo = t('Fechas'), maxNoches = MAX_NOCHES, mesesVista: MESES_VISTA = 12,
  textoInicio = t('Elige el día de llegada'), textoFin = t('Ahora elige el día de salida.'),
  elegir = elegirDia, resumir = textoFechas, admiteSoloInicio = false, nombresDia = [t('llegada'), t('salida')], textoDemasiadas,
}: Props) => {
  const [rango, setRango] = useState<Rango>(valor);
  const [mes, setMes] = useState(0); // desplazamiento desde el mes de hoy

  useEffect(() => {
    if (!visible) return;
    setRango(valor);
    const base = Number(hoy.slice(0, 4)) * 12 + Number(hoy.slice(5, 7)) - 1;
    const elegido = valor.from ? Number(valor.from.slice(0, 4)) * 12 + Number(valor.from.slice(5, 7)) - 1 : base;
    setMes(Math.min(MESES_VISTA - 1, Math.max(0, elegido - base)));
    // Solo al abrirse (el padre pasa un objeto nuevo en cada render).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, valor.from, valor.to, hoy, MESES_VISTA]);

  const anio0 = Number(hoy.slice(0, 4));
  const mes0 = Number(hoy.slice(5, 7)) - 1 + mes;
  const anio = anio0 + Math.floor(mes0 / 12);
  const mesDelAnio = mes0 % 12;
  const semanas = useMemo(() => semanasDelMes(anio, mesDelAnio), [anio, mesDelAnio]);

  const n = rango.from && rango.to ? noches(rango.from, rango.to) : 0;
  const demasiadas = n > maxNoches;
  const incompleto = Boolean(rango.from) !== Boolean(rango.to) && !(admiteSoloInicio && rango.from);
  const resumen = resumir(rango.from, rango.to) || textoInicio;
  const ayuda = demasiadas
    ? textoDemasiadas ?? t('Una estancia puede durar como mucho {n} noches.', { n: maxNoches })
    : rango.from && !rango.to
      ? textoFin
      : '';

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={alCerrar}>
      <SafeAreaView style={styles.pantalla} edges={['top', 'bottom']}>
        <View style={styles.cabecera}>
          <TouchableOpacity onPress={alCerrar} style={styles.icono} accessibilityRole="button" accessibilityLabel={t('Cerrar')}>
            <Ionicons name="close" size={26} color={Colors.text} />
          </TouchableOpacity>
          <Text style={styles.titulo}>{titulo}</Text>
          <View style={styles.icono} />
        </View>

        <ScrollView contentContainerStyle={styles.contenido}>
          <Text style={styles.resumen} accessibilityLiveRegion="polite">{resumen}</Text>
          {ayuda ? <Text style={[styles.ayuda, demasiadas && styles.error]}>{ayuda}</Text> : null}

          <View style={styles.navMes}>
            <TouchableOpacity
              onPress={() => setMes((m) => Math.max(0, m - 1))}
              disabled={mes === 0}
              style={[styles.icono, mes === 0 && styles.inactivo]}
              accessibilityRole="button"
              accessibilityLabel={t('Mes anterior')}
            >
              <Ionicons name="chevron-back" size={24} color={Colors.text} />
            </TouchableOpacity>
            <Text style={styles.mes}>{`${MESES[mesDelAnio]} ${anio}`}</Text>
            <TouchableOpacity
              onPress={() => setMes((m) => Math.min(MESES_VISTA - 1, m + 1))}
              disabled={mes >= MESES_VISTA - 1}
              style={[styles.icono, mes >= MESES_VISTA - 1 && styles.inactivo]}
              accessibilityRole="button"
              accessibilityLabel={t('Mes siguiente')}
            >
              <Ionicons name="chevron-forward" size={24} color={Colors.text} />
            </TouchableOpacity>
          </View>

          <View style={styles.semana}>
            {DIAS_SEMANA.map((d, i) => <Text key={i} style={styles.diaSemana}>{d}</Text>)}
          </View>
          {semanas.map((semana, i) => (
            <View key={i} style={styles.semana}>
              {semana.map((dia, j) => {
                if (!dia) return <View key={j} style={styles.celda} />;
                const pasado = dia < hoy;
                const extremo = dia === rango.from || dia === rango.to;
                const dentro = Boolean(rango.from && rango.to && dia > rango.from && dia < rango.to);
                return (
                  <Pressable
                    key={dia}
                    style={[styles.celda, dentro && styles.celdaDentro, extremo && styles.celdaExtremo]}
                    disabled={pasado}
                    onPress={() => setRango((r) => elegir(r, dia))}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: pasado, selected: extremo }}
                    accessibilityLabel={`${diaCorto(dia)}${dia === rango.from ? `, ${nombresDia[0]}` : ''}${dia === rango.to ? `, ${nombresDia[1]}` : ''}`}
                  >
                    <Text style={[styles.dia, pasado && styles.diaPasado, extremo && styles.diaExtremo]}>{Number(dia.slice(8, 10))}</Text>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </ScrollView>

        <View style={styles.pie}>
          <TouchableOpacity
            style={styles.botonSecundario}
            onPress={() => alAplicar({ from: '', to: '' })}
            accessibilityRole="button"
          >
            <Text style={styles.botonSecundarioTexto}>{t('Quitar fechas')}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.botonPrincipal, (incompleto || demasiadas) && styles.inactivo]}
            disabled={incompleto || demasiadas}
            onPress={() => alAplicar(rango)}
            accessibilityRole="button"
          >
            <Text style={styles.botonPrincipalTexto}>{t('Aplicar')}</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  pantalla: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  cabecera: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
  },
  titulo: {
    color: Colors.text,
    fontSize: 18,
    fontWeight: '700',
  },
  icono: {
    width: Medidas.botonIcono,
    height: Medidas.botonIcono,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contenido: {
    padding: 16,
    gap: 8,
  },
  resumen: {
    color: Colors.text,
    fontSize: 17,
    fontWeight: '600',
    textAlign: 'center',
  },
  ayuda: {
    color: Colors.textSecondary,
    fontSize: 14,
    textAlign: 'center',
  },
  error: {
    color: Colors.error,
  },
  navMes: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  mes: {
    color: Colors.text,
    fontSize: 17,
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
    fontSize: 13,
    fontWeight: '600',
    paddingVertical: 6,
  },
  celda: {
    flex: 1,
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 2,
  },
  celdaDentro: {
    backgroundColor: 'rgba(139, 195, 74, 0.2)',
  },
  celdaExtremo: {
    backgroundColor: Colors.primaryDark,
    borderRadius: 22,
  },
  dia: {
    color: Colors.text,
    fontSize: 16,
  },
  diaPasado: {
    color: Colors.divider,
  },
  diaExtremo: {
    color: Colors.textLight,
    fontWeight: '700',
  },
  pie: {
    flexDirection: 'row',
    gap: 12,
    padding: 16,
    borderTopWidth: 1,
    borderTopColor: Colors.divider,
  },
  botonSecundario: {
    flex: 1,
    alignItems: 'center',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: Colors.primaryDark,
    minHeight: Medidas.altoControl,
    justifyContent: 'center',
  },
  botonSecundarioTexto: {
    color: Colors.primaryDark,
    fontSize: 15,
    fontWeight: '600',
  },
  botonPrincipal: {
    flex: 1,
    alignItems: 'center',
    borderRadius: 24,
    backgroundColor: Colors.primaryDark,
    minHeight: Medidas.altoControl,
    justifyContent: 'center',
  },
  botonPrincipalTexto: {
    color: Colors.textLight,
    fontSize: 15,
    fontWeight: '600',
  },
  inactivo: {
    opacity: 0.4,
  },
});

export default SelectorFechas;
