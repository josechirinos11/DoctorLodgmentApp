import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import Colors from '../constants/Colors';
import { Medidas } from '../constants/Medidas';
import { t } from '../i18n';
import { geoService } from '../services/geo';
import type { Lugar } from '../types';
import { consultaLugar, geocodificacionNoDisponible, mensajeErrorLugar, PAUSA_LUGAR_MS } from '../utils/mapa';

// Campo «¿Dónde?» de la búsqueda (F2.09) con el buscador de lugares de la API (F2.02): sugiere
// tras una pausa al escribir (nunca tecla a tecla, política de Nominatim) o al pulsar «Buscar»
// del teclado, que elige la primera sugerencia. Si la API no lo tiene configurado (503
// GEOCODIFICACION_NO_CONFIGURADA), el campo busca por ciudad (texto exacto, como la web).
// Reutilizable en eventos (F4.x) y en el formulario del anfitrión (F2.12).

type Props = {
  // Texto que muestra el campo cuando no se está escribiendo (lugar o ciudad elegidos).
  texto: string;
  alElegir: (lugar: Lugar) => void;
  alBuscarCiudad: (ciudad: string) => void;
  alLimpiar: () => void;
  // Botón a la derecha del campo (p. ej. «Cerca de mí»).
  accesorio?: React.ReactNode;
  // Solo lugares (formulario del anfitrión, F2.12): sin geocodificación en la API, el campo se
  // oculta (no hay búsqueda por ciudad) y queda solo el accesorio.
  soloLugares?: boolean;
  placeholder?: string;
};

const BuscadorLugar = ({ texto, alElegir, alBuscarCiudad, alLimpiar, accesorio, soloLugares = false, placeholder }: Props) => {
  const [hay, setHay] = useState<boolean | null>(null); // null = sin saber todavía
  const [valor, setValor] = useState(texto);
  const [lugares, setLugares] = useState<Lugar[] | null>(null); // null = sin lista
  const [buscando, setBuscando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editando, setEditando] = useState(false);
  const elegido = useRef(consultaLugar(texto));
  const control = useRef<AbortController | null>(null);

  useEffect(() => {
    let vivo = true;
    geoService.disponible().then((si) => vivo && setHay(si));
    return () => {
      vivo = false;
    };
  }, []);

  // Al cambiar la búsqueda desde fuera (zona del mapa, cerca de mí, limpiar) el campo la refleja.
  useEffect(() => {
    if (editando) return;
    setValor(texto);
    elegido.current = consultaLugar(texto);
    setLugares(null);
  }, [texto, editando]);

  const buscar = useCallback(async (q: string): Promise<Lugar[] | null> => {
    control.current?.abort();
    const c = new AbortController();
    control.current = c;
    setBuscando(true);
    setError(null);
    try {
      const { resultados } = await geoService.buscar(q, c.signal);
      if (control.current !== c) return null;
      setLugares(resultados);
      return resultados;
    } catch (e) {
      if (control.current !== c || (e as { code?: string })?.code === 'CANCELADA') return null;
      if (geocodificacionNoDisponible(e)) {
        geoService.marcarNoDisponible();
        setHay(false);
        return null;
      }
      setLugares(null);
      setError(mensajeErrorLugar(e));
      return null;
    } finally {
      if (control.current === c) setBuscando(false);
    }
  }, []);

  // Sugerencias tras una pausa al escribir.
  useEffect(() => {
    const q = consultaLugar(valor);
    if (!editando || !hay || !q || q === elegido.current) {
      control.current?.abort();
      setBuscando(false);
      if (!q) setLugares(null);
      return undefined;
    }
    const t = setTimeout(() => {
      buscar(q);
    }, PAUSA_LUGAR_MS);
    return () => clearTimeout(t);
  }, [valor, hay, editando, buscar]);

  useEffect(() => () => control.current?.abort(), []);

  const elegir = (lugar: Lugar) => {
    elegido.current = consultaLugar(lugar.name);
    setValor(lugar.name);
    setLugares(null);
    setError(null);
    setEditando(false);
    Keyboard.dismiss();
    alElegir(lugar);
  };

  const enviar = async () => {
    const limpio = valor.trim();
    if (!hay) {
      setEditando(false);
      Keyboard.dismiss();
      if (limpio) alBuscarCiudad(limpio);
      else alLimpiar();
      return;
    }
    const q = consultaLugar(valor);
    if (!q) {
      setError(t('Escribe al menos 3 letras.'));
      return;
    }
    if (lugares?.length && q !== elegido.current) {
      elegir(lugares[0]);
      return;
    }
    const encontrados = await buscar(q);
    if (encontrados?.length) elegir(encontrados[0]);
  };

  const limpiar = () => {
    control.current?.abort();
    elegido.current = '';
    setValor('');
    setLugares(null);
    setError(null);
    setEditando(false);
    alLimpiar();
  };

  if (soloLugares && hay === false) return accesorio ? <View style={styles.fila}>{accesorio}</View> : null;

  return (
    <View style={styles.bloque}>
      <View style={styles.fila}>
        <View style={styles.campo}>
          <Ionicons name="search" size={18} color={Colors.textSecondary} />
          <TextInput
            style={styles.entrada}
            value={valor}
            onChangeText={(texto) => {
              elegido.current = '';
              setEditando(true);
              setValor(texto);
            }}
            onFocus={() => setEditando(true)}
            onBlur={() => {
              // Sin elegir nada, el campo vuelve a mostrar la búsqueda actual.
              if (!lugares?.length) setEditando(false);
            }}
            onSubmitEditing={enviar}
            placeholder={hay === false ? t('Ciudad (p. ej. Madrid)') : placeholder ?? t('¿Dónde? Ciudad, hospital, barrio…')}
            placeholderTextColor={Colors.textSecondary}
            returnKeyType="search"
            autoCorrect={false}
            maxLength={200}
            accessibilityLabel={hay === false ? t('Ciudad') : t('Lugar donde buscar')}
          />
          {buscando ? <ActivityIndicator size="small" color={Colors.primary} /> : null}
          {valor ? (
            <TouchableOpacity onPress={limpiar} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Quitar el lugar')}>
              <Ionicons name="close-circle" size={20} color={Colors.textSecondary} />
            </TouchableOpacity>
          ) : null}
        </View>
        {accesorio}
      </View>
      {error ? <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text> : null}
      {lugares && editando ? (
        <View style={styles.lista} accessibilityLabel={t('Lugares encontrados')}>
          {lugares.length === 0 ? <Text style={styles.vacio}>{t('No se ha encontrado ese lugar.')}</Text> : null}
          {lugares.map((l, i) => (
            <TouchableOpacity
              key={`${l.lat},${l.lng},${i}`}
              style={[styles.opcion, i > 0 && styles.opcionBorde]}
              onPress={() => elegir(l)}
              accessibilityRole="button"
              accessibilityLabel={l.displayName || l.name}
            >
              <Ionicons name="location-outline" size={18} color={Colors.primaryDark} />
              <View style={styles.opcionTexto}>
                <Text style={styles.opcionNombre} numberOfLines={1}>{l.name}</Text>
                {l.displayName && l.displayName !== l.name ? (
                  <Text style={styles.opcionDetalle} numberOfLines={1}>{l.displayName}</Text>
                ) : null}
              </View>
            </TouchableOpacity>
          ))}
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  bloque: {
    gap: 6,
  },
  fila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  campo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    borderRadius: 24,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.divider,
    minHeight: Medidas.altoControl,
  },
  entrada: {
    flex: 1,
    color: Colors.text,
    fontSize: 15,
    paddingVertical: 0,
    alignSelf: 'stretch',
  },
  error: {
    color: Colors.error,
    fontSize: 13,
    paddingHorizontal: 12,
  },
  lista: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.divider,
    backgroundColor: Colors.background,
    overflow: 'hidden',
  },
  vacio: {
    color: Colors.textSecondary,
    fontSize: 14,
    padding: 12,
  },
  opcion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  opcionBorde: {
    borderTopWidth: 1,
    borderTopColor: Colors.divider,
  },
  opcionTexto: {
    flex: 1,
  },
  opcionNombre: {
    color: Colors.text,
    fontSize: 15,
    fontWeight: '600',
  },
  opcionDetalle: {
    color: Colors.textSecondary,
    fontSize: 12,
  },
});

export default BuscadorLugar;
