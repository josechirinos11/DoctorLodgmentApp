import { Ionicons } from '@expo/vector-icons';
import * as NavigationBar from 'expo-navigation-bar';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as WebBrowser from 'expo-web-browser';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Linking,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ProgresoSubida from '../../../components/ProgresoSubida';
import Colors from '../../../constants/Colors';
import { AREA_TOQUE_SM, Medidas } from '../../../constants/Medidas';
import { useAuth } from '../../../context/AuthContext';
import { elegirPdf, preguntarOrigenDocumento } from '../../../hooks/elegirDocumento';
import { useSubidaImagen } from '../../../hooks/useSubidaImagen';
import { mensajeDeError } from '../../../services/errores';
import type { ArchivoLocal } from '../../../services/peticion';
import { verificacionService } from '../../../services/verificacion';
import type {
  DatosColegiacion, DocumentoVerificacion, EstadoSolicitud, EstadoVerificacionCuenta, SolicitudVerificacion, TipoDocumento,
} from '../../../types';
import { type EstadoColegiacion, estadoVerificacion, LIMITES_PERFIL, TEXTO_VERIFICACION } from '../../../utils/perfil';
import {
  colegiacion,
  describirDocumento,
  documentoDe,
  DOCUMENTOS,
  ESTADOS_SOLICITUD,
  faltaParaEnviar,
  fechaHora,
  mensajeEnlace,
  mensajeSubidaDocumento,
  nombreDocumento,
  puedeEditarSolicitud,
} from '../../../utils/verificacion';
import { t } from '../../../i18n';

// Verificación de la colegiación (F1.14), como el bloque «Verificación» del perfil de la web
// (F1.09) sobre la API de F1.03:
// - Estado de la cuenta (sin enviar, en revisión, verificada o rechazada con el motivo).
// - Borrador: el médico sube sus documentos de uno en uno (foto con la cámara o la galería,
//   reducida a 2600 px, o un PDF), escribe su número de colegiado y su colegio, y lo envía.
//   Tras un rechazo puede enviar una solicitud nueva.
// - Los documentos son privados: se ven pidiendo un enlace temporal que se abre en el navegador
//   (no se guardan ni se muestran miniaturas).
// - Historial de solicitudes anteriores con su decisión.
// Los subcomponentes van fuera de la pantalla (dentro, el teclado se cerraría en cada tecla).

const ICONO_ESTADO: Record<EstadoColegiacion, { icono: keyof typeof Ionicons.glyphMap; color: string }> = {
  verificado: { icono: 'shield-checkmark', color: Colors.primaryDark },
  pendiente: { icono: 'time-outline', color: '#8D6E00' },
  rechazado: { icono: 'close-circle-outline', color: Colors.error },
  sin_titulo: { icono: 'shield-outline', color: Colors.textSecondary },
};

const COLOR_SOLICITUD: Record<EstadoSolicitud, { fondo: string; texto: string }> = {
  borrador: { fondo: Colors.surfaceGray, texto: Colors.textSecondary },
  pendiente: { fondo: 'rgba(255, 193, 7, 0.25)', texto: '#8D6E00' },
  verificado: { fondo: 'rgba(139, 195, 74, 0.25)', texto: Colors.primaryDark },
  rechazado: { fondo: 'rgba(244, 67, 54, 0.12)', texto: Colors.error },
  anulada: { fondo: Colors.surfaceGray, texto: Colors.textSecondary },
};

const ChipSolicitud = ({ estado }: { estado: EstadoSolicitud }) => {
  const c = COLOR_SOLICITUD[estado] ?? COLOR_SOLICITUD.borrador;
  return <Text style={[styles.chip, { backgroundColor: c.fondo, color: c.texto }]}>{ESTADOS_SOLICITUD[estado] ?? estado}</Text>;
};

type PropsCampo = TextInputProps & { etiqueta: string };

const Campo = ({ etiqueta, ...props }: PropsCampo) => (
  <View style={styles.campo}>
    <Text style={styles.etiqueta}>{etiqueta}</Text>
    <TextInput style={styles.entrada} placeholderTextColor={Colors.textSecondary} autoComplete="off" {...props} />
  </View>
);

const Seccion = ({ titulo, icono, children }: { titulo: string; icono: keyof typeof Ionicons.glyphMap; children: React.ReactNode }) => (
  <View style={styles.seccion}>
    <View style={styles.seccionCabecera}>
      <Ionicons name={icono} size={20} color={Colors.primaryDark} />
      <Text style={styles.seccionTitulo}>{titulo}</Text>
    </View>
    {children}
  </View>
);

type PropsVer = { documento: DocumentoVerificacion; abriendo: string | null; abrir: (d: DocumentoVerificacion) => void };

const BotonVer = ({ documento, abriendo, abrir }: PropsVer) => {
  if (documento.deleted) return <Text style={styles.textoTenue}>{t('Borrado')}</Text>;
  const ocupado = abriendo === documento._id;
  return (
    <TouchableOpacity
      style={[styles.botonPequeno, abriendo !== null && styles.botonInactivo]}
      onPress={() => abrir(documento)}
      disabled={abriendo !== null}
      accessibilityRole="button"
      accessibilityLabel={t('Ver: {nombre}', { nombre: nombreDocumento(documento.kind) })}
    >
      {ocupado ? <ActivityIndicator size="small" color={Colors.text} /> : <Ionicons name="open-outline" size={16} color={Colors.text} />}
      <Text style={styles.botonPequenoTexto}>{t('Ver')}</Text>
    </TouchableOpacity>
  );
};

// Documentos de una solicitud enviada (solo para ver).
const ListaDocumentos = ({ documentos, abriendo, abrir }: { documentos: DocumentoVerificacion[] } & Omit<PropsVer, 'documento'>) => {
  if (!documentos.length) return <Text style={styles.textoTenue}>{t('Sin documentos.')}</Text>;
  return (
    <View style={styles.lista}>
      {documentos.map((d) => (
        <View key={d._id} style={styles.documento}>
          <View style={styles.documentoInfo}>
            <Text style={styles.documentoNombre}>{nombreDocumento(d.kind)}</Text>
            <Text style={styles.documentoDetalle}>{describirDocumento(d)}</Text>
          </View>
          <BotonVer documento={d} abriendo={abriendo} abrir={abrir} />
        </View>
      ))}
    </View>
  );
};

// Colegiación copiada en la solicitud al enviarla.
const DatosSolicitud = ({ s }: { s: SolicitudVerificacion }) => {
  const filas = [['Nº de colegiado', s.licenseNumber], [t('Colegio u organismo'), s.licenseBody], [t('País'), s.licenseCountry]].filter(([, v]) => v);
  if (!filas.length) return null;
  return (
    <View style={styles.datos}>
      {filas.map(([k, v]) => (
        <Text key={k} style={styles.dato}>
          <Text style={styles.datoEtiqueta}>{`${k}: `}</Text>
          {v}
        </Text>
      ))}
    </View>
  );
};

type PropsFila = {
  kind: TipoDocumento;
  nombre: string;
  opcional?: boolean;
  documento: DocumentoVerificacion | null;
  subiendo: boolean;
  ocupado: boolean;
  quitando: boolean;
  abriendo: string | null;
  abrir: (d: DocumentoVerificacion) => void;
  subir: (kind: TipoDocumento, nombre: string, hay: boolean) => void;
  quitar: (d: DocumentoVerificacion) => void;
};

// Un tipo de documento del borrador: estado, Ver, Subir/Sustituir y Quitar.
const FilaDocumento = ({ kind, nombre, opcional, documento, subiendo, ocupado, quitando, abriendo, abrir, subir, quitar }: PropsFila) => (
  <View style={styles.documento}>
    <View style={styles.documentoInfo}>
      <Text style={styles.documentoNombre}>
        {nombre}
        {opcional ? <Text style={styles.documentoDetalle}>{` ${t('(opcional)')}`}</Text> : null}
      </Text>
      <Text style={[styles.documentoDetalle, documento ? styles.documentoSubido : null]}>
        {subiendo ? t('Subiendo…') : documento ? describirDocumento(documento) : t('Sin subir')}
      </Text>
    </View>
    <View style={styles.documentoAcciones}>
      {documento ? <BotonVer documento={documento} abriendo={abriendo} abrir={abrir} /> : null}
      <TouchableOpacity
        style={[documento ? styles.botonPequeno : styles.botonPequenoPrincipal, ocupado && styles.botonInactivo]}
        onPress={() => subir(kind, nombre, Boolean(documento))}
        disabled={ocupado}
        accessibilityRole="button"
        accessibilityLabel={`${documento ? t('Sustituir') : t('Subir')}: ${nombre}`}
      >
        {subiendo ? (
          <ActivityIndicator size="small" color={documento ? Colors.text : Colors.textLight} />
        ) : (
          <Ionicons name={documento ? 'swap-horizontal' : 'cloud-upload-outline'} size={16} color={documento ? Colors.text : Colors.textLight} />
        )}
        <Text style={documento ? styles.botonPequenoTexto : styles.botonPequenoPrincipalTexto}>{documento ? t('Cambiar') : t('Subir')}</Text>
      </TouchableOpacity>
      {documento ? (
        <TouchableOpacity
          style={[styles.botonIcono, ocupado && styles.botonInactivo]}
          hitSlop={AREA_TOQUE_SM}
          onPress={() => quitar(documento)}
          disabled={ocupado}
          accessibilityRole="button"
          accessibilityLabel={t('Quitar: {nombre}', { nombre })}
        >
          {quitando ? <ActivityIndicator size="small" color={Colors.error} /> : <Ionicons name="trash-outline" size={18} color={Colors.error} />}
        </TouchableOpacity>
      ) : null}
    </View>
  </View>
);

const CajaError = ({ texto }: { texto: string | null }) =>
  texto ? (
    <View style={styles.cajaError} accessibilityRole="alert">
      <Ionicons name="alert-circle-outline" size={20} color={Colors.error} />
      <Text style={styles.error}>{texto}</Text>
    </View>
  ) : null;

const VerificationScreen = () => {
  const insets = useSafeAreaInsets();
  const { user, refreshUser } = useAuth();

  const [datos, setDatos] = useState<EstadoVerificacionCuenta | null>(null);
  const [cargando, setCargando] = useState(true);
  const [recargando, setRecargando] = useState(false);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);

  const [form, setForm] = useState<DatosColegiacion>(() => colegiacion(user));
  const [subiendo, setSubiendo] = useState<TipoDocumento | null>(null);
  const [quitando, setQuitando] = useState<string | null>(null);
  const [errorDocs, setErrorDocs] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null);
  const [abriendo, setAbriendo] = useState<string | null>(null);
  const [verHistorial, setVerHistorial] = useState(false);
  const subida = useSubidaImagen('documento', mensajeSubidaDocumento);

  const montado = useRef(true);
  useEffect(() => () => { montado.current = false; }, []);

  useEffect(() => {
    if (Platform.OS === 'android') {
      NavigationBar.setBackgroundColorAsync(Colors.background).catch(() => {});
      NavigationBar.setButtonStyleAsync('dark').catch(() => {});
    }
  }, []);

  // La colegiación también se edita en «Editar perfil»: si cambia en el perfil, se copia aquí.
  const { licenseCountry, licenseBody, licenseNumber } = user ?? {};
  useEffect(() => {
    setForm(colegiacion({ licenseCountry, licenseBody, licenseNumber }));
  }, [licenseCountry, licenseBody, licenseNumber]);

  // Estado de la verificación y, a la vez, el perfil (por si un administrador ya decidió).
  const cargar = useCallback(async () => {
    try {
      const [estado] = await Promise.all([verificacionService.estado(), refreshUser().catch(() => null)]);
      if (!montado.current) return;
      setDatos(estado);
      setErrorCarga(null);
    } catch (e) {
      if (montado.current) setErrorCarga(mensajeDeError(e, t('No se pudo cargar tu verificación.')));
    }
  }, [refreshUser]);

  useEffect(() => {
    cargar().finally(() => { if (montado.current) setCargando(false); });
  }, [cargar]);

  const recargar = async () => {
    setRecargando(true);
    await cargar();
    if (montado.current) setRecargando(false);
  };

  const actual = datos?.actual ?? null;
  const enRevision = actual?.status === 'pendiente';
  const editable = puedeEditarSolicitud(datos);
  const estado = estadoVerificacion(
    datos ? { isActive: datos.isActive, verificationStatus: datos.verificationStatus, titleMedicineImage: user?.titleMedicineImage } : user,
  );
  const icono = ICONO_ESTADO[estado];
  const nota = (datos?.verificationNote ?? user?.verificationNote ?? '').trim();
  const docsOcupado = subiendo !== null || quitando !== null || subida.ocupado || enviando;
  const conActual = (solicitud: SolicitudVerificacion) => setDatos((d) => (d ? { ...d, actual: solicitud } : d));

  const cambiar = (campo: keyof DatosColegiacion) => (valor: string) => {
    setErrorEnvio(null);
    setForm((f) => ({ ...f, [campo]: valor }));
  };

  // Abre el documento con un enlace temporal (caduca en minutos: no se guarda).
  const abrir = async (d: DocumentoVerificacion) => {
    if (abriendo) return;
    setAbriendo(d._id);
    try {
      const { url } = await verificacionService.enlaceDocumento(d._id);
      try {
        await WebBrowser.openBrowserAsync(url);
      } catch {
        await Linking.openURL(url);
      }
    } catch (e) {
      Alert.alert(t('No se pudo abrir el documento'), mensajeEnlace(e));
    } finally {
      if (montado.current) setAbriendo(null);
    }
  };

  const subir = async (kind: TipoDocumento, nombre: string, hay: boolean) => {
    if (docsOcupado) return;
    setErrorDocs(null);
    setErrorEnvio(null);
    subida.limpiarError();
    const origen = await preguntarOrigenDocumento(`${hay ? t('Cambiar') : t('Subir')}: ${nombre}`);
    if (!origen) return;
    let archivo: ArchivoLocal | null;
    if (origen === 'pdf') {
      try {
        archivo = await elegirPdf();
      } catch (e) {
        setErrorDocs(e instanceof Error && e.message ? e.message : t('No se pudo abrir el archivo. Inténtalo de nuevo.'));
        return;
      }
    } else {
      archivo = await subida.seleccionar(origen);
    }
    if (!archivo || !montado.current) return;
    setSubiendo(kind);
    try {
      const solicitud = await subida.subir(archivo, (a, opciones) => verificacionService.subirDocumento(kind, a, opciones));
      if (solicitud && montado.current) conActual(solicitud);
    } finally {
      if (montado.current) setSubiendo(null);
    }
  };

  const quitar = (d: DocumentoVerificacion) => {
    if (docsOcupado) return;
    Alert.alert(t('Quitar documento'), t('¿Quitar «{nombre}» de tu solicitud?', { nombre: nombreDocumento(d.kind) }), [
      { text: t('Cancelar'), style: 'cancel' },
      {
        text: t('Quitar'),
        style: 'destructive',
        onPress: async () => {
          setErrorDocs(null);
          setQuitando(d._id);
          try {
            conActual(await verificacionService.quitarDocumento(d._id));
          } catch (e) {
            if (montado.current) setErrorDocs(mensajeDeError(e, t('No se pudo quitar el documento. Inténtalo de nuevo.')));
          } finally {
            if (montado.current) setQuitando(null);
          }
        },
      },
    ]);
  };

  const enviar = async () => {
    if (enviando || docsOcupado) return;
    const fallo = faltaParaEnviar(actual, form);
    if (fallo) {
      setErrorEnvio(fallo);
      return;
    }
    setEnviando(true);
    setErrorEnvio(null);
    try {
      const solicitud = await verificacionService.enviar(colegiacion(form));
      if (!montado.current) return;
      setDatos((d) => (d ? { ...d, actual: solicitud, verificationStatus: 'pendiente', verificationNote: '' } : d));
      // Estado de la cuenta y colegiación guardada en el perfil.
      await refreshUser().catch(() => null);
      Alert.alert(t('Solicitud enviada'), t('Un administrador revisará tus documentos. Te avisaremos por correo cuando se revise.'));
    } catch (e) {
      if (montado.current) setErrorEnvio(mensajeDeError(e, t('No se pudo enviar la solicitud. Inténtalo de nuevo.')));
    } finally {
      if (montado.current) setEnviando(false);
    }
  };

  const historial = datos?.historial ?? [];

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />

      <View style={styles.header}>
        <TouchableOpacity style={styles.headerBoton} onPress={() => router.back()} accessibilityRole="button" accessibilityLabel={t('Volver')}>
          <Ionicons name="arrow-back" size={24} color={Colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{t('Verificación')}</Text>
        <View style={styles.headerHueco} />
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          style={styles.flex}
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={recargando} onRefresh={recargar} tintColor={Colors.primary} colors={[Colors.primary]} />}
        >
          <View style={styles.estado}>
            <View style={styles.estadoFila}>
              <Ionicons name={icono.icono} size={26} color={icono.color} />
              <Text style={[styles.estadoTexto, { color: icono.color }]}>{TEXTO_VERIFICACION[estado]}</Text>
            </View>
            {estado === 'rechazado' && nota ? <Text style={styles.motivo}>{t('Motivo: {nota}', { nota })}</Text> : null}
            <Text style={styles.textoTenue}>
              {estado === 'verificado'
                ? t('Ya puedes publicar alojamientos y solicitar estancias.')
                : t('Sin la colegiación verificada no puedes publicar alojamientos ni solicitar estancias. Un administrador revisará tus documentos: son privados, solo los ves tú y quien revisa tu verificación, y no aparecen en tu perfil.')}
            </Text>
          </View>

          {cargando && !datos ? (
            <View style={styles.cargando}>
              <ActivityIndicator color={Colors.primaryDark} />
              <Text style={styles.textoTenue}>{t('Cargando tu verificación…')}</Text>
            </View>
          ) : null}

          {errorCarga && !datos ? (
            <View style={styles.seccion}>
              <CajaError texto={errorCarga} />
              <TouchableOpacity style={styles.botonSecundario} onPress={() => { setCargando(true); cargar().finally(() => setCargando(false)); }} accessibilityRole="button">
                <Text style={styles.botonSecundarioTexto}>{t('Reintentar')}</Text>
              </TouchableOpacity>
            </View>
          ) : null}

          {enRevision && actual ? (
            <Seccion titulo={t('Solicitud en revisión')} icono="time-outline">
              <Text style={styles.textoTenue}>
                {t('Enviada el {fecha}. Te avisaremos por correo cuando se revise.', { fecha: fechaHora(actual.submittedAt) })}
              </Text>
              <DatosSolicitud s={actual} />
              <ListaDocumentos documentos={actual.documents} abriendo={abriendo} abrir={abrir} />
            </Seccion>
          ) : null}

          {editable ? (
            <>
              <Seccion titulo={t('Documentos')} icono="document-text-outline">
                <Text style={styles.textoTenue}>
                  {estado === 'rechazado' ? `${t('Puedes enviar una nueva solicitud.')} ` : ''}
                  {t('Sube tu título de Medicina o tu certificado de colegiación (al menos uno); el documento de identidad es opcional. Foto o PDF, hasta 10 MB cada uno. Comprueba que se lee bien antes de enviarlo.')}
                </Text>
                <View style={styles.lista}>
                  {DOCUMENTOS.map((tipo) => {
                    const d = documentoDe(actual, tipo.kind);
                    return (
                      <FilaDocumento
                        key={tipo.kind}
                        kind={tipo.kind}
                        nombre={tipo.nombre}
                        opcional={tipo.opcional}
                        documento={d}
                        subiendo={subiendo === tipo.kind}
                        ocupado={docsOcupado}
                        quitando={Boolean(d) && quitando === d?._id}
                        abriendo={abriendo}
                        abrir={abrir}
                        subir={subir}
                        quitar={quitar}
                      />
                    );
                  })}
                </View>
                <ProgresoSubida {...subida} que={t('documento')} />
                <CajaError texto={errorDocs} />
              </Seccion>

              <Seccion titulo={t('Colegiación')} icono="shield-outline">
                <Campo etiqueta={t('Nº de colegiado')} value={form.licenseNumber} onChangeText={cambiar('licenseNumber')} maxLength={LIMITES_PERFIL.licenseNumber} />
                <Campo
                  etiqueta={t('Colegio u organismo')}
                  value={form.licenseBody}
                  onChangeText={cambiar('licenseBody')}
                  maxLength={LIMITES_PERFIL.licenseBody}
                  placeholder={t('Ej.: Colegio de Médicos de Madrid')}
                />
                <Campo etiqueta={t('País (opcional)')} value={form.licenseCountry} onChangeText={cambiar('licenseCountry')} maxLength={LIMITES_PERFIL.licenseCountry} />
                <Text style={styles.ayuda}>{t('Se guardan también en tu perfil (privado: no lo ven otros médicos).')}</Text>
              </Seccion>

              <CajaError texto={errorEnvio} />
              <TouchableOpacity
                style={[styles.botonPrincipal, (enviando || docsOcupado) && styles.botonInactivo]}
                onPress={enviar}
                disabled={enviando || docsOcupado}
                accessibilityRole="button"
              >
                {enviando ? <ActivityIndicator color={Colors.textLight} /> : <Text style={styles.botonPrincipalTexto}>{t('Enviar a revisión')}</Text>}
              </TouchableOpacity>
            </>
          ) : null}

          {historial.length > 0 ? (
            <View style={styles.seccion}>
              <TouchableOpacity
                style={styles.seccionCabecera}
                onPress={() => setVerHistorial((v) => !v)}
                accessibilityRole="button"
                accessibilityState={{ expanded: verHistorial }}
              >
                <Ionicons name="list-outline" size={20} color={Colors.primaryDark} />
                <Text style={[styles.seccionTitulo, styles.flex]}>{t('Solicitudes anteriores ({n})', { n: historial.length })}</Text>
                <Ionicons name={verHistorial ? 'chevron-up' : 'chevron-down'} size={20} color={Colors.textSecondary} />
              </TouchableOpacity>
              {verHistorial
                ? historial.map((s) => (
                  <View key={s._id} style={styles.historialItem}>
                    <View style={styles.historialCabecera}>
                      <ChipSolicitud estado={s.status} />
                      <Text style={styles.documentoDetalle}>
                        {s.submittedAt ? t('Enviada el {fecha}', { fecha: fechaHora(s.submittedAt) }) : t('Creada el {fecha}', { fecha: fechaHora(s.createdAt) })}
                      </Text>
                    </View>
                    {s.reviewedAt ? <Text style={styles.documentoDetalle}>{t('Revisada el {fecha}', { fecha: fechaHora(s.reviewedAt) })}</Text> : null}
                    {s.note ? <Text style={styles.motivo}>{`${s.status === 'rechazado' ? t('Motivo') : t('Nota')}: ${s.note}`}</Text> : null}
                    <DatosSolicitud s={s} />
                    <ListaDocumentos documentos={s.documents} abriendo={abriendo} abrir={abrir} />
                  </View>
                ))
                : null}
            </View>
          ) : null}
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
  headerHueco: {
    width: 44,
  },
  headerTitle: {
    color: Colors.text,
    fontSize: 18,
    fontWeight: '700',
  },
  content: {
    padding: 16,
  },
  estado: {
    gap: 10,
    marginBottom: 16,
  },
  estadoFila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  estadoTexto: {
    flex: 1,
    fontSize: 18,
    fontWeight: '700',
  },
  motivo: {
    color: Colors.error,
    fontSize: 14,
    lineHeight: 20,
  },
  textoTenue: {
    color: Colors.textSecondary,
    fontSize: 14,
    lineHeight: 20,
  },
  cargando: {
    alignItems: 'center',
    gap: 8,
    paddingVertical: 24,
  },
  seccion: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: Colors.divider,
    gap: 12,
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
  lista: {
    gap: 10,
  },
  documento: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  documentoInfo: {
    flex: 1,
    minWidth: 140,
    gap: 2,
  },
  documentoNombre: {
    color: Colors.text,
    fontSize: 15,
    fontWeight: '600',
  },
  documentoDetalle: {
    color: Colors.textSecondary,
    fontSize: 13,
    fontWeight: '400',
  },
  documentoSubido: {
    color: Colors.primaryDark,
  },
  documentoAcciones: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  botonPequeno: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: Medidas.altoControlSm,
    paddingHorizontal: 12,
    borderRadius: Medidas.altoControlSm / 2,
    backgroundColor: Colors.surfaceGray,
  },
  botonPequenoTexto: {
    color: Colors.text,
    fontSize: 14,
    fontWeight: '600',
  },
  botonPequenoPrincipal: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: Medidas.altoControlSm,
    paddingHorizontal: 12,
    borderRadius: Medidas.altoControlSm / 2,
    backgroundColor: Colors.primaryDark,
  },
  botonPequenoPrincipalTexto: {
    color: Colors.textLight,
    fontSize: 14,
    fontWeight: '600',
  },
  botonIcono: {
    width: Medidas.botonIconoSm,
    height: Medidas.botonIconoSm,
    borderRadius: Medidas.botonIconoSm / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(244, 67, 54, 0.08)',
  },
  datos: {
    gap: 2,
  },
  dato: {
    color: Colors.text,
    fontSize: 14,
    lineHeight: 20,
  },
  datoEtiqueta: {
    color: Colors.textSecondary,
  },
  campo: {
    gap: 6,
  },
  etiqueta: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.text,
  },
  entrada: {
    minHeight: Medidas.altoControl,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.divider,
    backgroundColor: Colors.background,
    paddingHorizontal: 12,
    fontSize: 16,
    color: Colors.text,
  },
  ayuda: {
    fontSize: 12,
    color: Colors.textSecondary,
    lineHeight: 17,
  },
  chip: {
    fontSize: 12,
    fontWeight: '700',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    overflow: 'hidden',
  },
  historialItem: {
    gap: 8,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.divider,
  },
  historialCabecera: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  botonPrincipal: {
    height: Medidas.altoControl,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primaryDark,
    marginBottom: 16,
  },
  botonPrincipalTexto: {
    color: Colors.textLight,
    fontSize: 16,
    fontWeight: '600',
  },
  botonSecundario: {
    alignSelf: 'flex-start',
    height: Medidas.altoControlSm,
    paddingHorizontal: 16,
    borderRadius: Medidas.altoControlSm / 2,
    justifyContent: 'center',
    backgroundColor: Colors.surfaceGray,
  },
  botonSecundarioTexto: {
    color: Colors.text,
    fontSize: 14,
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

export default VerificationScreen;
