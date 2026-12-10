import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import Colors from '../constants/Colors';
import { useAuth } from '../context/AuthContext';
import { authService } from '../services/auth';
import { ErrorApi } from '../services/errores';
import { emailPendiente, mensajeReenvio } from '../utils/perfil';

// Aviso de email sin confirmar (F1.05/F1.12) con reenvío del enlace. El enlace del correo abre la
// WEB (/verificar-email); «Ya lo he confirmado» recarga el perfil para quitar el aviso. Sale si
// el usuario tiene `emailVerifiedAt === null`, también tras un 403 EMAIL_NO_VERIFICADO (el
// contexto lo marca así). Se muestra encima de la barra de pestañas.

type EnCurso = '' | 'reenviar' | 'comprobar';

const AvisoEmail = () => {
  const { user, refreshUser } = useAuth();
  const [enCurso, setEnCurso] = useState<EnCurso>('');
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);

  if (!emailPendiente(user)) return null;

  const ejecutar = async (cual: EnCurso, accion: () => Promise<void>, porDefecto: string) => {
    if (enCurso) return;
    setEnCurso(cual);
    setMensaje(null);
    try {
      await accion();
    } catch (error) {
      setMensaje({ tipo: 'error', texto: mensajeReenvio(error, porDefecto) });
    } finally {
      setEnCurso('');
    }
  };

  const reenviar = () =>
    ejecutar(
      'reenviar',
      async () => {
        try {
          const r = await authService.reenviarVerificacion();
          setMensaje({ tipo: 'ok', texto: `${r?.message || 'Te hemos enviado un nuevo enlace.'} Revisa también el correo no deseado.` });
        } catch (error) {
          // Ya estaba confirmado (en otro dispositivo): se recarga y el aviso desaparece.
          if (error instanceof ErrorApi && error.code === 'EMAIL_YA_VERIFICADO') {
            await refreshUser();
            return;
          }
          throw error;
        }
      },
      'No se pudo reenviar el enlace.',
    );

  const comprobar = () =>
    ejecutar(
      'comprobar',
      async () => {
        const perfil = await refreshUser();
        if (emailPendiente(perfil)) {
          setMensaje({ tipo: 'error', texto: 'Todavía no nos consta: abre el enlace del correo que te enviamos.' });
        }
      },
      'No se pudo comprobar. Inténtalo de nuevo.',
    );

  return (
    <View style={styles.aviso} accessibilityRole="alert">
      <View style={styles.fila}>
        <Ionicons name="mail-unread-outline" size={20} color={Colors.secondary} />
        <Text style={styles.texto}>
          Confirma tu email <Text style={styles.negrita}>{user?.email}</Text> con el enlace que te hemos enviado. Hasta
          entonces no podrás publicar alojamientos, solicitar estancias ni enviar mensajes.
        </Text>
      </View>
      <View style={styles.acciones}>
        <TouchableOpacity
          style={[styles.boton, styles.botonPrincipal]}
          onPress={reenviar}
          disabled={Boolean(enCurso)}
          accessibilityRole="button"
        >
          {enCurso === 'reenviar' ? (
            <ActivityIndicator size="small" color={Colors.secondary} />
          ) : (
            <Text style={styles.botonTexto}>Reenviar enlace</Text>
          )}
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.boton, styles.botonSecundario]}
          onPress={comprobar}
          disabled={Boolean(enCurso)}
          accessibilityRole="button"
        >
          {enCurso === 'comprobar' ? (
            <ActivityIndicator size="small" color={Colors.secondary} />
          ) : (
            <Text style={styles.botonTexto}>Ya lo he confirmado</Text>
          )}
        </TouchableOpacity>
      </View>
      {mensaje ? (
        <Text style={[styles.mensaje, mensaje.tipo === 'error' ? styles.mensajeError : styles.mensajeOk]}>
          {mensaje.texto}
        </Text>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  aviso: {
    backgroundColor: '#FFF8E1',
    borderTopWidth: 1,
    borderTopColor: Colors.warning,
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 8,
  },
  fila: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  texto: { flex: 1, fontSize: 13, lineHeight: 18, color: Colors.secondary },
  negrita: { fontWeight: '700' },
  acciones: { flexDirection: 'row', gap: 8 },
  boton: { flex: 1, height: 36, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  botonPrincipal: { backgroundColor: Colors.primary },
  botonSecundario: { backgroundColor: Colors.surfaceGray },
  botonTexto: { fontSize: 13, fontWeight: '600', color: Colors.secondary },
  mensaje: { fontSize: 12, lineHeight: 17 },
  mensajeOk: { color: Colors.primaryDark },
  mensajeError: { color: Colors.error },
});

export default AvisoEmail;
