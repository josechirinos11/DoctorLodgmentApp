import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Colors from '../constants/Colors';
import { AREA_TOQUE_SM, Medidas } from '../constants/Medidas';
import { t, tn } from '../i18n';
import { SERVICIOS, TIPOS_ALOJAMIENTO } from '../types';
import { alternar, type Busqueda, MAX_HUESPEDES, type Orden, RADIOS_KM, TEXTO_SERVICIO } from '../utils/busqueda';
import { textoTipoAlojamiento } from '../utils/perfilPublico';
import { MINIMOS_VALORACION, textoMinimo } from '../utils/valoraciones';

// Filtros de la búsqueda de alojamientos (F2.09): huéspedes, tipo (alguno), servicios (todos),
// valoración media mínima (F3.10) y, con «cerca de mí», el radio y el orden. Se editan en borrador y se aplican al pulsar.

type Filtros = Pick<Busqueda, 'guests' | 'tipos' | 'servicios' | 'valoracion' | 'radio' | 'orden'>;

type Props = {
  visible: boolean;
  valor: Filtros;
  cerca: boolean;
  alCerrar: () => void;
  alAplicar: (filtros: Filtros) => void;
};

const VACIOS: Pick<Filtros, 'guests' | 'tipos' | 'servicios' | 'valoracion'> = { guests: 0, tipos: [], servicios: [], valoracion: 0 };

const Chip = ({ texto, activo, onPress }: { texto: string; activo: boolean; onPress: () => void }) => (
  <TouchableOpacity
    style={[styles.chip, activo && styles.chipActivo]}
    hitSlop={AREA_TOQUE_SM}
    onPress={onPress}
    accessibilityRole="checkbox"
    accessibilityState={{ checked: activo }}
  >
    {activo ? <Ionicons name="checkmark" size={16} color={Colors.textLight} /> : null}
    <Text style={[styles.chipTexto, activo && styles.chipTextoActivo]}>{texto}</Text>
  </TouchableOpacity>
);

const Grupo = ({ titulo, ayuda, children }: { titulo: string; ayuda?: string; children: React.ReactNode }) => (
  <View style={styles.grupo}>
    <Text style={styles.grupoTitulo} accessibilityRole="header">{titulo}</Text>
    {ayuda ? <Text style={styles.ayuda}>{ayuda}</Text> : null}
    <View style={styles.chips}>{children}</View>
  </View>
);

const FiltrosAlojamiento = ({ visible, valor, cerca, alCerrar, alAplicar }: Props) => {
  const [f, setF] = useState<Filtros>(valor);
  useEffect(() => {
    if (visible) setF(valor);
  }, [visible, valor]);

  const huespedes = (delta: number) => setF((x) => ({ ...x, guests: Math.min(MAX_HUESPEDES, Math.max(0, x.guests + delta)) }));

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={alCerrar}>
      <SafeAreaView style={styles.pantalla} edges={['top', 'bottom']}>
        <View style={styles.cabecera}>
          <TouchableOpacity onPress={alCerrar} style={styles.icono} accessibilityRole="button" accessibilityLabel={t('Cerrar')}>
            <Ionicons name="close" size={26} color={Colors.text} />
          </TouchableOpacity>
          <Text style={styles.titulo}>{t('Filtros')}</Text>
          <TouchableOpacity onPress={() => setF((x) => ({ ...x, ...VACIOS }))} style={styles.limpiar} accessibilityRole="button">
            <Text style={styles.limpiarTexto}>{t('Limpiar')}</Text>
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.contenido}>
          <View style={styles.grupo}>
            <Text style={styles.grupoTitulo} accessibilityRole="header">{t('Huéspedes')}</Text>
            <View style={styles.contador}>
              <TouchableOpacity
                style={[styles.redondo, f.guests === 0 && styles.inactivo]}
                onPress={() => huespedes(-1)}
                disabled={f.guests === 0}
                accessibilityRole="button"
                accessibilityLabel={t('Un huésped menos')}
              >
                <Ionicons name="remove" size={22} color={Colors.text} />
              </TouchableOpacity>
              <Text style={styles.contadorTexto} accessibilityLiveRegion="polite">
                {f.guests === 0 ? t('Cualquiera') : tn(f.guests, '1 huésped', '{n} huéspedes')}
              </Text>
              <TouchableOpacity
                style={[styles.redondo, f.guests >= MAX_HUESPEDES && styles.inactivo]}
                onPress={() => huespedes(1)}
                disabled={f.guests >= MAX_HUESPEDES}
                accessibilityRole="button"
                accessibilityLabel={t('Un huésped más')}
              >
                <Ionicons name="add" size={22} color={Colors.text} />
              </TouchableOpacity>
            </View>
          </View>

          <Grupo titulo={t('Tipo de alojamiento')} ayuda={t('Que sea de alguno de los tipos marcados.')}>
            {TIPOS_ALOJAMIENTO.map((tipo) => (
              <Chip key={tipo} texto={textoTipoAlojamiento(tipo)} activo={f.tipos.includes(tipo)} onPress={() => setF((x) => ({ ...x, tipos: alternar(x.tipos, tipo) }))} />
            ))}
          </Grupo>

          <Grupo titulo={t('Servicios')} ayuda={t('Que tenga todos los marcados.')}>
            {SERVICIOS.map((s) => (
              <Chip key={s} texto={TEXTO_SERVICIO[s]} activo={f.servicios.includes(s)} onPress={() => setF((x) => ({ ...x, servicios: alternar(x.servicios, s) }))} />
            ))}
          </Grupo>

          <Grupo titulo={t('Valoración media mínima')} ayuda={t('Los alojamientos sin valoraciones no salen con este filtro.')}>
            {[0, ...MINIMOS_VALORACION].map((v) => (
              <Chip
                key={v}
                texto={v === 0 ? t('Cualquiera') : textoMinimo(v)}
                activo={(f.valoracion ?? 0) === v}
                onPress={() => setF((x) => ({ ...x, valoracion: v }))}
              />
            ))}
          </Grupo>

          {cerca ? (
            <>
              <Grupo titulo={t('Distancia')} ayuda={t('Desde tu ubicación hasta la zona aproximada del alojamiento.')}>
                {RADIOS_KM.map((r) => (
                  <Chip key={r} texto={`${r} km`} activo={f.radio === r} onPress={() => setF((x) => ({ ...x, radio: r }))} />
                ))}
              </Grupo>
              <Grupo titulo={t('Ordenar por')}>
                {(['distancia', 'recientes'] as Orden[]).map((o) => (
                  <Chip
                    key={o}
                    texto={o === 'distancia' ? t('Más cerca') : t('Más recientes')}
                    activo={f.orden === o}
                    onPress={() => setF((x) => ({ ...x, orden: o }))}
                  />
                ))}
              </Grupo>
            </>
          ) : null}
        </ScrollView>

        <View style={styles.pie}>
          <TouchableOpacity style={styles.botonPrincipal} onPress={() => alAplicar(f)} accessibilityRole="button">
            <Text style={styles.botonPrincipalTexto}>{t('Aplicar filtros')}</Text>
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
  limpiar: {
    minWidth: Medidas.altoControlSm,
    height: Medidas.altoControlSm,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  limpiarTexto: {
    color: Colors.primaryDark,
    fontSize: 15,
    fontWeight: '600',
  },
  contenido: {
    padding: 16,
    gap: 24,
  },
  grupo: {
    gap: 8,
  },
  grupoTitulo: {
    color: Colors.text,
    fontSize: 16,
    fontWeight: '700',
  },
  ayuda: {
    color: Colors.textSecondary,
    fontSize: 13,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.divider,
    backgroundColor: Colors.surface,
    minHeight: Medidas.altoChip,
    justifyContent: 'center',
  },
  chipActivo: {
    borderColor: Colors.primaryDark,
    backgroundColor: Colors.primaryDark,
  },
  chipTexto: {
    color: Colors.text,
    fontSize: 14,
  },
  chipTextoActivo: {
    color: Colors.textLight,
    fontWeight: '600',
  },
  contador: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  redondo: {
    width: Medidas.botonIcono,
    height: Medidas.botonIcono,
    borderRadius: Medidas.botonIcono / 2,
    borderWidth: 1,
    borderColor: Colors.divider,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contadorTexto: {
    minWidth: 110,
    textAlign: 'center',
    color: Colors.text,
    fontSize: 16,
    fontWeight: '600',
  },
  inactivo: {
    opacity: 0.4,
  },
  pie: {
    padding: 16,
    borderTopWidth: 1,
    borderTopColor: Colors.divider,
  },
  botonPrincipal: {
    alignItems: 'center',
    borderRadius: 24,
    backgroundColor: Colors.primaryDark,
    minHeight: Medidas.altoControl,
    justifyContent: 'center',
  },
  botonPrincipalTexto: {
    color: Colors.textLight,
    fontSize: 16,
    fontWeight: '600',
  },
});

export default FiltrosAlojamiento;
