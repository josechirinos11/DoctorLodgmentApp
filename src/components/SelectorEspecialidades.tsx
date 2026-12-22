import React, { useMemo } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import Colors from '../constants/Colors';
import { useEspecialidades } from '../hooks/useEspecialidades';
import { t } from '../i18n';
import { MAX_ESPECIALIDADES, nombreEspecialidad } from '../utils/perfil';
import SelectorLista from './SelectorLista';

// Especialidades del catálogo (GET /specialties): las elegidas como chips quitables y un botón
// que abre la lista completa con buscador (SelectorLista). Como mucho MAX_ESPECIALIDADES. Si el
// catálogo no carga, se puede seguir sin ellas (se añaden después en el perfil) o reintentar.

type Props = {
  valores: string[];
  onChange: (valores: string[]) => void;
  etiqueta?: string;
  ayuda?: string;
  // Texto si el catálogo no carga.
  textoError?: string;
  // Máximo de elegidas (perfil: MAX_ESPECIALIDADES; filtros de eventos, F4.09: 10).
  max?: number;
};

const SelectorEspecialidades = ({
  valores, onChange, etiqueta = t('Especialidades (opcional)'), ayuda,
  textoError = t('No se pudieron cargar las especialidades: podrás añadirlas después en tu perfil.'),
  max = MAX_ESPECIALIDADES,
}: Props) => {
  const { lista, error, reintentar } = useEspecialidades();
  const opciones = useMemo(
    () => (lista ? lista.map((e) => ({ valor: e.code, texto: nombreEspecialidad(lista, e.code) })) : null),
    [lista],
  );

  const aviso = error ? (
    <View style={styles.filaError}>
      <Text style={styles.ayuda}>{textoError}</Text>
      <TouchableOpacity onPress={reintentar} accessibilityRole="button">
        <Text style={styles.enlace}>{t('Reintentar')}</Text>
      </TouchableOpacity>
    </View>
  ) : undefined;

  return (
    <SelectorLista
      etiqueta={etiqueta}
      titulo={t('Especialidades')}
      valores={valores}
      onChange={onChange}
      opciones={opciones}
      max={max}
      nombre={(codigo) => nombreEspecialidad(lista, codigo)}
      ayuda={ayuda}
      aviso={aviso}
      textoAnadir={t('Añadir especialidad')}
      textoCargando={t('Cargando especialidades…')}
      textoBuscar={t('Buscar especialidad')}
      textoVacio={t('No hay especialidades con ese nombre.')}
    />
  );
};

const styles = StyleSheet.create({
  ayuda: { fontSize: 12, color: Colors.textSecondary, marginTop: 6, lineHeight: 17 },
  filaError: { gap: 4 },
  enlace: { fontSize: 15, color: Colors.primaryDark, fontWeight: '600' },
});

export default SelectorEspecialidades;
