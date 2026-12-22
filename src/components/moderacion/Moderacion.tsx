import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, type StyleProp, StyleSheet, Switch, Text,
  TextInput, TouchableOpacity, View, type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Colors from '../../constants/Colors';
import { AREA_TOQUE_SM, Medidas } from '../../constants/Medidas';
import { useAuth } from '../../context/AuthContext';
import { avisarBloqueo, moderacionService } from '../../services/moderacion';
import { t } from '../../i18n';
import type { TipoObjetivoDenuncia } from '../../types';
import {
  confirmacionDenuncia, datosDenuncia, EFECTOS_BLOQUEO, idDe, mensajeErrorBloqueo, mensajeErrorDenuncia, opcionesDenuncia,
  etiquetaMasOpciones, type OpcionesDenuncia, puedeBloquear, puedeDenunciar, tituloDenuncia, validarDenuncia,
} from '../../utils/moderacion';
import { nombreCompleto } from '../../utils/perfil';

// Bloquear y denunciar (F7.09, como `componentes/moderacion.jsx` de la web F7.06). Es el ÚNICO
// componente que usan las pantallas:
// - <MenuModeracion tipo id responsable [conBloquear] [bloqueado] [alBloquear] />: botón «…» que abre una
//   hoja de acciones con «Denunciar …» (y «Bloquear a …» si conBloquear). No sale en lo propio ni a los
//   administradores (la API los rechaza).
// - useModeracion(): lo mismo sin botón, para abrir la hoja desde otro gesto (pulsación larga en un
//   mensaje del chat): `abrir(objetivo)` devuelve false si no hay nada que ofrecer; pintar `elementos`.
// - <BloqueadoPorMi nombre usuarioId alDesbloquear />: aviso del perfil/chat de alguien a quien he bloqueado.
// Todo va en un único Modal (hoja inferior que cambia de contenido): encadenar dos Modal seguidos falla en iOS.
// Al bloquear (desde el menú o con «Bloquear también») se avisa a las listas montadas con
// `avisarBloqueo` (quitan lo suyo al momento) y a la pantalla con `alBloquear(idUsuario)`, ya cerrada la hoja.

type Responsable = { _id?: unknown; name?: string; lastName?: string; role?: unknown } | string | null | undefined;

export type ObjetivoModeracion = {
  tipo: TipoObjetivoDenuncia;
  id: string;
  // Usuario (o su id) que lo publicó; null en los eventos importados.
  responsable: Responsable;
  nombreResponsable?: string;
  // Añade «Bloquear a …» al menú (perfil y chat).
  conBloquear?: boolean;
  // Ya lo he bloqueado: sin «Bloquear» ni «Bloquear también».
  bloqueado?: boolean;
  alBloquear?: (usuarioId: string) => void;
};

type Vista = 'menu' | 'denunciar' | 'bloquear';
type Opcion = { texto: string; icono: keyof typeof Ionicons.glyphMap; peligro?: boolean; alElegir: () => void };

const nombreDe = (o: ObjetivoModeracion) =>
  o.nombreResponsable ?? (o.responsable && typeof o.responsable === 'object' ? nombreCompleto(o.responsable) : '');

export function useModeracion() {
  const { user } = useAuth();
  const [objetivo, setObjetivo] = useState<ObjetivoModeracion | null>(null);
  const [vista, setVista] = useState<Vista | null>(null);

  const bloqueable = useCallback(
    (o: ObjetivoModeracion) => puedeBloquear(user, o.responsable) && !o.bloqueado,
    [user],
  );
  const opcionesDe = useCallback((o: ObjetivoModeracion): Opcion[] => {
    const lista: Opcion[] = [];
    const nombre = nombreDe(o);
    if (o.conBloquear && bloqueable(o)) {
      lista.push({ texto: t('Bloquear a {nombre}', { nombre: nombre || t('este usuario') }), icono: 'ban-outline', alElegir: () => setVista('bloquear') });
    }
    if (puedeDenunciar(user, o.responsable)) {
      lista.push({ texto: tituloDenuncia(o.tipo), icono: 'flag-outline', peligro: true, alElegir: () => setVista('denunciar') });
    }
    return lista;
  }, [user, bloqueable]);

  const disponible = useCallback((o: ObjetivoModeracion) => opcionesDe(o).length > 0, [opcionesDe]);
  const abrir = useCallback((o: ObjetivoModeracion) => {
    if (!opcionesDe(o).length) return false;
    setObjetivo(o);
    setVista('menu');
    return true;
  }, [opcionesDe]);

  const cerrar = useCallback(() => setVista(null), []);
  // Tras bloquear: primero se cierra la hoja (la pantalla puede quitar o desmontar lo denunciado).
  const tras = useCallback((bloqueo: boolean) => {
    const o = objetivo;
    setVista(null);
    if (!bloqueo || !o) return;
    const id = idDe(o.responsable);
    avisarBloqueo(id);
    o.alBloquear?.(id);
  }, [objetivo]);

  const elementos = (
    <HojaModeracion
      vista={vista}
      objetivo={objetivo}
      opciones={objetivo ? opcionesDe(objetivo) : []}
      bloqueoPosible={objetivo ? bloqueable(objetivo) : false}
      cerrar={cerrar}
      tras={tras}
    />
  );
  return { abrir, disponible, elementos };
}

export function MenuModeracion({ etiqueta, estilo, tamano = 22, color = Colors.textSecondary, ...objetivo }: ObjetivoModeracion & {
  etiqueta?: string;
  estilo?: StyleProp<ViewStyle>;
  tamano?: number;
  color?: string;
}) {
  const { abrir, disponible, elementos } = useModeracion();
  if (!disponible(objetivo)) return null;
  return (
    <>
      <TouchableOpacity
        style={[styles.botonMenu, estilo]}
        hitSlop={AREA_TOQUE_SM}
        onPress={() => abrir(objetivo)}
        accessibilityRole="button"
        accessibilityLabel={etiqueta ?? etiquetaMasOpciones(objetivo.tipo)}
      >
        <Ionicons name="ellipsis-horizontal" size={tamano} color={color} />
      </TouchableOpacity>
      {elementos}
    </>
  );
}

// ── Hoja (un solo Modal) ──────────────────────────────────────────────────────────────────────
function HojaModeracion({ vista, objetivo, opciones, bloqueoPosible, cerrar, tras }: {
  vista: Vista | null;
  objetivo: ObjetivoModeracion | null;
  opciones: Opcion[];
  bloqueoPosible: boolean;
  cerrar: () => void;
  tras: (bloqueo: boolean) => void;
}) {
  const insets = useSafeAreaInsets();
  // Mientras se envía no se cierra con «atrás» ni tocando fuera; la confirmación de la denuncia avisa
  // de si se bloqueó al cerrarla.
  const [ocupado, setOcupado] = useState(false);
  const [bloqueoAlCerrar, setBloqueoAlCerrar] = useState(false);
  useEffect(() => {
    if (vista === null) {
      setOcupado(false);
      setBloqueoAlCerrar(false);
    }
  }, [vista]);
  const salir = () => {
    if (ocupado) return;
    if (bloqueoAlCerrar) tras(true);
    else cerrar();
  };
  if (!objetivo) return null;
  const nombre = nombreDe(objetivo);
  return (
    <Modal visible={vista !== null} transparent animationType="fade" onRequestClose={salir} statusBarTranslucent>
      <KeyboardAvoidingView style={styles.fondo} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={StyleSheet.absoluteFill} onPress={salir} accessibilityRole="button" accessibilityLabel={t('Cerrar')} />
        <View style={[styles.hoja, vista !== 'menu' && styles.hojaAlta, { paddingBottom: insets.bottom + 12 }]}>
          <View style={styles.asa} />
          {vista === 'menu' ? (
            <View accessibilityRole="menu">
              {opciones.map((o) => (
                <TouchableOpacity key={o.texto} style={styles.opcion} onPress={o.alElegir} accessibilityRole="menuitem">
                  <Ionicons name={o.icono} size={22} color={o.peligro ? Colors.error : Colors.text} />
                  <Text style={[styles.opcionTexto, o.peligro && styles.peligro]}>{o.texto}</Text>
                </TouchableOpacity>
              ))}
              <TouchableOpacity style={[styles.opcion, styles.cancelar]} onPress={cerrar} accessibilityRole="button">
                <Text style={styles.cancelarTexto}>{t('Cancelar')}</Text>
              </TouchableOpacity>
            </View>
          ) : vista === 'denunciar' ? (
            <FormularioDenuncia
              objetivo={objetivo}
              nombre={nombre}
              bloqueoPosible={bloqueoPosible}
              setOcupado={setOcupado}
              alEnviada={(blocked) => setBloqueoAlCerrar(blocked)}
              cerrar={salir}
            />
          ) : vista === 'bloquear' ? (
            <ConfirmarBloqueo usuarioId={idDe(objetivo.responsable)} nombre={nombre} setOcupado={setOcupado} alBloquear={() => tras(true)} cerrar={cerrar} />
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// Opciones de GET /reports/options (una vez por sesión de la app; si falla, las de por defecto).
let opcionesGuardadas: OpcionesDenuncia | null = null;
function useOpcionesDenuncia() {
  const [opciones, setOpciones] = useState<OpcionesDenuncia>(() => opcionesGuardadas ?? opcionesDenuncia(null));
  useEffect(() => {
    if (opcionesGuardadas) return undefined;
    const control = new AbortController();
    moderacionService.opcionesDenuncia(control.signal).then(
      (r) => {
        opcionesGuardadas = opcionesDenuncia(r);
        setOpciones(opcionesGuardadas);
      },
      () => {},
    );
    return () => control.abort();
  }, []);
  return opciones;
}

function FormularioDenuncia({ objetivo, nombre, bloqueoPosible, setOcupado, alEnviada, cerrar }: {
  objetivo: ObjetivoModeracion;
  nombre: string;
  bloqueoPosible: boolean;
  setOcupado: (v: boolean) => void;
  alEnviada: (blocked: boolean) => void;
  cerrar: () => void;
}) {
  const opciones = useOpcionesDenuncia();
  const [reason, setReason] = useState<string | null>(null);
  const [comment, setComment] = useState('');
  const [block, setBlock] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hecho, setHecho] = useState<{ titulo: string; texto: string } | null>(null);

  const enviar = async () => {
    if (enviando) return;
    const fallo = validarDenuncia({ reason, comment }, opciones);
    if (fallo) {
      setError(fallo);
      return;
    }
    setEnviando(true);
    setOcupado(true);
    setError(null);
    try {
      const r = await moderacionService.denunciar(datosDenuncia(objetivo.tipo, objetivo.id, { reason, comment, block: block && bloqueoPosible }));
      setHecho({ titulo: t('Denuncia enviada'), texto: confirmacionDenuncia(r, nombre) });
      alEnviada(Boolean(r.blocked));
    } catch (e) {
      // 409: ya la denunció y sigue abierta → se le da las gracias igual (sin formulario).
      if ((e as { code?: string } | null)?.code === 'DENUNCIA_DUPLICADA') setHecho({ titulo: t('Ya lo habías denunciado'), texto: mensajeErrorDenuncia(e) });
      else setError(mensajeErrorDenuncia(e));
    } finally {
      setEnviando(false);
      setOcupado(false);
    }
  };

  const titulo = tituloDenuncia(objetivo.tipo);
  if (hecho) {
    return (
      <View style={styles.contenido}>
        <View style={styles.hechoIcono}><Ionicons name="checkmark-circle" size={48} color={Colors.primaryDark} /></View>
        <Text style={styles.titulo} accessibilityRole="header">{hecho.titulo}</Text>
        <Text style={styles.texto} accessibilityLiveRegion="polite">{hecho.texto}</Text>
        <TouchableOpacity style={styles.botonPrincipal} onPress={cerrar} accessibilityRole="button">
          <Text style={styles.botonPrincipalTexto}>{t('Cerrar')}</Text>
        </TouchableOpacity>
      </View>
    );
  }
  const largo = comment.trim().length;
  return (
    <>
      <View style={styles.cabecera}>
        <Text style={[styles.titulo, styles.flex]} accessibilityRole="header">{titulo}</Text>
        <TouchableOpacity onPress={cerrar} disabled={enviando} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('Cerrar')}>
          <Ionicons name="close" size={26} color={Colors.text} />
        </TouchableOpacity>
      </View>
      <ScrollView contentContainerStyle={styles.contenido} keyboardShouldPersistTaps="handled">
        <Text style={styles.tenue}>{t('Nadie más sabrá que lo has denunciado. El equipo de DoctorLodgment lo revisará.')}</Text>
        <Text style={styles.subtitulo}>{t('Motivo')}</Text>
        <View accessibilityRole="radiogroup">
          {opciones.motivos.map((m) => {
            const elegido = reason === m.code;
            return (
              <TouchableOpacity
                key={m.code}
                style={[styles.motivo, elegido && styles.motivoElegido]}
                onPress={() => { setReason(m.code); setError(null); }}
                disabled={enviando}
                accessibilityRole="radio"
                accessibilityState={{ checked: elegido, disabled: enviando }}
                accessibilityLabel={m.ayuda ? `${m.texto}. ${m.ayuda}` : m.texto}
              >
                <Ionicons name={elegido ? 'radio-button-on' : 'radio-button-off'} size={22} color={elegido ? Colors.primaryDark : Colors.accent} />
                <View style={styles.flex}>
                  <Text style={styles.motivoTexto}>{m.texto}</Text>
                  {m.ayuda ? <Text style={styles.pequeno}>{m.ayuda}</Text> : null}
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
        <Text style={styles.subtitulo}>{reason === 'otro' ? t('Comentario') : t('Comentario (opcional)')}</Text>
        <TextInput
          style={styles.entrada}
          value={comment}
          onChangeText={(texto) => { setComment(texto); if (error) setError(null); }}
          multiline
          maxLength={opciones.maxComentario}
          editable={!enviando}
          textAlignVertical="top"
          placeholder={reason === 'otro' ? t('Cuéntanos qué ocurre (al menos {min} caracteres)', { min: opciones.minComentarioOtro }) : t('Añade lo que nos ayude a revisarlo')}
          placeholderTextColor={Colors.textSecondary}
          accessibilityLabel={t('Comentario')}
        />
        <Text style={styles.pequeno}>{`${largo}/${opciones.maxComentario}`}</Text>
        {bloqueoPosible ? (
          <View style={styles.filaBloqueo}>
            <View style={styles.flex}>
              <Text style={styles.motivoTexto}>{t('Bloquear también a {nombre}', { nombre: nombre || t('esta persona') })}</Text>
              <Text style={styles.pequeno}>{t('Dejaréis de veros y de poder escribiros. Puedes deshacerlo en Ajustes.')}</Text>
            </View>
            <Switch
              value={block}
              onValueChange={setBlock}
              disabled={enviando}
              trackColor={{ false: Colors.surfaceGray, true: Colors.primaryLight }}
              thumbColor={block ? Colors.primaryDark : Colors.accent}
              accessibilityLabel={t('Bloquear también a {nombre}', { nombre: nombre || t('esta persona') })}
            />
          </View>
        ) : null}
        {error ? <Text style={styles.error} accessibilityRole="alert">{error}</Text> : null}
        <TouchableOpacity
          style={[styles.botonPrincipal, styles.botonPeligro, enviando && styles.inactivo]}
          onPress={enviar}
          disabled={enviando}
          accessibilityRole="button"
          accessibilityState={{ disabled: enviando, busy: enviando }}
        >
          {enviando ? <ActivityIndicator size="small" color={Colors.textLight} /> : null}
          <Text style={styles.botonPrincipalTexto}>{enviando ? t('Enviando…') : t('Enviar denuncia')}</Text>
        </TouchableOpacity>
      </ScrollView>
    </>
  );
}

function ConfirmarBloqueo({ usuarioId, nombre, setOcupado, alBloquear, cerrar }: {
  usuarioId: string;
  nombre: string;
  setOcupado: (v: boolean) => void;
  alBloquear: () => void;
  cerrar: () => void;
}) {
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bloquear = async () => {
    if (enviando) return;
    setEnviando(true);
    setOcupado(true);
    setError(null);
    try {
      await moderacionService.bloquear(usuarioId);
      setOcupado(false);
      alBloquear();
    } catch (e) {
      setError(mensajeErrorBloqueo(e));
      setOcupado(false);
      setEnviando(false);
    }
  };
  return (
    <ScrollView contentContainerStyle={styles.contenido}>
      <Text style={styles.titulo} accessibilityRole="header">{t('¿Bloquear a {nombre}?', { nombre: nombre || t('este usuario') })}</Text>
      {EFECTOS_BLOQUEO.map((efecto) => (
        <View key={efecto} style={styles.efecto}>
          <Ionicons name="remove-circle-outline" size={18} color={Colors.textSecondary} style={styles.efectoIcono} />
          <Text style={[styles.texto, styles.flex]}>{efecto}</Text>
        </View>
      ))}
      {error ? <Text style={styles.error} accessibilityRole="alert">{error}</Text> : null}
      <TouchableOpacity
        style={[styles.botonPrincipal, styles.botonPeligro, enviando && styles.inactivo]}
        onPress={bloquear}
        disabled={enviando}
        accessibilityRole="button"
        accessibilityState={{ disabled: enviando, busy: enviando }}
      >
        {enviando ? <ActivityIndicator size="small" color={Colors.textLight} /> : null}
        <Text style={styles.botonPrincipalTexto}>{enviando ? t('Bloqueando…') : t('Bloquear')}</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.botonSecundario} onPress={cerrar} disabled={enviando} accessibilityRole="button">
        <Text style={styles.botonSecundarioTexto}>{t('Cancelar')}</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

// ── Perfil o chat de alguien a quien he bloqueado ─────────────────────────────────────────────
export function BloqueadoPorMi({ usuarioId, nombre, alDesbloquear, estilo }: {
  usuarioId: string;
  nombre: string;
  alDesbloquear: () => void;
  estilo?: StyleProp<ViewStyle>;
}) {
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const desbloquear = async () => {
    if (enviando) return;
    setEnviando(true);
    setError(null);
    try {
      await moderacionService.desbloquear(usuarioId);
      alDesbloquear();
    } catch (e) {
      setError(mensajeErrorBloqueo(e));
    } finally {
      setEnviando(false);
    }
  };
  return (
    <View style={[styles.bloqueado, estilo]}>
      <Ionicons name="ban-outline" size={28} color={Colors.textSecondary} />
      <Text style={styles.titulo}>{t('Has bloqueado a {nombre}', { nombre: nombre || t('este usuario') })}</Text>
      <Text style={[styles.texto, styles.centrado]}>
        {t('No veréis vuestras publicaciones, no podréis seguiros ni escribiros. No se le ha avisado.')}
      </Text>
      {error ? <Text style={styles.error} accessibilityRole="alert">{error}</Text> : null}
      <TouchableOpacity
        style={[styles.botonSecundario, enviando && styles.inactivo]}
        onPress={desbloquear}
        disabled={enviando}
        accessibilityRole="button"
        accessibilityState={{ disabled: enviando, busy: enviando }}
      >
        {enviando ? <ActivityIndicator size="small" color={Colors.primaryDark} /> : null}
        <Text style={styles.botonSecundarioTexto}>{enviando ? t('Desbloqueando…') : t('Desbloquear')}</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  botonMenu: {
    minWidth: Medidas.botonIconoSm,
    minHeight: Medidas.botonIconoSm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fondo: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
  },
  hoja: {
    backgroundColor: Colors.background,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 8,
    paddingHorizontal: 16,
  },
  hojaAlta: {
    maxHeight: '92%',
  },
  asa: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.divider,
    marginBottom: 8,
  },
  opcion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 52,
    paddingHorizontal: 4,
  },
  opcionTexto: {
    flex: 1,
    color: Colors.text,
    fontSize: 16,
  },
  peligro: { color: Colors.error },
  cancelar: {
    justifyContent: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.divider,
    marginTop: 4,
  },
  cancelarTexto: {
    flex: 1,
    textAlign: 'center',
    color: Colors.textSecondary,
    fontSize: 16,
    fontWeight: '600',
  },
  cabecera: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 6,
  },
  contenido: {
    gap: 10,
    paddingBottom: 8,
  },
  titulo: {
    color: Colors.text,
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
  subtitulo: {
    color: Colors.text,
    fontSize: 15,
    fontWeight: '700',
    marginTop: 6,
  },
  texto: {
    color: Colors.text,
    fontSize: 15,
    lineHeight: 21,
  },
  centrado: { textAlign: 'center' },
  tenue: {
    color: Colors.textSecondary,
    fontSize: 14,
    lineHeight: 20,
  },
  pequeno: {
    color: Colors.textSecondary,
    fontSize: 12,
    lineHeight: 17,
  },
  motivo: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.divider,
    marginBottom: 6,
  },
  motivoElegido: {
    borderColor: Colors.primaryDark,
    backgroundColor: 'rgba(139, 195, 74, 0.12)',
  },
  motivoTexto: {
    color: Colors.text,
    fontSize: 15,
    fontWeight: '600',
  },
  entrada: {
    minHeight: Medidas.altoMultilinea,
    maxHeight: 160,
    borderWidth: 1,
    borderColor: Colors.divider,
    borderRadius: 12,
    padding: 12,
    color: Colors.text,
    fontSize: 15,
    backgroundColor: Colors.surface,
  },
  filaBloqueo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: Colors.surface,
  },
  error: {
    color: Colors.error,
    fontSize: 14,
    lineHeight: 20,
  },
  hechoIcono: { alignItems: 'center', paddingTop: 8 },
  efecto: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  efectoIcono: { marginTop: 2 },
  botonPrincipal: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: Medidas.altoControl,
    borderRadius: Medidas.altoControl / 2,
    backgroundColor: Colors.primaryDark,
    marginTop: 8,
  },
  botonPeligro: { backgroundColor: Colors.error },
  botonPrincipalTexto: {
    color: Colors.textLight,
    fontSize: 16,
    fontWeight: '700',
  },
  botonSecundario: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    gap: 8,
    minHeight: Medidas.altoControlSm,
    paddingHorizontal: 22,
    borderRadius: Medidas.altoControlSm / 2,
    borderWidth: 1,
    borderColor: Colors.primaryDark,
  },
  botonSecundarioTexto: {
    color: Colors.primaryDark,
    fontSize: 15,
    fontWeight: '600',
  },
  inactivo: { opacity: 0.6 },
  bloqueado: {
    alignItems: 'center',
    gap: 10,
    padding: 16,
    borderRadius: 12,
    backgroundColor: Colors.surface,
  },
});
