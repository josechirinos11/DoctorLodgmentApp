import { Ionicons } from '@expo/vector-icons';
import * as NavigationBar from 'expo-navigation-bar';
import { router, useNavigation } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AvatarUsuario from '../../../components/AvatarUsuario';
import ProgresoSubida from '../../../components/ProgresoSubida';
import SelectorEspecialidades from '../../../components/SelectorEspecialidades';
import SelectorLista from '../../../components/SelectorLista';
import Colors from '../../../constants/Colors';
import { Medidas } from '../../../constants/Medidas';
import { useAuth } from '../../../context/AuthContext';
import { useSubidaImagen } from '../../../hooks/useSubidaImagen';
import { mensajeDeError } from '../../../services/errores';
import {
  type CampoTextoPerfil,
  datosPerfilForm,
  emailPendiente,
  esUrl,
  type FormPerfil,
  formPerfil,
  hayCambios,
  LIMITES_PERFIL,
  MAX_IDIOMAS,
  nombreIdioma,
  opcionesIdioma,
  validarPerfil,
} from '../../../utils/perfil';
import { t } from '../../../i18n';

// Editar el perfil propio (F1.13), como «Mi perfil» de la web (F1.08/F1.11) adaptado al móvil:
// - Foto: se sube o se quita al momento (useSubidaImagen('avatar') + ProgresoSubida).
// - Perfil público (lo ven otros médicos): nombre, ciudad, país, especialidades, idiomas, centro y biografía.
// - Datos privados (teléfono, dirección, DNI) y colegiación: solo los ven el médico y los administradores.
// Todo el formulario se guarda de una vez con PUT /users/:id y después se recarga GET /auth/profile.
// Los campos están definidos fuera de la pantalla: definidos dentro, se recrean en cada tecla y el
// teclado se cierra.

type PropsCampo = TextInputProps & {
  etiqueta: string;
  icono?: keyof typeof Ionicons.glyphMap;
  ayuda?: string;
};

const Campo = ({ etiqueta, icono, ayuda, multiline, style, ...props }: PropsCampo) => (
  <View style={styles.campo}>
    <Text style={styles.etiqueta}>{etiqueta}</Text>
    <View style={[styles.entrada, multiline ? styles.entradaMultilinea : null]}>
      {icono ? <Ionicons name={icono} size={20} color={Colors.textSecondary} style={styles.entradaIcono} /> : null}
      <TextInput
        style={[styles.texto, multiline ? styles.textoMultilinea : null, style]}
        placeholderTextColor={Colors.textSecondary}
        multiline={multiline}
        {...props}
      />
    </View>
    {ayuda ? <Text style={styles.ayuda}>{ayuda}</Text> : null}
  </View>
);

const Seccion = ({ titulo, icono, descripcion, children }: {
  titulo: string;
  icono: keyof typeof Ionicons.glyphMap;
  descripcion?: string;
  children: React.ReactNode;
}) => (
  <View style={styles.seccion}>
    <View style={styles.seccionCabecera}>
      <Ionicons name={icono} size={20} color={Colors.primaryDark} />
      <Text style={styles.seccionTitulo}>{titulo}</Text>
    </View>
    {descripcion ? <Text style={styles.seccionDescripcion}>{descripcion}</Text> : null}
    {children}
  </View>
);

const EditProfile: React.FC = () => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const { user, updateUserProfile, updateProfileImage, removeProfileImage, refreshUser } = useAuth();

  const [form, setForm] = useState<FormPerfil>(() => formPerfil(user));
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const imagen = useSubidaImagen('avatar');
  const [quitandoFoto, setQuitandoFoto] = useState(false);
  const [errorFoto, setErrorFoto] = useState<string | null>(null);
  const tieneFoto = esUrl(user?.profileImage);
  const fotoOcupada = imagen.ocupado || quitandoFoto;

  const cambios = hayCambios(form, user);
  const idiomas = useMemo(() => opcionesIdioma(form.languages), [form.languages]);

  // Salir con cambios sin guardar pide confirmación (botón atrás, gesto o el del sistema).
  const salirSinPreguntar = useRef(false);
  const cambiosRef = useRef(cambios);
  cambiosRef.current = cambios;
  useEffect(
    () =>
      navigation.addListener('beforeRemove', (e) => {
        if (salirSinPreguntar.current || !cambiosRef.current) return;
        e.preventDefault();
        Alert.alert(t('Cambios sin guardar'), t('¿Salir sin guardar los cambios?'), [
          { text: t('Seguir editando'), style: 'cancel' },
          { text: t('Salir'), style: 'destructive', onPress: () => navigation.dispatch(e.data.action) },
        ]);
      }),
    [navigation],
  );

  useEffect(() => {
    if (Platform.OS === 'android') {
      NavigationBar.setBackgroundColorAsync(Colors.background).catch(() => {});
      NavigationBar.setButtonStyleAsync('dark').catch(() => {});
    }
  }, []);

  const cambiar = (campo: CampoTextoPerfil) => (valor: string) => {
    setError(null);
    setForm((f) => ({ ...f, [campo]: valor }));
  };
  const cambiarLista = (campo: 'specialties' | 'languages') => (valores: string[]) => {
    setError(null);
    setForm((f) => ({ ...f, [campo]: valores }));
  };

  const guardar = async () => {
    if (guardando) return;
    const fallo = validarPerfil(form);
    if (fallo) {
      setError(fallo);
      return;
    }
    setGuardando(true);
    setError(null);
    try {
      await updateUserProfile(datosPerfilForm(form));
      // El perfil se vuelve a pedir entero (verificación, email...). Si eso falla, ya está guardado.
      const actual = await refreshUser().catch(() => null);
      if (actual) setForm(formPerfil(actual));
      salirSinPreguntar.current = true;
      Alert.alert(t('Perfil guardado'), t('Tus cambios se han guardado.'));
      router.back();
    } catch (e) {
      setError(mensajeDeError(e, t('No se pudieron guardar los cambios. Inténtalo de nuevo.')));
    } finally {
      setGuardando(false);
    }
  };

  const cambiarFoto = async () => {
    setErrorFoto(null);
    const resultado = await imagen.elegirYSubir((archivo, opciones) => updateProfileImage(archivo, opciones));
    if (resultado !== null) refreshUser().catch(() => {});
  };

  const quitarFoto = () => {
    setErrorFoto(null);
    Alert.alert(t('Quitar foto'), t('¿Quitar tu foto de perfil? Se mostrarán tus iniciales en su lugar.'), [
      { text: t('Cancelar'), style: 'cancel' },
      {
        text: t('Quitar'),
        style: 'destructive',
        onPress: async () => {
          setQuitandoFoto(true);
          try {
            await removeProfileImage();
          } catch (e) {
            setErrorFoto(mensajeDeError(e, t('No se pudo quitar la foto. Inténtalo de nuevo.')));
          } finally {
            setQuitandoFoto(false);
          }
        },
      },
    ]);
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />

      <View style={styles.header}>
        <TouchableOpacity style={styles.headerBoton} onPress={() => router.back()} accessibilityRole="button" accessibilityLabel={t('Volver')}>
          <Ionicons name="arrow-back" size={24} color={Colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{t('Editar perfil')}</Text>
        <TouchableOpacity
          style={[styles.guardarCabecera, (!cambios || guardando) && styles.botonInactivo]}
          onPress={guardar}
          disabled={!cambios || guardando}
          accessibilityRole="button"
        >
          {guardando ? <ActivityIndicator size="small" color={Colors.textLight} /> : <Text style={styles.guardarCabeceraTexto}>{t('Guardar')}</Text>}
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          style={styles.flex}
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.foto}>
            <AvatarUsuario usuario={user} tamano={112} />
            <View style={styles.fotoAcciones}>
              <TouchableOpacity
                style={[styles.botonSecundario, fotoOcupada && styles.botonInactivo]}
                onPress={cambiarFoto}
                disabled={fotoOcupada}
                accessibilityRole="button"
              >
                <Ionicons name="camera-outline" size={18} color={Colors.text} />
                <Text style={styles.botonSecundarioTexto}>{tieneFoto ? t('Cambiar foto') : t('Subir foto')}</Text>
              </TouchableOpacity>
              {tieneFoto ? (
                <TouchableOpacity
                  style={[styles.botonSecundario, fotoOcupada && styles.botonInactivo]}
                  onPress={quitarFoto}
                  disabled={fotoOcupada}
                  accessibilityRole="button"
                >
                  {quitandoFoto ? (
                    <ActivityIndicator size="small" color={Colors.error} />
                  ) : (
                    <Ionicons name="trash-outline" size={18} color={Colors.error} />
                  )}
                  <Text style={[styles.botonSecundarioTexto, { color: Colors.error }]}>{t('Quitar')}</Text>
                </TouchableOpacity>
              ) : null}
            </View>
            <View style={styles.fotoProgreso}>
              <ProgresoSubida {...imagen} />
              {errorFoto ? <Text style={styles.error}>{errorFoto}</Text> : null}
            </View>
            <Text style={styles.ayuda}>{t('La foto se guarda al momento y la ven los demás médicos.')}</Text>
          </View>

          <Seccion titulo={t('Perfil público')} icono="person-circle-outline" descripcion={t('Lo verán los demás médicos en tu perfil.')}>
            <Campo etiqueta={t('Nombre')} icono="person-outline" value={form.name} onChangeText={cambiar('name')} autoComplete="given-name" textContentType="givenName" />
            <Campo etiqueta={t('Apellidos')} icono="person-outline" value={form.lastName} onChangeText={cambiar('lastName')} autoComplete="family-name" textContentType="familyName" />
            <Campo etiqueta={t('Ciudad')} icono="location-outline" value={form.city} onChangeText={cambiar('city')} autoComplete="postal-address-locality" />
            <Campo etiqueta={t('País')} icono="globe-outline" value={form.country} onChangeText={cambiar('country')} autoComplete="postal-address-country" />
            <View style={styles.selector}>
              <SelectorEspecialidades
                etiqueta={t('Especialidades')}
                valores={form.specialties}
                onChange={cambiarLista('specialties')}
                textoError={t('No se pudieron cargar las especialidades.')}
              />
            </View>
            <View style={styles.selector}>
              <SelectorLista
                etiqueta={t('Idiomas que hablas')}
                titulo={t('Idiomas')}
                valores={form.languages}
                onChange={cambiarLista('languages')}
                opciones={idiomas}
                max={MAX_IDIOMAS}
                nombre={nombreIdioma}
                textoAnadir={t('Añadir idioma')}
                textoBuscar={t('Buscar idioma')}
                textoVacio={t('No hay idiomas con ese nombre.')}
              />
            </View>
            <Campo
              etiqueta={t('Centro de trabajo')}
              icono="business-outline"
              value={form.workplace}
              onChangeText={cambiar('workplace')}
              maxLength={LIMITES_PERFIL.workplace}
              placeholder={t('Hospital, centro de salud o consulta')}
              autoComplete="off"
            />
            <Campo
              etiqueta={t('Sobre mí')}
              value={form.bio}
              onChangeText={cambiar('bio')}
              maxLength={LIMITES_PERFIL.bio}
              placeholder={t('Tu trayectoria, tus intereses o qué buscas en DoctorLodgment.')}
              multiline
              ayuda={`${form.bio.length} / ${LIMITES_PERFIL.bio} caracteres.`}
            />
          </Seccion>

          <Seccion
            titulo={t('Datos privados')}
            icono="lock-closed-outline"
            descripcion={t('Nunca se muestran a otros médicos.')}
          >
            <View style={styles.campo}>
              <Text style={styles.etiqueta}>{t('Email')}</Text>
              <View style={[styles.entrada, styles.entradaFija]}>
                <Ionicons name="mail-outline" size={20} color={Colors.textSecondary} style={styles.entradaIcono} />
                <Text style={[styles.texto, styles.textoFijo]} numberOfLines={1}>{user?.email ?? ''}</Text>
                {emailPendiente(user) ? (
                  <Text style={[styles.chip, styles.chipAviso]}>{t('Sin confirmar')}</Text>
                ) : user?.emailVerifiedAt ? (
                  <Text style={[styles.chip, styles.chipOk]}>{t('Confirmado')}</Text>
                ) : null}
              </View>
              <Text style={styles.ayuda}>{t('El email no se puede cambiar desde aquí.')}</Text>
            </View>
            <Campo etiqueta={t('Teléfono')} icono="call-outline" value={form.phone} onChangeText={cambiar('phone')} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" />
            <Campo etiqueta={t('Dirección')} icono="home-outline" value={form.address} onChangeText={cambiar('address')} autoComplete="street-address" />
            <Campo etiqueta={t('DNI o documento de identidad')} icono="card-outline" value={form.idNumber} onChangeText={cambiar('idNumber')} autoComplete="off" autoCapitalize="characters" />
          </Seccion>

          <Seccion
            titulo={t('Colegiación (privada)')}
            icono="shield-outline"
            descripcion={t('Solo la ves tú y los administradores que revisan tu verificación. No aparece en tu perfil público.')}
          >
            <Campo etiqueta={t('País de colegiación')} value={form.licenseCountry} onChangeText={cambiar('licenseCountry')} maxLength={LIMITES_PERFIL.licenseCountry} autoComplete="off" />
            <Campo
              etiqueta={t('Colegio u organismo')}
              value={form.licenseBody}
              onChangeText={cambiar('licenseBody')}
              maxLength={LIMITES_PERFIL.licenseBody}
              placeholder={t('Ej.: Colegio de Médicos de Madrid')}
              autoComplete="off"
            />
            <Campo etiqueta={t('Nº de colegiado')} value={form.licenseNumber} onChangeText={cambiar('licenseNumber')} maxLength={LIMITES_PERFIL.licenseNumber} autoComplete="off" />
          </Seccion>

          {error ? (
            <View style={styles.cajaError} accessibilityRole="alert">
              <Ionicons name="alert-circle-outline" size={20} color={Colors.error} />
              <Text style={styles.error}>{error}</Text>
            </View>
          ) : null}

          <TouchableOpacity
            style={[styles.botonPrincipal, (!cambios || guardando) && styles.botonInactivo]}
            onPress={guardar}
            disabled={!cambios || guardando}
            accessibilityRole="button"
          >
            {guardando ? (
              <ActivityIndicator color={Colors.textLight} />
            ) : (
              <Text style={styles.botonPrincipalTexto}>{cambios ? t('Guardar cambios') : t('Sin cambios')}</Text>
            )}
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
  },
  headerBoton: {
    width: Medidas.botonIcono,
    height: Medidas.botonIcono,
    borderRadius: Medidas.botonIcono / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surface,
  },
  headerTitle: {
    color: Colors.text,
    fontSize: 18,
    fontWeight: '700',
  },
  guardarCabecera: {
    minWidth: 92, // medida-libre: ancho fijo para que no salte al cambiar «Guardar» por el indicador
    height: Medidas.altoControlSm,
    paddingHorizontal: 16,
    borderRadius: Medidas.altoControlSm / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primaryDark,
  },
  guardarCabeceraTexto: {
    color: Colors.textLight,
    fontSize: 15,
    fontWeight: '600',
  },
  content: {
    padding: 16,
  },
  foto: {
    alignItems: 'center',
    gap: 12,
    marginBottom: 20,
  },
  fotoAcciones: {
    flexDirection: 'row',
    gap: 10,
  },
  fotoProgreso: {
    alignSelf: 'stretch',
    gap: 8,
  },
  seccion: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  seccionCabecera: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  seccionTitulo: {
    color: Colors.text,
    fontSize: 17,
    fontWeight: '700',
  },
  seccionDescripcion: {
    color: Colors.textSecondary,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 4,
  },
  campo: {
    marginTop: 16,
  },
  // Los selectores ya traen su margen inferior.
  selector: {
    marginTop: 16,
    marginBottom: -16,
  },
  etiqueta: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.text,
    marginBottom: 8,
  },
  entrada: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: Medidas.altoControl,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.divider,
    backgroundColor: Colors.background,
    paddingHorizontal: 12,
  },
  entradaMultilinea: {
    alignItems: 'flex-start',
  },
  entradaFija: {
    backgroundColor: Colors.surfaceGray,
  },
  entradaIcono: {
    marginRight: 10,
  },
  texto: {
    flex: 1,
    fontSize: 16,
    color: Colors.text,
    paddingVertical: 12,
  },
  textoMultilinea: {
    minHeight: 120,
    textAlignVertical: 'top',
  },
  textoFijo: {
    color: Colors.textSecondary,
  },
  ayuda: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 6,
    lineHeight: 17,
  },
  chip: {
    fontSize: 11,
    fontWeight: '700',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    overflow: 'hidden',
    marginLeft: 8,
  },
  chipOk: { backgroundColor: 'rgba(139, 195, 74, 0.2)', color: Colors.primaryDark },
  chipAviso: { backgroundColor: 'rgba(255, 193, 7, 0.25)', color: '#8D6E00' },
  botonSecundario: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: Medidas.altoControlSm,
    paddingHorizontal: 14,
    borderRadius: Medidas.altoControlSm / 2,
    backgroundColor: Colors.surfaceGray,
  },
  botonSecundarioTexto: {
    color: Colors.text,
    fontSize: 14,
    fontWeight: '600',
  },
  botonPrincipal: {
    height: Medidas.altoControl,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primaryDark,
    marginTop: 4,
  },
  botonPrincipalTexto: {
    color: Colors.textLight,
    fontSize: 16,
    fontWeight: '600',
  },
  botonInactivo: {
    opacity: 0.5,
  },
  cajaError: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 12,
    marginBottom: 12,
    backgroundColor: 'rgba(244, 67, 54, 0.08)',
  },
  error: {
    flex: 1,
    color: Colors.error,
    fontSize: 14,
  },
});

export default EditProfile;
