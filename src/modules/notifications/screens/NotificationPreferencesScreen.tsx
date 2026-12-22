import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Colors from '../../../constants/Colors';
import { Medidas } from '../../../constants/Medidas';
import { useAuth } from '../../../context/AuthContext';
import { usePush } from '../../../context/PushContext';
import { t } from '../../../i18n';
import { notificacionesService } from '../../../services/notificaciones';
import type { CanalAviso, RespuestaPreferencias } from '../../../types';
import {
  CANALES, cambioPreferencia, conPreferencia, mensajeErrorNotificaciones, seccionesPreferencias, type FilaPreferencia,
} from '../../../utils/notificaciones';
import { textoEstadoPush } from '../../../utils/push';
import { BotonSecundario, MARGEN } from '../../events/components/comunes';

// Preferencias de aviso (F6.11 sobre GET/PATCH /notifications/preferences de F6.06, como el bloque
// «Notificaciones» del perfil de la web F6.08): un interruptor por tipo de aviso y canal (Móvil =
// push, Correo), agrupados (Mensajes, Estancias, Red profesional, Eventos, Cuenta). Cada cambio se
// guarda al momento (optimista, con vuelta atrás si falla). Los obligatorios (correo del resultado
// de la verificación) salen fijos como «Siempre». Las notificaciones dentro de la app se crean
// siempre: esto solo decide push y correo. Arriba, el permiso del sistema de este móvil (F6.10).
// Ruta /notificaciones/preferencias; se abre desde Ajustes y desde el centro de notificaciones.

const volver = () => {
  if (router.canGoBack()) router.back();
  else router.replace('/settings');
};

const Celda = ({ fila, canal, texto, guardando, alCambiar }: {
  fila: FilaPreferencia;
  canal: CanalAviso;
  texto: string;
  guardando: boolean;
  alCambiar: (canal: CanalAviso, tipo: string, valor: boolean) => void;
}) => {
  const valor = fila.canales[canal];
  if (valor === null) return null;
  return (
    <View style={styles.canal}>
      <Text style={styles.canalTexto}>{texto}</Text>
      {valor === 'siempre' ? (
        <Text style={styles.siempre} accessibilityLabel={t('{aviso}: {canal}, se envía siempre', { aviso: fila.texto, canal: texto })}>{t('Siempre')}</Text>
      ) : (
        <Switch
          value={valor === 'si'}
          onValueChange={(v) => alCambiar(canal, fila.tipo, v)}
          trackColor={{ false: Colors.divider, true: Colors.primary }}
          thumbColor={valor === 'si' ? Colors.primaryDark : Colors.surface}
          accessibilityLabel={`${fila.texto}: ${texto}`}
          accessibilityState={{ busy: guardando }}
        />
      )}
    </View>
  );
};

const NotificationPreferencesScreen = () => {
  const insets = useSafeAreaInsets();
  const { isLoading, isAuthenticated } = useAuth();
  const push = usePush();
  const [datos, setDatos] = useState<RespuestaPreferencias | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [intento, setIntento] = useState(0);
  const [guardando, setGuardando] = useState<Set<string>>(() => new Set());
  const pendientes = useRef(0);

  // Abierta por deep link sin sesión: al login.
  useEffect(() => {
    if (!isLoading && !isAuthenticated) router.replace('/login');
  }, [isLoading, isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) return undefined;
    const control = new AbortController();
    setCargando(true);
    setError(null);
    notificacionesService.preferencias(control.signal)
      .then((r) => { if (!control.signal.aborted) setDatos(r); })
      .catch((e) => { if (!control.signal.aborted) setError(mensajeErrorNotificaciones(e, t('No se pudieron cargar tus preferencias.'))); })
      .finally(() => { if (!control.signal.aborted) setCargando(false); });
    return () => control.abort();
  }, [isAuthenticated, intento]);

  const cambiar = useCallback(async (canal: CanalAviso, tipo: string, valor: boolean) => {
    const clave = `${canal}.${tipo}`;
    setError(null);
    setDatos((d) => conPreferencia(d, canal, tipo, valor));
    setGuardando((s) => new Set(s).add(clave));
    pendientes.current += 1;
    try {
      const r = await notificacionesService.cambiarPreferencias(cambioPreferencia(canal, tipo, valor));
      // Con otros cambios en vuelo, la respuesta podría pisar uno optimista: se espera al último.
      if (pendientes.current === 1) setDatos(r);
    } catch (e) {
      setDatos((d) => conPreferencia(d, canal, tipo, !valor));
      setError(mensajeErrorNotificaciones(e, t('No se pudo guardar el cambio.')));
    } finally {
      pendientes.current -= 1;
      setGuardando((s) => {
        const n = new Set(s);
        n.delete(clave);
        return n;
      });
    }
  }, []);

  const secciones = seccionesPreferencias(datos);
  const pulsarPermiso = () => {
    if (push.estado === 'preguntar') push.activar();
    else push.abrirAjustesSistema();
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerBoton} onPress={volver} accessibilityRole="button" accessibilityLabel={t('Volver')}>
          <Ionicons name="arrow-back" size={24} color={Colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} accessibilityRole="header">{t('Preferencias de aviso')}</Text>
        <View style={styles.headerBoton} />
      </View>

      <ScrollView contentContainerStyle={[styles.contenido, { paddingBottom: insets.bottom + 24 }]}>
        <Text style={styles.ayuda}>
          {t('Elige qué avisos quieres recibir en el móvil y por correo. Dentro de la app los verás siempre en la campana de Inicio. Los cambios se guardan al momento.')}
        </Text>

        {push.disponible ? (
          <TouchableOpacity
            style={styles.permiso}
            onPress={push.estado === 'concedido' ? undefined : pulsarPermiso}
            disabled={push.estado === 'concedido'}
            accessibilityRole="button"
          >
            <Ionicons name={push.estado === 'concedido' ? 'phone-portrait-outline' : 'notifications-off-outline'} size={22} color={Colors.primaryDark} />
            <View style={styles.flex}>
              <Text style={styles.permisoTitulo}>{t('Avisos en este móvil')}</Text>
              <Text style={styles.permisoTexto}>{textoEstadoPush(push.estado, push.disponible)}</Text>
            </View>
          </TouchableOpacity>
        ) : null}

        {error ? <Text style={styles.error} accessibilityRole="alert">{error}</Text> : null}
        {cargando && !datos ? <ActivityIndicator style={styles.cargando} color={Colors.primary} /> : null}
        {error && !datos && !cargando ? (
          <View style={styles.reintentar}>
            <BotonSecundario texto={t('Reintentar')} onPress={() => setIntento((n) => n + 1)} />
          </View>
        ) : null}

        {secciones.map((s) => (
          <View key={s.grupo} style={styles.seccion}>
            <Text style={styles.seccionTitulo} accessibilityRole="header">{s.titulo}</Text>
            <View style={styles.tarjeta}>
              {s.filas.map((f, i) => (
                <View key={f.tipo} style={[styles.fila, i > 0 && styles.filaBorde]}>
                  <Text style={styles.filaTexto}>{f.texto}</Text>
                  <View style={styles.canales}>
                    {CANALES.map(({ canal, texto }) => (
                      <Celda
                        key={canal}
                        fila={f}
                        canal={canal}
                        texto={texto}
                        guardando={guardando.has(`${canal}.${f.tipo}`)}
                        alCambiar={cambiar}
                      />
                    ))}
                  </View>
                </View>
              ))}
            </View>
          </View>
        ))}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.surface,
  },
  flex: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 8,
    paddingVertical: 8,
    backgroundColor: Colors.background,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
  },
  headerBoton: {
    width: Medidas.botonIcono,
    height: Medidas.botonIcono,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    flex: 1,
    color: Colors.text,
    fontSize: 20,
    fontWeight: '700',
  },
  contenido: {
    padding: MARGEN,
    gap: 14,
  },
  ayuda: {
    color: Colors.textSecondary,
    fontSize: 14,
    lineHeight: 20,
  },
  permiso: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  permisoTitulo: {
    color: Colors.text,
    fontSize: 15,
    fontWeight: '600',
  },
  permisoTexto: {
    color: Colors.textSecondary,
    fontSize: 13,
  },
  error: {
    color: Colors.error,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  cargando: {
    marginVertical: 24,
  },
  reintentar: {
    alignItems: 'center',
  },
  seccion: {
    gap: 8,
  },
  seccionTitulo: {
    color: Colors.text,
    fontSize: 17,
    fontWeight: '700',
  },
  tarjeta: {
    borderRadius: 12,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.divider,
    overflow: 'hidden',
  },
  fila: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 6,
  },
  filaBorde: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.divider,
  },
  filaTexto: {
    color: Colors.text,
    fontSize: 15,
    lineHeight: 21,
  },
  canales: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 18,
  },
  canal: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 40,
  },
  canalTexto: {
    color: Colors.textSecondary,
    fontSize: 14,
  },
  siempre: {
    color: Colors.primaryDark,
    fontSize: 13,
    fontWeight: '700',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
    backgroundColor: 'rgba(139, 195, 74, 0.15)',
  },
});

export default NotificationPreferencesScreen;
