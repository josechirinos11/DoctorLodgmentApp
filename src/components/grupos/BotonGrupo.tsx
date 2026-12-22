import { Ionicons } from '@expo/vector-icons';
import React, { useRef, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import Colors from '../../constants/Colors';
import { Medidas } from '../../constants/Medidas';
import { useAuth } from '../../context/AuthContext';
import { avisarCambioGrupo } from '../../modules/groups/navegacion';
import { gruposService } from '../../services/grupos';
import { t } from '../../i18n';
import type { Grupo } from '../../types';
import { conRespuestaMembresia, mensajeErrorMembresia, motivoSinUnirse, muestraBotonGrupo, nombreGrupo, textoBotonGrupo } from '../../utils/grupos';

// Unirse / salir de un grupo (F5.13; como BotonGrupo de la web, F5.09). No es optimista: se pinta con
// la respuesta de la API ({ member, membersCount }). `alCambiar(grupoActualizado)`; avisa además del
// cambio a las demás pantallas (navegacion.ts). Salir pide confirmación.
// conMotivo: si el usuario aún no puede unirse (email o título), explica por qué en lugar del botón.
// compacto: para tarjetas de listas; los errores salen en un aviso en lugar de debajo del botón.

type Props = {
  grupo: Grupo;
  alCambiar?: (nuevo: Grupo) => void;
  conMotivo?: boolean;
  compacto?: boolean;
};

const BotonGrupo = ({ grupo, alCambiar, conMotivo = false, compacto = false }: Props) => {
  const { user, refreshUser } = useAuth();
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const enviando = useRef(false);
  if (!muestraBotonGrupo(grupo)) return null;
  const member = Boolean(grupo.member);
  const motivo = member ? null : motivoSinUnirse(user);
  if (motivo) return conMotivo ? <Text style={styles.motivo}>{motivo}</Text> : null;
  const nombre = nombreGrupo(grupo);

  const enviar = async () => {
    if (enviando.current) return;
    enviando.current = true;
    setOcupado(true);
    setError('');
    try {
      const r = member ? await gruposService.salir(grupo._id) : await gruposService.unirse(grupo._id);
      const nuevo = conRespuestaMembresia(grupo, r, user);
      avisarCambioGrupo(nuevo);
      alCambiar?.(nuevo);
    } catch (e) {
      // El perfil cargado estaba desfasado (email o título): se recarga para que salga el motivo.
      const code = (e as { code?: string } | null)?.code;
      if (code === 'NO_VERIFICADO' || code === 'EMAIL_NO_VERIFICADO') refreshUser().catch(() => {});
      const mensaje = mensajeErrorMembresia(e);
      if (compacto) Alert.alert(member ? t('No se pudo salir del grupo') : t('No se pudo unir al grupo'), mensaje);
      else setError(mensaje);
    } finally {
      enviando.current = false;
      setOcupado(false);
    }
  };

  const pulsar = () => {
    if (!member) {
      enviar();
      return;
    }
    Alert.alert(t('Salir del grupo'), t('Dejarás de ver en tu feed lo que se publica en {nombre}. Puedes volver a unirte cuando quieras.', { nombre }), [
      { text: t('Cancelar'), style: 'cancel' },
      { text: t('Salir'), style: 'destructive', onPress: () => { enviar(); } },
    ]);
  };

  return (
    <View style={compacto ? null : styles.contenedor}>
      <TouchableOpacity
        style={[styles.boton, compacto && styles.compacto, member ? styles.miembro : styles.unirse]}
        onPress={pulsar}
        disabled={ocupado}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel={member ? t('Salir del grupo {nombre}', { nombre }) : t('Unirme a {nombre}', { nombre })}
        accessibilityState={{ busy: ocupado, disabled: ocupado }}
      >
        {ocupado ? (
          <ActivityIndicator size="small" color={member ? Colors.primaryDark : Colors.textLight} />
        ) : !member ? (
          <Ionicons name="add" size={compacto ? 16 : 18} color={Colors.textLight} />
        ) : null}
        <Text style={[styles.texto, compacto && styles.textoCompacto, member ? styles.textoMiembro : styles.textoUnirse]}>
          {textoBotonGrupo(member, compacto)}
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
  unirse: {
    backgroundColor: Colors.primaryDark,
    borderColor: Colors.primaryDark,
  },
  miembro: {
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
  textoUnirse: {
    color: Colors.textLight,
  },
  textoMiembro: {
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

export default BotonGrupo;
