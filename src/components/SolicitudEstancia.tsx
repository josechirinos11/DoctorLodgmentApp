import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Colors from '../constants/Colors';
import { AREA_TOQUE_SM, Medidas } from '../constants/Medidas';
import { useAuth } from '../context/AuthContext';
import { t, tn } from '../i18n';
import { mensajeDeError } from '../services/errores';
import { estanciasService } from '../services/estancias';
import type { Estancia, Evento, MotivoEstancia } from '../types';
import {
  type ContextoFechas,
  datosSolicitud,
  type FechasEstancia,
  FORM_SOLICITUD_INICIAL,
  type FormSolicitud,
  MAX_MENSAJE_SOLICITUD,
  mensajeErrorSolicitud,
  MOTIVOS,
  recargasTrasError,
  resumenFechas,
  TEXTO_MOTIVO,
  validarFechas,
  validarSolicitud,
} from '../utils/alojamiento';
import { avisoFechasEvento, mensajeErrorSolicitudEvento, motivoDeEvento, textoFechasEvento } from '../utils/eventos';
import AvisoEmail from './AvisoEmail';
import CalendarioDisponibilidad from './CalendarioDisponibilidad';

// Formulario para solicitar una estancia (F3.08), como «Solicitar estancia» del detalle de la web
// (Alojamiento.jsx tras F2.08): fechas en el calendario de disponibilidad (comparte las fechas con
// el del detalle), huéspedes, motivo y mensaje para el anfitrión. Se valida en local con los
// mismos criterios que la web (validarSolicitud) y los errores de la API se muestran aquí:
//   409 FECHAS_NO_DISPONIBLES → alFechasOcupadas() (recargar el calendario),
//   400 ESTANCIA_CORTA/LARGA o 404 → alAnuncioCambiado() (recargar el detalle),
//   403 NO_VERIFICADO / EMAIL_NO_VERIFICADO → refreshUser() (aparece el aviso que corresponda).
// Si se envía, alEnviada(estancia): la pantalla cierra y lleva a «Mis estancias» (F3.09).
// Con `evento` (F4.10, se llega desde «Alojamientos cerca» de un evento) la solicitud se envía
// vinculada a él (POST /stays { event }), el motivo empieza según su tipo y antes de enviar se
// comprueba que las fechas tengan algún día en común con el evento (como la API).

type Props = {
  visible: boolean;
  alCerrar: () => void;
  alojamiento: { _id: string; title?: string; maxGuests?: number };
  hoy: string;
  contexto: ContextoFechas;
  // Calendario del detalle: null mientras carga.
  noDisponibles: ReadonlySet<string> | null;
  errorCalendario: string | null;
  reintentarCalendario: () => void;
  fechas: FechasEstancia;
  setFechas: (fechas: FechasEstancia) => void;
  alFechasOcupadas: () => void;
  alAnuncioCambiado: () => void;
  alEnviada: (estancia: Estancia) => void;
  evento?: Pick<Evento, '_id' | 'title' | 'type' | 'startDate' | 'endDate'> | null;
};

const Apartado = ({ titulo, children }: { titulo: string; children: React.ReactNode }) => (
  <View style={styles.apartado}>
    <Text style={styles.apartadoTitulo} accessibilityRole="header">{titulo}</Text>
    {children}
  </View>
);

const Huespedes = ({ valor, maximo, cambiar }: { valor: number; maximo: number; cambiar: (n: number) => void }) => (
  <View style={styles.contador}>
    <TouchableOpacity
      style={[styles.contadorBoton, valor <= 1 && styles.inactivo]}
      disabled={valor <= 1}
      onPress={() => cambiar(valor - 1)}
      accessibilityRole="button"
      accessibilityLabel={t('Un huésped menos')}
    >
      <Ionicons name="remove" size={22} color={Colors.primaryDark} />
    </TouchableOpacity>
    <Text style={styles.contadorValor} accessibilityLiveRegion="polite">{tn(valor, '1 huésped', '{n} huéspedes')}</Text>
    <TouchableOpacity
      style={[styles.contadorBoton, valor >= maximo && styles.inactivo]}
      disabled={valor >= maximo}
      onPress={() => cambiar(valor + 1)}
      accessibilityRole="button"
      accessibilityLabel={t('Un huésped más')}
    >
      <Ionicons name="add" size={22} color={Colors.primaryDark} />
    </TouchableOpacity>
  </View>
);

const Motivos = ({ valor, cambiar }: { valor: MotivoEstancia; cambiar: (m: MotivoEstancia) => void }) => (
  <View style={styles.chips} accessibilityRole="radiogroup">
    {MOTIVOS.map((m) => (
      <TouchableOpacity
        key={m}
        style={[styles.chip, m === valor && styles.chipActivo]}
        hitSlop={AREA_TOQUE_SM}
        onPress={() => cambiar(m)}
        accessibilityRole="radio"
        accessibilityState={{ checked: m === valor }}
      >
        <Text style={[styles.chipTexto, m === valor && styles.chipTextoActivo]}>{TEXTO_MOTIVO[m]}</Text>
      </TouchableOpacity>
    ))}
  </View>
);

const SolicitudEstancia = ({
  visible,
  alCerrar,
  alojamiento: a,
  hoy,
  contexto,
  noDisponibles,
  errorCalendario,
  reintentarCalendario,
  fechas,
  setFechas,
  alFechasOcupadas,
  alAnuncioCambiado,
  alEnviada,
  evento = null,
}: Props) => {
  const { refreshUser } = useAuth();
  const [form, setForm] = useState<FormSolicitud>(() => (evento ? { ...FORM_SOLICITUD_INICIAL, reason: motivoDeEvento(evento) } : FORM_SOLICITUD_INICIAL));
  // El evento llega después de montar (se carga aparte): el motivo se ajusta a su tipo.
  const eventoId = evento?._id;
  const eventoTipo = evento?.type;
  useEffect(() => {
    if (eventoId) setForm((f) => ({ ...f, reason: motivoDeEvento({ type: eventoTipo ?? 'congreso' }) }));
  }, [eventoId, eventoTipo]);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const maxGuests = Math.max(1, a.maxGuests ?? 1);
  const contextoCompleto = { ...contexto, noDisponibles };
  const avisoFechas = fechas.checkIn && fechas.checkOut ? validarFechas(fechas, contextoCompleto) : null;
  const resumen = resumenFechas(fechas);

  const cambiar = <K extends keyof FormSolicitud>(campo: K, valor: FormSolicitud[K]) => {
    setError(null);
    setForm((f) => ({ ...f, [campo]: valor }));
  };
  const elegirFechas = (f: FechasEstancia) => {
    setError(null);
    setFechas(f);
  };

  const enviar = async () => {
    if (enviando) return;
    const fallo = validarSolicitud(fechas, form, { ...contextoCompleto, maxGuests });
    const falloEvento = fallo ? null : avisoFechasEvento(fechas, evento);
    if (fallo || falloEvento) {
      setError(fallo ?? falloEvento);
      return;
    }
    setEnviando(true);
    setError(null);
    try {
      const estancia = await estanciasService.solicitar(datosSolicitud(a._id, fechas, form, evento?._id));
      setForm(FORM_SOLICITUD_INICIAL);
      alEnviada(estancia);
    } catch (e) {
      const recargar = recargasTrasError(e);
      if (recargar.calendario) alFechasOcupadas();
      if (recargar.alojamiento) alAnuncioCambiado();
      if (recargar.perfil) refreshUser().catch(() => {});
      setError(mensajeErrorSolicitudEvento(e) ?? mensajeErrorSolicitud(e) ?? mensajeDeError(e, t('No se pudo enviar la solicitud. Inténtalo de nuevo.')));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={alCerrar}>
      <SafeAreaView style={styles.pantalla} edges={['top', 'bottom']}>
        <View style={styles.cabecera}>
          <TouchableOpacity onPress={alCerrar} style={styles.icono} accessibilityRole="button" accessibilityLabel={t('Cerrar')}>
            <Ionicons name="close" size={26} color={Colors.text} />
          </TouchableOpacity>
          <Text style={styles.titulo}>{t('Solicitar estancia')}</Text>
          <View style={styles.icono} />
        </View>

        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={styles.contenido} keyboardShouldPersistTaps="handled">
            {a.title ? <Text style={styles.alojamiento} numberOfLines={2}>{a.title}</Text> : null}
            <AvisoEmail />
            {evento ? (
              <View style={styles.evento} accessibilityRole="summary">
                <Ionicons name="calendar-outline" size={18} color={Colors.primaryDark} />
                <Text style={styles.eventoTexto}>
                  {t('Vinculada a «{evento}» ({fechas}): el anfitrión verá a qué vienes.', { evento: evento.title || t('el evento'), fechas: textoFechasEvento(evento) })}
                </Text>
              </View>
            ) : null}

            <Apartado titulo={t('Fechas')}>
              <CalendarioDisponibilidad
                hoy={hoy}
                noDisponibles={noDisponibles}
                error={errorCalendario}
                reintentar={reintentarCalendario}
                fechas={fechas}
                alElegir={elegirFechas}
                aviso={avisoFechas}
              />
            </Apartado>

            <Apartado titulo={t('Huéspedes')}>
              <Huespedes valor={form.guests} maximo={maxGuests} cambiar={(n) => cambiar('guests', n)} />
              <Text style={styles.ayuda}>{tn(maxGuests, 'Este alojamiento admite hasta 1 huésped.', 'Este alojamiento admite hasta {n} huéspedes.')}</Text>
            </Apartado>

            <Apartado titulo={t('Motivo')}>
              <Motivos valor={form.reason} cambiar={(m) => cambiar('reason', m)} />
            </Apartado>

            <Apartado titulo={t('Mensaje para el anfitrión')}>
              <TextInput
                style={styles.mensaje}
                value={form.message}
                onChangeText={(texto) => cambiar('message', texto)}
                placeholder={t('Preséntate y cuéntale a qué vienes.')}
                placeholderTextColor={Colors.accent}
                multiline
                maxLength={MAX_MENSAJE_SOLICITUD}
                textAlignVertical="top"
                accessibilityLabel={t('Mensaje para el anfitrión')}
              />
              <Text style={styles.ayuda}>{`${form.message.length}/${MAX_MENSAJE_SOLICITUD}`}</Text>
            </Apartado>
          </ScrollView>

          <View style={styles.pie}>
            {error ? <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text> : null}
            {resumen ? <Text style={styles.resumen}>{resumen}</Text> : null}
            <TouchableOpacity
              style={[styles.boton, enviando && styles.inactivo]}
              onPress={enviar}
              disabled={enviando}
              accessibilityRole="button"
              accessibilityState={{ disabled: enviando, busy: enviando }}
            >
              {enviando ? <ActivityIndicator color={Colors.textLight} /> : <Text style={styles.botonTexto}>{t('Enviar solicitud')}</Text>}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  pantalla: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  cabecera: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
  },
  icono: {
    width: Medidas.botonIcono,
    height: Medidas.botonIcono,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titulo: {
    color: Colors.text,
    fontSize: 18,
    fontWeight: '700',
  },
  contenido: {
    padding: 16,
    gap: 20,
  },
  alojamiento: {
    color: Colors.textSecondary,
    fontSize: 15,
  },
  evento: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(139, 195, 74, 0.12)',
  },
  eventoTexto: {
    flex: 1,
    color: Colors.text,
    fontSize: 14,
    lineHeight: 20,
  },
  apartado: {
    gap: 10,
  },
  apartadoTitulo: {
    color: Colors.text,
    fontSize: 17,
    fontWeight: '700',
  },
  contador: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  contadorBoton: {
    width: Medidas.botonIcono,
    height: Medidas.botonIcono,
    borderRadius: Medidas.botonIcono / 2,
    borderWidth: 1,
    borderColor: Colors.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contadorValor: {
    minWidth: 110,
    textAlign: 'center',
    color: Colors.text,
    fontSize: 16,
    fontWeight: '600',
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.divider,
    backgroundColor: Colors.surface,
    minHeight: Medidas.altoChip,
    justifyContent: 'center',
  },
  chipActivo: {
    borderColor: Colors.primaryDark,
    backgroundColor: Colors.primaryDark,
  },
  chipTexto: {
    color: Colors.text,
    fontSize: 14,
  },
  chipTextoActivo: {
    color: Colors.textLight,
    fontWeight: '700',
  },
  mensaje: {
    minHeight: 110,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.divider,
    backgroundColor: Colors.surface,
    color: Colors.text,
    fontSize: 15,
    lineHeight: 21,
  },
  ayuda: {
    color: Colors.textSecondary,
    fontSize: 13,
  },
  pie: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: Colors.divider,
    backgroundColor: Colors.background,
  },
  error: {
    color: Colors.error,
    fontSize: 14,
    lineHeight: 20,
  },
  resumen: {
    color: Colors.text,
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
  boton: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: Medidas.altoControl,
    borderRadius: Medidas.altoControl / 2,
    backgroundColor: Colors.primaryDark,
  },
  botonTexto: {
    color: Colors.textLight,
    fontSize: 16,
    fontWeight: '700',
  },
  inactivo: {
    opacity: 0.45,
  },
});

export default SolicitudEstancia;
