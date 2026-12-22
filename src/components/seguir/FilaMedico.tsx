import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import Colors from '../../constants/Colors';
import { t } from '../../i18n';
import type { Especialidad } from '../../types';
import { nombreCompleto, nombreEspecialidad } from '../../utils/perfil';
import { lineaMedico } from '../../utils/seguir';
import AvatarUsuario from '../AvatarUsuario';

// Fila de un médico en una lista (F5.12; como FilaMedico de la web): foto, nombre, especialidades y
// lugar, centro de trabajo. Toda la fila abre el perfil; `children` va a la derecha (botón seguir, «Tú»).
// Sirve para cualquier lista de médicos (miembros de grupo F5.13, asistentes a un evento...).

type Props = {
  usuario: { _id: string; name?: string; lastName?: string; profileImage?: string; specialties?: string[]; city?: string; country?: string; workplace?: string };
  catalogo: Especialidad[] | null | undefined;
  alAbrir: (id: string) => void;
  children?: React.ReactNode;
};

const FilaMedico = ({ usuario, catalogo, alAbrir, children }: Props) => {
  const nombre = nombreCompleto(usuario) || t('Médico sin nombre');
  const linea = lineaMedico(usuario, (c) => nombreEspecialidad(catalogo, c));
  const centro = (usuario.workplace ?? '').trim();
  return (
    <View style={styles.fila}>
      <TouchableOpacity
        style={styles.principal}
        onPress={() => alAbrir(usuario._id)}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel={[nombre, linea, centro].filter(Boolean).join('. ')}
        accessibilityHint={t('Abre su perfil')}
      >
        <AvatarUsuario usuario={usuario} tamano={48} />
        <View style={styles.textos}>
          <Text style={styles.nombre} numberOfLines={1}>{nombre}</Text>
          {linea ? <Text style={styles.linea} numberOfLines={2}>{linea}</Text> : null}
          {centro ? <Text style={styles.centro} numberOfLines={1}>{centro}</Text> : null}
        </View>
      </TouchableOpacity>
      {children ? <View style={styles.extra}>{children}</View> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  fila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
  },
  principal: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  textos: {
    flex: 1,
    gap: 2,
  },
  nombre: {
    color: Colors.text,
    fontSize: 16,
    fontWeight: '600',
  },
  linea: {
    color: Colors.textSecondary,
    fontSize: 13,
    lineHeight: 18,
  },
  centro: {
    color: Colors.textSecondary,
    fontSize: 13,
  },
  extra: {
    alignItems: 'flex-end',
  },
});

export default FilaMedico;
