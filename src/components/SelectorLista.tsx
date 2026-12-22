import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import Colors from '../constants/Colors';
import { Medidas } from '../constants/Medidas';
import { t } from '../i18n';
import { anadir, filtrarOpciones, type OpcionLista, quitar } from '../utils/perfil';

// Lista de valores elegidos como chips quitables y un botón que abre todas las opciones en un
// modal con buscador, con un máximo. La usan SelectorEspecialidades (F1.12) y los idiomas del
// perfil (F1.13); sirve también para filtros (F2.09 búsqueda, F4.x eventos).
// `opciones` null = cargando. `aviso` sustituye al botón (p. ej. un error con «Reintentar»).

type Props = {
  etiqueta: string;
  // Título del modal (por defecto, la etiqueta).
  titulo?: string;
  valores: string[];
  onChange: (valores: string[]) => void;
  opciones: OpcionLista[] | null;
  max: number;
  // Nombre de un valor elegido (si no está en las opciones o aún no han cargado).
  nombre?: (valor: string) => string;
  textoAnadir?: string;
  textoCargando?: string;
  textoBuscar?: string;
  textoVacio?: string;
  ayuda?: string;
  aviso?: React.ReactNode;
};

const SelectorLista = ({
  etiqueta, titulo, valores, onChange, opciones, max, nombre, ayuda, aviso,
  textoAnadir = t('Añadir'), textoCargando = t('Cargando…'), textoBuscar = t('Buscar'), textoVacio = t('No hay resultados.'),
}: Props) => {
  const [abierto, setAbierto] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const lleno = valores.length >= max;

  const filtradas = useMemo(() => filtrarOpciones(opciones ?? [], busqueda), [opciones, busqueda]);
  const textoDe = (valor: string) => opciones?.find((o) => o.valor === valor)?.texto ?? nombre?.(valor) ?? valor;

  const cerrar = () => {
    setAbierto(false);
    setBusqueda('');
  };

  const alternar = (valor: string) => {
    if (valores.includes(valor)) onChange(quitar(valores, valor));
    else onChange(anadir(valores, valor, max));
  };

  return (
    <View style={styles.campo}>
      <Text style={styles.etiqueta}>{etiqueta}</Text>

      {valores.length > 0 && (
        <View style={styles.chips}>
          {valores.map((valor) => {
            const texto = textoDe(valor);
            return (
              <View key={valor} style={styles.chip}>
                <Text style={styles.chipTexto}>{texto}</Text>
                <TouchableOpacity
                  onPress={() => onChange(quitar(valores, valor))}
                  accessibilityRole="button"
                  accessibilityLabel={t('Quitar {texto}', { texto })}
                  hitSlop={8}
                >
                  <Ionicons name="close-circle" size={18} color={Colors.textSecondary} />
                </TouchableOpacity>
              </View>
            );
          })}
        </View>
      )}

      {aviso ?? (
        <TouchableOpacity
          style={[styles.boton, (lleno || !opciones) && styles.botonInactivo]}
          onPress={() => setAbierto(true)}
          disabled={lleno || !opciones}
          accessibilityRole="button"
          accessibilityLabel={textoAnadir}
        >
          {!opciones ? (
            <ActivityIndicator size="small" color={Colors.textSecondary} />
          ) : (
            <Ionicons name="add-circle-outline" size={20} color={lleno ? Colors.textSecondary : Colors.primaryDark} />
          )}
          <Text style={[styles.botonTexto, (lleno || !opciones) && styles.botonTextoInactivo]}>
            {!opciones ? textoCargando : lleno ? t('Máximo {max}', { max }) : textoAnadir}
          </Text>
        </TouchableOpacity>
      )}

      <Text style={styles.ayuda}>
        {ayuda ? `${ayuda} ` : ''}
        {t('{n} de {max} como máximo.', { n: valores.length, max })}
      </Text>

      <Modal visible={abierto} animationType="slide" onRequestClose={cerrar}>
        <SafeAreaView style={styles.modal}>
          <View style={styles.modalCabecera}>
            <Text style={styles.modalTitulo}>{`${titulo ?? etiqueta} (${valores.length}/${max})`}</Text>
            <TouchableOpacity onPress={cerrar} accessibilityRole="button" accessibilityLabel={t('Cerrar')} hitSlop={8}>
              <Text style={styles.enlace}>{t('Listo')}</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.buscador}>
            <Ionicons name="search" size={18} color={Colors.textSecondary} />
            <TextInput
              style={styles.buscadorInput}
              placeholder={textoBuscar}
              placeholderTextColor={Colors.textSecondary}
              value={busqueda}
              onChangeText={setBusqueda}
              autoCorrect={false}
            />
          </View>
          <FlatList
            data={filtradas}
            keyExtractor={(o) => o.valor}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={<Text style={styles.vacio}>{textoVacio}</Text>}
            renderItem={({ item }) => {
              const elegida = valores.includes(item.valor);
              const bloqueada = !elegida && lleno;
              return (
                <Pressable
                  style={[styles.opcion, bloqueada && styles.opcionBloqueada]}
                  onPress={() => alternar(item.valor)}
                  disabled={bloqueada}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: elegida, disabled: bloqueada }}
                >
                  <Text style={styles.opcionTexto}>{item.texto}</Text>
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
    paddingLeft: 12,
    paddingRight: 8,
    borderRadius: 16,
    backgroundColor: Colors.surfaceGray,
    minHeight: Medidas.altoChip,
    justifyContent: 'center',
  },
  chipTexto: { fontSize: 14, color: Colors.text },
  boton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: Medidas.altoControl,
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
    paddingHorizontal: Medidas.rellenoCampo,
    height: Medidas.altoControl,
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

export default SelectorLista;
