import { Ionicons } from '@expo/vector-icons';
import * as NavigationBar from 'expo-navigation-bar';
import { router, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Platform,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import AvatarUsuario from '../../../components/AvatarUsuario';
import Colors from '../../../constants/Colors';
import { Medidas } from '../../../constants/Medidas';
import { useAuth } from '../../../context/AuthContext';
import { useEspecialidades } from '../../../hooks/useEspecialidades';
import {
  emailPendiente,
  estadoVerificacion,
  type EstadoColegiacion,
  nombreCompleto,
  nombreEspecialidad,
  nombreIdioma,
  TEXTO_VERIFICACION,
} from '../../../utils/perfil';
import { porIdioma, t } from '../../../i18n';

// Pestaña Perfil (F1.13): foto, nombre, especialidades, ciudad, centro, idiomas y biografía del
// médico, con el estado de su email y de la verificación de la colegiación. Los datos se recargan
// de GET /auth/profile al volver a la pestaña (p. ej. tras editar) y al deslizar hacia abajo.
// Se editan en «Editar perfil» (EditProfileScreen); la tarjeta de verificación lleva a la pantalla
// de verificación (VerificationScreen, F1.14). «Ver mi perfil público» abre /medico/<mi id> (F1.17).
// «Mis alojamientos» (F2.11) abre /mis-alojamientos: lista, alta y edición de los alojamientos propios.
// «Mis estancias» (F3.09) abre /estancias: las que pido y las que recibo como anfitrión.
// «Médicos» (F5.12) abre el directorio /medicos y «Seguidores y seguidos» mis listas
// (/medicos/<mi id>/seguidores).

type Opcion = { id: string; title: string; subtitle: string; icon: keyof typeof Ionicons.glyphMap; ruta: string };

const OPCIONES: Opcion[] = porIdioma(() => [
  { id: 'edit-profile', title: t('Editar perfil'), subtitle: t('Foto, datos personales y perfil profesional'), icon: 'person-outline', ruta: '/edit-profile' },
  { id: 'my-stays', title: t('Mis estancias'), subtitle: t('Tus viajes y las solicitudes que recibes'), icon: 'calendar-outline', ruta: '/estancias' },
  { id: 'my-listings', title: t('Mis alojamientos'), subtitle: t('Publica y edita los alojamientos que ofreces'), icon: 'home-outline', ruta: '/mis-alojamientos' },
  { id: 'my-photos', title: t('Mis fotos'), subtitle: t('Las fotos de tu perfil público'), icon: 'camera-outline', ruta: '/my-photos' },
  { id: 'public-profile', title: t('Ver mi perfil público'), subtitle: t('Cómo te ven los demás médicos'), icon: 'eye-outline', ruta: '/medico/[id]' }, // con mi id al pulsar
  { id: 'doctors', title: t('Médicos'), subtitle: t('Busca colegas y síguelos'), icon: 'people-outline', ruta: '/medicos' },
  { id: 'follows', title: t('Seguidores y seguidos'), subtitle: t('Quién te sigue y a quién sigues'), icon: 'people-circle-outline', ruta: '/medicos/[id]/seguidores' }, // con mi id al pulsar
  { id: 'settings', title: t('Configuración'), subtitle: t('Ajustes y preferencias'), icon: 'settings-outline', ruta: '/settings' },
  { id: 'change-password', title: t('Cambiar contraseña'), subtitle: t('Actualiza tu contraseña'), icon: 'lock-closed-outline', ruta: '/change-password' },
  { id: 'privacy', title: t('Privacidad y datos'), subtitle: t('Tus datos, documentos legales y borrar la cuenta'), icon: 'shield-outline', ruta: '/privacy' },
]);

const ICONO_VERIFICACION: Record<EstadoColegiacion, { icono: keyof typeof Ionicons.glyphMap; color: string }> = {
  verificado: { icono: 'shield-checkmark', color: Colors.primary },
  pendiente: { icono: 'time-outline', color: Colors.warning },
  rechazado: { icono: 'close-circle-outline', color: Colors.error },
  sin_titulo: { icono: 'shield-outline', color: Colors.textLight },
};

// La tarjeta de verificación abre la pantalla de verificación (F1.14).
const TEXTO_ENLACE_VERIFICACION: Record<EstadoColegiacion, string> = porIdioma(() => ({
  sin_titulo: t('Enviar documentos'),
  pendiente: t('Ver la solicitud'),
  verificado: t('Ver detalles'),
  rechazado: t('Enviar de nuevo'),
}));

const Dato = ({ icono, texto }: { icono: keyof typeof Ionicons.glyphMap; texto: string }) => (
  <View style={styles.dato}>
    <Ionicons name={icono} size={18} color={Colors.primary} style={styles.datoIcono} />
    <Text style={styles.datoTexto}>{texto}</Text>
  </View>
);

const ProfileScreen = () => {
  const { user, logout, refreshUser } = useAuth();
  const { lista: especialidades } = useEspecialidades();
  const [recargando, setRecargando] = useState(false);

  const nombre = nombreCompleto(user);
  const lugar = [user?.city, user?.country].map((parte) => (parte ?? '').trim()).filter(Boolean).join(', ');
  const estado = estadoVerificacion(user);
  const verificacion = ICONO_VERIFICACION[estado];
  const codigosEspecialidad = user?.specialties ?? [];
  const idiomas = (user?.languages ?? []).map(nombreIdioma).filter(Boolean);
  const centro = (user?.workplace ?? '').trim();
  const bio = (user?.bio ?? '').trim();
  const perfilVacio = !codigosEspecialidad.length && !idiomas.length && !centro && !bio;

  useEffect(() => {
    if (Platform.OS === 'android') {
      NavigationBar.setBackgroundColorAsync(Colors.secondary).catch(() => {});
      NavigationBar.setButtonStyleAsync('light').catch(() => {});
    }
  }, []);

  // Al volver a la pestaña (también al cerrar «Editar perfil»): verificación y datos al día.
  useFocusEffect(
    useCallback(() => {
      refreshUser().catch(() => {});
    }, [refreshUser]),
  );

  const recargar = async () => {
    setRecargando(true);
    try {
      await refreshUser();
    } catch {
      // Sin conexión: se siguen mostrando los datos que había.
    } finally {
      setRecargando(false);
    }
  };

  const handleLogout = () => {
    Alert.alert(t('Cerrar sesión'), t('¿Seguro que quieres cerrar sesión?'), [
      { text: t('Cancelar'), style: 'cancel' },
      {
        text: t('Cerrar sesión'),
        style: 'destructive',
        onPress: async () => {
          await logout();
          router.replace('/login');
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="light" />

      <View style={styles.header}>
        <Text style={styles.headerTitle}>{t('Perfil')}</Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={recargando} onRefresh={recargar} tintColor={Colors.primary} colors={[Colors.primary]} />}
      >
        <View style={styles.userSection}>
          <TouchableOpacity onPress={() => router.push('/edit-profile')} accessibilityRole="button" accessibilityLabel={t('Editar perfil y foto')}>
            <AvatarUsuario usuario={user} tamano={104} />
          </TouchableOpacity>
          <Text style={styles.userName}>{nombre || t('Mi perfil')}</Text>
          {user?.email ? (
            <View style={styles.filaEmail}>
              <Text style={styles.userEmail}>{user.email}</Text>
              {emailPendiente(user) ? (
                <Text style={[styles.chip, styles.chipAviso]}>{t('Sin confirmar')}</Text>
              ) : user.emailVerifiedAt ? (
                <Text style={[styles.chip, styles.chipOk]}>{t('Confirmado')}</Text>
              ) : null}
            </View>
          ) : null}
          {lugar ? (
            <View style={styles.filaLugar}>
              <Ionicons name="location-outline" size={14} color={Colors.primary} />
              <Text style={styles.userLugar}>{lugar}</Text>
            </View>
          ) : null}
        </View>

        <TouchableOpacity
          style={styles.tarjeta}
          onPress={() => router.push('/verification')}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel={`${TEXTO_VERIFICACION[estado]}. ${TEXTO_ENLACE_VERIFICACION[estado]}`}
        >
          <View style={styles.filaVerificacion}>
            <Ionicons name={verificacion.icono} size={22} color={verificacion.color} />
            <Text style={[styles.textoVerificacion, { color: verificacion.color }]}>{TEXTO_VERIFICACION[estado]}</Text>
            <Ionicons name="chevron-forward" size={20} color={Colors.textSecondary} />
          </View>
          {estado === 'rechazado' && user?.verificationNote ? (
            <Text style={styles.notaVerificacion}>{t('Motivo: {nota}', { nota: user.verificationNote })}</Text>
          ) : null}
          {estado === 'sin_titulo' || estado === 'rechazado' ? (
            <Text style={styles.notaVerificacion}>
              {estado === 'rechazado' ? `${t('Puedes enviar una nueva solicitud.')} ` : ''}
              {t('Haz una foto de tu título o de tu certificado de colegiación (o sube un PDF) para publicar alojamientos y solicitar estancias.')}
            </Text>
          ) : null}
          <Text style={styles.enlace}>{TEXTO_ENLACE_VERIFICACION[estado]}</Text>
        </TouchableOpacity>

        <View style={styles.tarjeta}>
          <Text style={styles.tarjetaTitulo}>{t('Perfil profesional')}</Text>
          {perfilVacio ? (
            <TouchableOpacity onPress={() => router.push('/edit-profile')} accessibilityRole="button">
              <Text style={styles.textoTenue}>
                {t('Añade tus especialidades, idiomas, centro de trabajo y una breve biografía para que otros médicos te conozcan.')}
              </Text>
              <Text style={styles.enlace}>{t('Completar perfil')}</Text>
            </TouchableOpacity>
          ) : (
            <>
              {codigosEspecialidad.length > 0 ? (
                <View style={styles.chips}>
                  {codigosEspecialidad.map((c) => (
                    <Text key={c} style={styles.chipEspecialidad}>{nombreEspecialidad(especialidades, c)}</Text>
                  ))}
                </View>
              ) : null}
              {centro ? <Dato icono="business-outline" texto={centro} /> : null}
              {idiomas.length > 0 ? <Dato icono="chatbubbles-outline" texto={idiomas.join(', ')} /> : null}
              {bio ? <Text style={styles.bio}>{bio}</Text> : null}
            </>
          )}
        </View>

        <View style={styles.optionsSection}>
          {OPCIONES.filter((o) => !o.ruta.includes('[id]') || user?._id).map((option) => (
            <TouchableOpacity
              key={option.id}
              style={styles.optionItem}
              onPress={() => router.push((option.ruta.includes('[id]') ? option.ruta.replace('[id]', user?._id ?? '') : option.ruta) as never)}
              activeOpacity={0.8}
              accessibilityRole="button"
            >
              <View style={styles.optionIcon}>
                <Ionicons name={option.icon} size={24} color={Colors.primary} />
              </View>
              <View style={styles.optionContent}>
                <Text style={styles.optionTitle}>{option.title}</Text>
                <Text style={styles.optionSubtitle}>{option.subtitle}</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={Colors.textSecondary} />
            </TouchableOpacity>
          ))}
        </View>

        <TouchableOpacity style={styles.logoutButton} onPress={handleLogout} activeOpacity={0.8} accessibilityRole="button">
          <Ionicons name="log-out-outline" size={20} color={Colors.error} />
          <Text style={styles.logoutText}>{t('Cerrar sesión')}</Text>
        </TouchableOpacity>
      </ScrollView>

      {Platform.OS === 'android' ? <View style={styles.bottomOverlay} /> : null}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.secondary,
  },
  header: {
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'ios' ? 0 : 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.1)',
  },
  headerTitle: {
    color: Colors.textLight,
    fontSize: 18,
    fontWeight: '600',
  },
  content: {
    paddingBottom: Platform.OS === 'android' ? 40 : 20,
  },
  userSection: {
    alignItems: 'center',
    paddingTop: 28,
    paddingBottom: 20,
    paddingHorizontal: 16,
    gap: 6,
  },
  userName: {
    color: Colors.textLight,
    fontSize: 22,
    fontWeight: '600',
    marginTop: 8,
    textAlign: 'center',
  },
  filaEmail: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
  },
  userEmail: {
    color: Colors.accent,
    fontSize: 14,
  },
  chip: {
    fontSize: 11,
    fontWeight: '700',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    overflow: 'hidden',
  },
  chipOk: { backgroundColor: 'rgba(139, 195, 74, 0.2)', color: Colors.primary },
  chipAviso: { backgroundColor: 'rgba(255, 193, 7, 0.2)', color: Colors.warning },
  filaLugar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  userLugar: {
    color: Colors.primary,
    fontSize: 14,
    fontWeight: '500',
  },
  tarjeta: {
    marginHorizontal: 16,
    marginBottom: 16,
    padding: 16,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    gap: 10,
  },
  tarjetaTitulo: {
    color: Colors.textLight,
    fontSize: 16,
    fontWeight: '600',
  },
  filaVerificacion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  textoVerificacion: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
  },
  notaVerificacion: {
    color: Colors.accent,
    fontSize: 13,
    lineHeight: 18,
  },
  textoTenue: {
    color: Colors.accent,
    fontSize: 14,
    lineHeight: 20,
  },
  enlace: {
    color: Colors.primary,
    fontSize: 15,
    fontWeight: '600',
    marginTop: 8,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chipEspecialidad: {
    color: Colors.textLight,
    fontSize: 13,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: 'rgba(139, 195, 74, 0.25)',
  },
  dato: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  datoIcono: {
    marginRight: 8,
    marginTop: 1,
  },
  datoTexto: {
    flex: 1,
    color: Colors.textLight,
    fontSize: 14,
    lineHeight: 20,
  },
  bio: {
    color: Colors.surfaceGray,
    fontSize: 14,
    lineHeight: 21,
  },
  optionsSection: {
    paddingHorizontal: 16,
    marginTop: 8,
    marginBottom: 24,
  },
  optionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 12,
    marginBottom: 8,
  },
  optionIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  optionContent: {
    flex: 1,
  },
  optionTitle: {
    color: Colors.textLight,
    fontSize: 16,
    fontWeight: '500',
    marginBottom: 2,
  },
  optionSubtitle: {
    color: Colors.textSecondary,
    fontSize: 12,
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 16,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 59, 48, 0.1)',
    gap: 8,
    minHeight: Medidas.altoControl,
  },
  logoutText: {
    color: Colors.error,
    fontSize: 16,
    fontWeight: '500',
  },
  bottomOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 20,
    backgroundColor: Colors.secondary,
  },
});

export default ProfileScreen;
