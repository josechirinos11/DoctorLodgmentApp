import { Ionicons } from '@expo/vector-icons';
import React, { useRef, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import Colors from '../../constants/Colors';
import { Medidas } from '../../constants/Medidas';
import { useAuth } from '../../context/AuthContext';
import { avisarCambioSeguimiento } from '../../modules/doctors/navegacion';
import { perfilesService } from '../../services/perfiles';
import { t } from '../../i18n';
import type { Seguimiento } from '../../types';
import { nombreCompleto } from '../../utils/perfil';
import { conRespuestaSeguir, mensajeErrorSeguir, motivoSinSeguir, muestraSeguir, textoBotonSeguir } from '../../utils/seguir';

// Botón seguir / dejar de seguir (F5.12 sobre F5.01; como BotonSeguir de la web, F5.08). No es
// optimista: se pinta con la respuesta de la API, que trae los contadores reales. `estado` =
// { following, followsYou, followersCount, followingCount } (las filas de las listas solo traen
// following); `alCambiar(nuevoEstado)`. Avisa del cambio a las demás pantallas (navegacion.ts).
// conMotivo: si el usuario aún no puede seguir (email o título), explica por qué en lugar del botón.
// compacto: para filas de listas; los errores salen en un aviso en lugar de debajo del botón.

type Props = {
  perfil: { _id: string; isActive?: boolean; name?: string; lastName?: string };
  estado: Partial<Seguimiento> & { following: boolean };
  alCambiar?: (nuevo: Seguimiento) => void;
  conMotivo?: boolean;
  compacto?: boolean;
};

const BotonSeguir = ({ perfil, estado, alCambiar, conMotivo = false, compacto = false }: Props) => {
  const { user } = useAuth();
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const enviando = useRef(false);
  const following = Boolean(estado.following);
  if (!muestraSeguir(perfil, user, following)) return null;
  const motivo = following ? null : motivoSinSeguir(user);
  if (motivo) return conMotivo ? <Text style={styles.motivo}>{motivo}</Text> : null;
  const nombre = nombreCompleto(perfil) || t('este médico');

  const pulsar = async () => {
    if (enviando.current) return;
    enviando.current = true;
    setOcupado(true);
    setError('');
    try {
      const r = following ? await perfilesService.dejarDeSeguir(perfil._id) : await perfilesService.seguir(perfil._id);
      const nuevo = conRespuestaSeguir(estado, r);
      avisarCambioSeguimiento(perfil._id, nuevo.following);
      alCambiar?.(nuevo);
    } catch (e) {
      const mensaje = mensajeErrorSeguir(e);
      if (compacto) Alert.alert(following ? t('No se pudo dejar de seguir') : t('No se pudo seguir'), mensaje);
      else setError(mensaje);
    } finally {
      enviando.current = false;
      setOcupado(false);
    }
  };

  return (
    <View style={compacto ? null : styles.contenedor}>
      <TouchableOpacity
        style={[styles.boton, compacto && styles.compacto, following ? styles.siguiendo : styles.seguir]}
        onPress={pulsar}
        disabled={ocupado}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel={`${textoBotonSeguir(following)} a ${nombre}`}
        accessibilityState={{ busy: ocupado, disabled: ocupado }}
      >
        {ocupado ? (
          <ActivityIndicator size="small" color={following ? Colors.primaryDark : Colors.textLight} />
        ) : !following ? (
          <Ionicons name="person-add-outline" size={compacto ? 15 : 17} color={Colors.textLight} />
        ) : null}
        <Text style={[styles.texto, compacto && styles.textoCompacto, following ? styles.textoSiguiendo : styles.textoSeguir]}>
          {textoBotonSeguir(following)}
        </Text>
      </TouchableOpacity>
      {error ? <Text style={styles.error} accessibilityRole="alert">{error}</Text> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  contenedor: {
    alignItems: 'center',
    gap: 6,
  },
  boton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: Medidas.altoControlSm,
    paddingHorizontal: 20,
    borderRadius: 22,
    borderWidth: 1,
  },
  compacto: {
    minHeight: Medidas.altoControlSm,
    paddingHorizontal: 12,
    borderRadius: 18,
  },
  seguir: {
    backgroundColor: Colors.primaryDark,
    borderColor: Colors.primaryDark,
  },
  siguiendo: {
    backgroundColor: Colors.background,
    borderColor: Colors.primaryDark,
  },
  texto: {
    fontSize: 15,
    fontWeight: '600',
  },
  textoCompacto: {
    fontSize: 13,
  },
  textoSeguir: {
    color: Colors.textLight,
  },
  textoSiguiendo: {
    color: Colors.primaryDark,
  },
  motivo: {
    color: Colors.textSecondary,
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
  },
  error: {
    color: Colors.error,
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
  },
});

export default BotonSeguir;
