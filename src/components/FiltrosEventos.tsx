import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Colors from '../constants/Colors';
import { AREA_TOQUE_SM, Medidas } from '../constants/Medidas';
import { t } from '../i18n';
import { MODALIDADES_EVENTO, TIPOS_EVENTO } from '../types';
import { alternar } from '../utils/busqueda';
import { type BusquedaEventos, MAX_ESPECIALIDADES_FILTRO, MAX_IDIOMAS_FILTRO, TEXTO_MODALIDAD, TEXTO_TIPO_EVENTO } from '../utils/eventos';
import { nombreIdioma, opcionesIdioma } from '../utils/perfil';
import SelectorEspecialidades from './SelectorEspecialidades';
import SelectorLista from './SelectorLista';

// Filtros de la pestaña Congresos (F4.09), como el bloque plegable de la web (F4.06): país,
// especialidad (catálogo de GET /specialties; vale cualquiera de las elegidas), idioma, tipo y
// modalidad (alguno de los marcados). Se editan en borrador y se aplican al pulsar.

export type FiltrosPanelEventos = Pick<BusquedaEventos, 'country' | 'specialty' | 'languages' | 'type' | 'modality'>;

type Props = {
  visible: boolean;
  valor: FiltrosPanelEventos;
  alCerrar: () => void;
  alAplicar: (filtros: FiltrosPanelEventos) => void;
};

const VACIOS: FiltrosPanelEventos = { country: '', specialty: [], languages: [], type: [], modality: [] };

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

// Fuera del componente: si se define dentro, el teclado se cierra en cada tecla.
const CampoPais = ({ valor, onChange }: { valor: string; onChange: (v: string) => void }) => (
  <View style={styles.grupo}>
    <Text style={styles.grupoTitulo} accessibilityRole="header">{t('País')}</Text>
    <TextInput
      style={styles.entrada}
      value={valor}
      onChangeText={onChange}
      placeholder={t('España, Portugal…')}
      placeholderTextColor={Colors.accent}
      maxLength={80}
      autoCorrect={false}
      accessibilityLabel={t('País')}
    />
    <Text style={styles.ayuda}>{t('Con un país, la búsqueda deja de limitarse a la zona del mapa.')}</Text>
  </View>
);

const FiltrosEventos = ({ visible, valor, alCerrar, alAplicar }: Props) => {
  const [f, setF] = useState<FiltrosPanelEventos>(valor);
  useEffect(() => {
    if (visible) setF(valor);
  }, [visible, valor]);

  const idiomas = useMemo(() => opcionesIdioma(f.languages), [f.languages]);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={alCerrar}>
      <SafeAreaView style={styles.pantalla} edges={['top', 'bottom']}>
        <View style={styles.cabecera}>
          <TouchableOpacity onPress={alCerrar} style={styles.icono} accessibilityRole="button" accessibilityLabel={t('Cerrar')}>
            <Ionicons name="close" size={26} color={Colors.text} />
          </TouchableOpacity>
          <Text style={styles.titulo}>{t('Filtros')}</Text>
          <TouchableOpacity onPress={() => setF(VACIOS)} style={styles.limpiar} accessibilityRole="button">
            <Text style={styles.limpiarTexto}>{t('Limpiar')}</Text>
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.contenido} keyboardShouldPersistTaps="handled">
          <CampoPais valor={f.country} onChange={(country) => setF((x) => ({ ...x, country }))} />

          <SelectorEspecialidades
            etiqueta={t('Especialidad')}
            ayuda={t('Eventos de cualquiera de las elegidas.')}
            valores={f.specialty}
            onChange={(specialty) => setF((x) => ({ ...x, specialty }))}
            max={MAX_ESPECIALIDADES_FILTRO}
            textoError={t('No se pudo cargar la lista de especialidades.')}
          />

          <SelectorLista
            etiqueta={t('Idioma')}
            titulo={t('Idiomas')}
            ayuda={t('Eventos en cualquiera de los elegidos.')}
            valores={f.languages}
            onChange={(languages) => setF((x) => ({ ...x, languages }))}
            opciones={idiomas}
            max={MAX_IDIOMAS_FILTRO}
            nombre={nombreIdioma}
            textoAnadir={t('Añadir idioma')}
            textoBuscar={t('Buscar idioma')}
            textoVacio={t('No hay idiomas con ese nombre.')}
          />

          <Grupo titulo={t('Tipo de evento')} ayuda={t('Que sea de alguno de los tipos marcados.')}>
            {TIPOS_EVENTO.map((tipo) => (
              <Chip key={tipo} texto={TEXTO_TIPO_EVENTO[tipo]} activo={f.type.includes(tipo)} onPress={() => setF((x) => ({ ...x, type: alternar(x.type, tipo) }))} />
            ))}
          </Grupo>

          <Grupo titulo={t('Modalidad')}>
            {MODALIDADES_EVENTO.map((m) => (
              <Chip key={m} texto={TEXTO_MODALIDAD[m]} activo={f.modality.includes(m)} onPress={() => setF((x) => ({ ...x, modality: alternar(x.modality, m) }))} />
            ))}
          </Grupo>
        </ScrollView>

        <View style={styles.pie}>
          <TouchableOpacity style={styles.botonPrincipal} onPress={() => alAplicar({ ...f, country: f.country.trim() })} accessibilityRole="button">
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
  entrada: {
    borderWidth: 1,
    borderColor: Colors.divider,
    borderRadius: 12,
    paddingHorizontal: 14,
    fontSize: 16,
    color: Colors.text,
    backgroundColor: Colors.surface,
    minHeight: Medidas.altoControl,
    justifyContent: 'center',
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

export default FiltrosEventos;
