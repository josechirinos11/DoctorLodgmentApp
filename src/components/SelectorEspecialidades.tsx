import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import Colors from '../constants/Colors';
import { useEspecialidades } from '../hooks/useEspecialidades';
import { anadir, filtrarEspecialidades, MAX_ESPECIALIDADES, nombreEspecialidad, quitar } from '../utils/perfil';

// Especialidades del catálogo (GET /specialties): las elegidas como chips quitables y un botón
// que abre la lista completa con buscador. Como mucho MAX_ESPECIALIDADES. Si el catálogo no
// carga, se puede seguir sin ellas (se añaden después en el perfil) o reintentar.

type Props = {
  valores: string[];
  onChange: (valores: string[]) => void;
  etiqueta?: string;
  ayuda?: string;
};

const SelectorEspecialidades = ({ valores, onChange, etiqueta = 'Especialidades (opcional)', ayuda }: Props) => {
  const { lista, error, reintentar } = useEspecialidades();
  const [abierto, setAbierto] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const lleno = valores.length >= MAX_ESPECIALIDADES;

  const opciones = useMemo(() => filtrarEspecialidades(lista ?? [], busqueda), [lista, busqueda]);

  const cerrar = () => {
    setAbierto(false);
    setBusqueda('');
  };

  const alternar = (codigo: string) => {
    if (valores.includes(codigo)) onChange(quitar(valores, codigo));
    else onChange(anadir(valores, codigo, MAX_ESPECIALIDADES));
  };

  return (
    <View style={styles.campo}>
      <Text style={styles.etiqueta}>{etiqueta}</Text>

      {valores.length > 0 && (
        <View style={styles.chips}>
          {valores.map((codigo) => {
            const nombre = nombreEspecialidad(lista, codigo);
            return (
              <View key={codigo} style={styles.chip}>
                <Text style={styles.chipTexto}>{nombre}</Text>
                <TouchableOpacity
                  onPress={() => onChange(quitar(valores, codigo))}
                  accessibilityRole="button"
                  accessibilityLabel={`Quitar ${nombre}`}
                  hitSlop={8}
                >
                  <Ionicons name="close-circle" size={18} color={Colors.textSecondary} />
                </TouchableOpacity>
              </View>
            );
          })}
        </View>
      )}

      {error ? (
        <View style={styles.filaError}>
          <Text style={styles.ayuda}>No se pudieron cargar las especialidades: podrás añadirlas después en tu perfil.</Text>
          <TouchableOpacity onPress={reintentar} accessibilityRole="button">
            <Text style={styles.enlace}>Reintentar</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <TouchableOpacity
          style={[styles.boton, (lleno || !lista) && styles.botonInactivo]}
          onPress={() => setAbierto(true)}
          disabled={lleno || !lista}
          accessibilityRole="button"
          accessibilityLabel="Añadir especialidad"
        >
          {!lista ? (
            <ActivityIndicator size="small" color={Colors.textSecondary} />
          ) : (
            <Ionicons name="add-circle-outline" size={20} color={lleno ? Colors.textSecondary : Colors.primaryDark} />
          )}
          <Text style={[styles.botonTexto, lleno && styles.botonTextoInactivo]}>
            {!lista ? 'Cargando especialidades…' : lleno ? `Máximo ${MAX_ESPECIALIDADES}` : 'Añadir especialidad'}
          </Text>
        </TouchableOpacity>
      )}

      <Text style={styles.ayuda}>
        {ayuda ? `${ayuda} ` : ''}
        {valores.length} de {MAX_ESPECIALIDADES} como máximo.
      </Text>

      <Modal visible={abierto} animationType="slide" onRequestClose={cerrar}>
        <SafeAreaView style={styles.modal}>
          <View style={styles.modalCabecera}>
            <Text style={styles.modalTitulo}>
              Especialidades ({valores.length}/{MAX_ESPECIALIDADES})
            </Text>
            <TouchableOpacity onPress={cerrar} accessibilityRole="button" accessibilityLabel="Cerrar" hitSlop={8}>
              <Text style={styles.enlace}>Listo</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.buscador}>
            <Ionicons name="search" size={18} color={Colors.textSecondary} />
            <TextInput
              style={styles.buscadorInput}
              placeholder="Buscar especialidad"
              placeholderTextColor={Colors.textSecondary}
              value={busqueda}
              onChangeText={setBusqueda}
              autoCorrect={false}
            />
          </View>
          <FlatList
            data={opciones}
            keyExtractor={(e) => e.code}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={<Text style={styles.vacio}>No hay especialidades con ese nombre.</Text>}
            renderItem={({ item }) => {
              const elegida = valores.includes(item.code);
              const bloqueada = !elegida && lleno;
              return (
                <Pressable
                  style={[styles.opcion, bloqueada && styles.opcionBloqueada]}
                  onPress={() => alternar(item.code)}
                  disabled={bloqueada}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: elegida, disabled: bloqueada }}
                >
                  <Text style={styles.opcionTexto}>{item.name?.es || item.name?.en || item.code}</Text>
                  <Ionicons
                    name={elegida ? 'checkbox' : 'square-outline'}
                    size={22}
                    color={elegida ? Colors.primaryDark : Colors.textSecondary}
                  />
                </Pressable>
              );
            }}
          />
        </SafeAreaView>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  campo: { marginBottom: 16 },
  etiqueta: { fontSize: 14, fontWeight: '600', color: Colors.text, marginBottom: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingLeft: 12,
    paddingRight: 8,
    borderRadius: 16,
    backgroundColor: Colors.surfaceGray,
  },
  chipTexto: { fontSize: 14, color: Colors.text },
  boton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 48,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: Colors.primaryDark,
    backgroundColor: Colors.surface,
  },
  botonInactivo: { borderColor: Colors.divider },
  botonTexto: { fontSize: 15, color: Colors.primaryDark, fontWeight: '600' },
  botonTextoInactivo: { color: Colors.textSecondary },
  ayuda: { fontSize: 12, color: Colors.textSecondary, marginTop: 6, lineHeight: 17 },
  filaError: { gap: 4 },
  enlace: { fontSize: 15, color: Colors.primaryDark, fontWeight: '600' },
  modal: { flex: 1, backgroundColor: Colors.background },
  modalCabecera: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
  },
  modalTitulo: { fontSize: 17, fontWeight: '600', color: Colors.text },
  buscador: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    margin: 16,
    paddingHorizontal: 12,
    height: 44,
    borderRadius: 10,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  buscadorInput: { flex: 1, fontSize: 16, color: Colors.text },
  opcion: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.divider,
  },
  opcionBloqueada: { opacity: 0.4 },
  opcionTexto: { flex: 1, fontSize: 16, color: Colors.text, marginRight: 12 },
  vacio: { padding: 20, textAlign: 'center', color: Colors.textSecondary },
});

export default SelectorEspecialidades;
