import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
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
import { Medidas } from '../constants/Medidas';
import { t, tn } from '../i18n';
import { referenciasService } from '../services/referencias';
import type { EstanciaConDatos, ReferenciaConAutor, RolEstancia, Subpuntuacion, UsuarioPublico } from '../types';
import { nombreCompleto } from '../utils/perfil';
import { tienePerfil } from '../utils/legal';
import { fechaCorta, TEXTO_EXPERIENCIA, textoRolAutor } from '../utils/perfilPublico';
import {
  alojamientoValorado,
  datosValoracion,
  debeRecargarValoracion,
  estadoValoracion,
  estrellasLlenas,
  FORM_VALORACION_VACIO,
  type FormValoracion,
  formatoMedia,
  type MediasAlojamiento,
  mensajeErrorValoracion,
  puedeResponder as puedeResponderA,
  RESPUESTA_MAX,
  SUBPUNTUACIONES,
  subpuntuacionesDe,
  TEXTO_MAX,
  TEXTO_MIN,
  textoDobleCiego,
  textoEnvioACiegas,
  textoEstrellas,
  validarRespuesta,
  validarValoracion,
} from '../utils/valoraciones';
import AvatarUsuario from './AvatarUsuario';
import { MenuModeracion } from './moderacion/Moderacion';

// Valoraciones (F3.10), como los componentes de la web (src/componentes/valoraciones.jsx, F3.07):
// estrellas, selector de puntuación, bloque de valoración de una estancia finalizada (doble ciego,
// plazo, la mía y la del otro), tarjeta de una valoración con «Responder» y medias. Lógica pura y
// textos en src/utils/valoraciones.ts. Los formularios van en un modal (el teclado no tapa el texto).

const CINCO = [1, 2, 3, 4, 5];
const AMARILLO = '#F5A623';

// Estrellas de solo lectura (media o puntuación); para lectores de pantalla «4,5 de 5 estrellas».
export const Estrellas = ({ valor, tamano = 16 }: { valor: number; tamano?: number }) => {
  const llenas = estrellasLlenas(valor);
  return (
    <View style={styles.estrellas} accessible accessibilityRole="image" accessibilityLabel={textoEstrellas(valor)}>
      {CINCO.map((i) => (
        <Ionicons key={i} name={i <= llenas ? 'star' : 'star-outline'} size={tamano} color={i <= llenas ? AMARILLO : Colors.accent} />
      ))}
    </View>
  );
};

// Media con estrellas en una línea («★★★★☆ 4,5 · 3 valoraciones»).
export const LineaValoracion = ({ media, texto, tamano = 14 }: { media: number; texto: string; tamano?: number }) => (
  <View style={styles.linea} accessible accessibilityLabel={t('Valoración: {estrellas}. {texto}', { estrellas: textoEstrellas(media), texto })}>
    <Ionicons name="star" size={tamano} color={AMARILLO} />
    <Text style={styles.lineaTexto}>{texto}</Text>
  </View>
);

// Selector de 1 a 5 estrellas: cada estrella es un botón de opción. `opcional` permite quitarla.
export const SelectorEstrellas = ({ etiqueta, valor, alCambiar, opcional = false, grande = false }: {
  etiqueta: string;
  valor: number;
  alCambiar: (v: number) => void;
  opcional?: boolean;
  grande?: boolean;
}) => (
  <View style={styles.selector}>
    <Text style={grande ? styles.selectorEtiquetaGrande : styles.selectorEtiqueta}>{etiqueta}</Text>
    <View style={styles.selectorFila} accessibilityRole="radiogroup" accessibilityLabel={etiqueta}>
      {CINCO.map((x) => (
        <TouchableOpacity
          key={x}
          onPress={() => alCambiar(x)}
          hitSlop={4}
          style={grande ? styles.estrellaGrande : styles.estrellaOpcion}
          accessibilityRole="radio"
          accessibilityState={{ checked: valor === x }}
          accessibilityLabel={tn(x, '1 estrella', '{n} estrellas')}
        >
          <Ionicons name={x <= valor ? 'star' : 'star-outline'} size={grande ? 34 : 26} color={x <= valor ? AMARILLO : Colors.accent} />
        </TouchableOpacity>
      ))}
      <Text style={styles.selectorValor} importantForAccessibility="no">{valor ? `${valor}/5` : ''}</Text>
      {opcional && valor > 0 ? (
        <TouchableOpacity onPress={() => alCambiar(0)} hitSlop={6} accessibilityRole="button" accessibilityLabel={t('Quitar la puntuación de {etiqueta}', { etiqueta })}>
          <Text style={styles.enlace}>{t('Quitar')}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  </View>
);

// Cabecera común de los modales de formulario.
const CabeceraModal = ({ titulo, alCerrar }: { titulo: string; alCerrar: () => void }) => (
  <View style={styles.cabecera}>
    <TouchableOpacity onPress={alCerrar} style={styles.icono} accessibilityRole="button" accessibilityLabel={t('Cerrar')}>
      <Ionicons name="close" size={26} color={Colors.text} />
    </TouchableOpacity>
    <Text style={styles.cabeceraTitulo}>{titulo}</Text>
    <View style={styles.icono} />
  </View>
);

// Formulario de valoración de una estancia (modal). El huésped puntúa además el alojamiento.
const FormularioValoracion = ({ visible, estancia, esHuesped, quien, alEnviada, alDesfasada, alCerrar }: {
  visible: boolean;
  estancia: EstanciaConDatos;
  esHuesped: boolean;
  quien: string;
  alEnviada: () => void;
  alDesfasada: () => void;
  alCerrar: () => void;
}) => {
  const [form, setForm] = useState<FormValoracion>(FORM_VALORACION_VACIO);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    if (visible) {
      setForm(FORM_VALORACION_VACIO);
      setError(null);
    }
  }, [visible]);

  const enviar = async () => {
    const fallo = validarValoracion(form);
    if (fallo) {
      setError(fallo);
      return;
    }
    setOcupado(true);
    setError(null);
    try {
      await referenciasService.crear(datosValoracion(estancia._id, form, esHuesped));
      alEnviada();
    } catch (e) {
      setError(mensajeErrorValoracion(e));
      if (debeRecargarValoracion(e)) alDesfasada();
    } finally {
      setOcupado(false);
    }
  };

  const largo = form.text.trim().length;
  const subpuntuar = (k: Subpuntuacion, v: number) => setForm((f) => ({ ...f, subratings: { ...f.subratings, [k]: v } }));

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={alCerrar}>
      <SafeAreaView style={styles.pantalla} edges={['top', 'bottom']}>
        <CabeceraModal titulo={t('Valorar la estancia')} alCerrar={alCerrar} />
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={styles.contenido} keyboardShouldPersistTaps="handled">
            <Text style={styles.tenue} numberOfLines={2}>{estancia.listing?.title || t('Alojamiento eliminado')}</Text>
            <SelectorEstrellas
              grande
              etiqueta={t('Tu puntuación para {quien} (obligatoria)', { quien })}
              valor={form.rating}
              alCambiar={(rating) => setForm((f) => ({ ...f, rating }))}
            />
            {esHuesped ? (
              <View style={styles.grupo}>
                <Text style={styles.grupoTitulo}>{t('El alojamiento (opcional)')}</Text>
                {(Object.keys(SUBPUNTUACIONES) as Subpuntuacion[]).map((k) => (
                  <SelectorEstrellas key={k} opcional etiqueta={SUBPUNTUACIONES[k]} valor={form.subratings[k] ?? 0} alCambiar={(v) => subpuntuar(k, v)} />
                ))}
              </View>
            ) : null}
            <View style={styles.grupo}>
              <Text style={styles.grupoTitulo}>{t('Tu valoración')}</Text>
              <TextInput
                style={styles.entrada}
                multiline
                maxLength={TEXTO_MAX}
                value={form.text}
                onChangeText={(text) => setForm((f) => ({ ...f, text }))}
                placeholder={esHuesped ? t('Cuenta cómo fue la estancia: el alojamiento, el trato, la zona…') : t('Cuenta cómo fue tener a este huésped.')}
                placeholderTextColor={Colors.accent}
                accessibilityLabel={t('Tu valoración')}
                textAlignVertical="top"
              />
              <Text style={styles.pequeno}>{t('{largo}/{max} · mínimo {min} caracteres', { largo, max: TEXTO_MAX, min: TEXTO_MIN })}</Text>
            </View>
            {error ? <Text style={styles.error} accessibilityRole="alert">{error}</Text> : null}
          </ScrollView>
          <View style={styles.pie}>
            <TouchableOpacity
              style={[styles.botonPrincipal, ocupado && styles.inactivo]}
              onPress={enviar}
              disabled={ocupado}
              accessibilityRole="button"
              accessibilityState={{ disabled: ocupado, busy: ocupado }}
            >
              {ocupado ? <ActivityIndicator size="small" color={Colors.textLight} /> : null}
              <Text style={styles.botonPrincipalTexto}>{ocupado ? t('Enviando…') : t('Enviar valoración')}</Text>
            </TouchableOpacity>
            <Text style={styles.pieTexto}>{textoEnvioACiegas()}</Text>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
};

// Respuesta pública del valorado (modal): una sola vez y sin edición.
const FormularioRespuesta = ({ referenciaId, visible, alResponder, alCerrar }: {
  referenciaId: string;
  visible: boolean;
  alResponder: (nueva: ReferenciaConAutor | null) => void;
  alCerrar: () => void;
}) => {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    if (visible) {
      setText('');
      setError(null);
    }
  }, [visible]);

  const enviar = async () => {
    const fallo = validarRespuesta(text);
    if (fallo) {
      setError(fallo);
      return;
    }
    setOcupado(true);
    setError(null);
    try {
      alResponder(await referenciasService.responder(referenciaId, text.trim()));
    } catch (e) {
      setError(mensajeErrorValoracion(e));
    } finally {
      setOcupado(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={alCerrar}>
      <SafeAreaView style={styles.pantalla} edges={['top', 'bottom']}>
        <CabeceraModal titulo={t('Responder')} alCerrar={alCerrar} />
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={styles.contenido} keyboardShouldPersistTaps="handled">
            <Text style={styles.grupoTitulo}>{t('Tu respuesta')}</Text>
            <Text style={styles.tenue}>{t('Es pública y solo puedes responder una vez.')}</Text>
            <TextInput
              style={styles.entrada}
              multiline
              maxLength={RESPUESTA_MAX}
              value={text}
              onChangeText={setText}
              accessibilityLabel={t('Tu respuesta')}
              textAlignVertical="top"
            />
            <Text style={styles.pequeno}>{`${text.trim().length}/${RESPUESTA_MAX}`}</Text>
            {error ? <Text style={styles.error} accessibilityRole="alert">{error}</Text> : null}
          </ScrollView>
          <View style={styles.pie}>
            <TouchableOpacity
              style={[styles.botonPrincipal, ocupado && styles.inactivo]}
              onPress={enviar}
              disabled={ocupado}
              accessibilityRole="button"
              accessibilityState={{ disabled: ocupado, busy: ocupado }}
            >
              {ocupado ? <ActivityIndicator size="small" color={Colors.textLight} /> : null}
              <Text style={styles.botonPrincipalTexto}>{ocupado ? t('Enviando…') : t('Publicar respuesta')}</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
};

type ReferenciaVisible = Pick<ReferenciaConAutor, '_id' | 'authorRole' | 'experience' | 'text' | 'rating' | 'subratings' | 'reply' | 'createdAt' | 'listing'> & {
  author: UsuarioPublico | string;
};

// Una valoración: autor (o título), estrellas (las antiguas sin puntuación, su experiencia),
// subpuntuaciones del alojamiento, alojamiento valorado, texto, respuesta y «Responder».
export const TarjetaValoracion = ({
  referencia: r, titulo, etiqueta, conAlojamiento = false, puedeResponder = false, alResponder, nombreValorado,
}: {
  referencia: ReferenciaVisible;
  // Con título (mi valoración / la del otro en la estancia) no se muestra el autor.
  titulo?: string;
  etiqueta?: { texto: string; pendiente: boolean } | null;
  conAlojamiento?: boolean;
  puedeResponder?: boolean;
  alResponder?: (nueva: ReferenciaConAutor | null) => void;
  nombreValorado?: string;
}) => {
  const [respondiendo, setRespondiendo] = useState(false);
  const autor = typeof r.author === 'object' && r.author ? r.author : null;
  const subs = subpuntuacionesDe(r);
  const aloj = conAlojamiento ? alojamientoValorado(r) : null;
  const conNota = Number.isInteger(r.rating);
  return (
    <View style={styles.tarjeta}>
      <View style={styles.tarjetaCabecera}>
        {titulo || !autor ? (
          <View style={styles.flex}>
            <Text style={styles.tarjetaTitulo}>{titulo || t('Valoración')}</Text>
            <Text style={styles.pequeno}>{fechaCorta(r.createdAt)}</Text>
          </View>
        ) : (
          <TouchableOpacity
            style={[styles.fila, styles.flex]}
            onPress={() => router.push(`/medico/${autor._id}` as never)}
            // F8.04: el autor borró su cuenta («Usuario eliminado»): sin perfil al que ir.
            disabled={!tienePerfil(autor)}
            accessibilityRole="button"
            accessibilityLabel={`${nombreCompleto(autor) || t('Médico')}, ${textoRolAutor(r.authorRole)}`}
            accessibilityHint={tienePerfil(autor) ? t('Abre su perfil') : undefined}
          >
            <AvatarUsuario usuario={autor} tamano={36} />
            <View style={styles.flex}>
              <Text style={styles.tarjetaTitulo} numberOfLines={1}>{nombreCompleto(autor) || t('Médico sin nombre')}</Text>
              <Text style={styles.pequeno}>{`${textoRolAutor(r.authorRole)} · ${fechaCorta(r.createdAt)}`}</Text>
            </View>
          </TouchableOpacity>
        )}
        {conNota ? (
          <Estrellas valor={r.rating as number} tamano={14} />
        ) : r.experience ? (
          <Text style={styles.chip}>{TEXTO_EXPERIENCIA[r.experience] ?? r.experience}</Text>
        ) : null}
        {/* F7.09: denunciar una valoración visible (no la propia ni siendo administrador). */}
        {r.author ? (
          <MenuModeracion
            tipo="reference"
            id={r._id}
            responsable={r.author}
            nombreResponsable={autor ? nombreCompleto(autor) || undefined : undefined}
            etiqueta={t('Más opciones de esta valoración')}
            tamano={20}
          />
        ) : null}
      </View>
      {etiqueta ? (
        <Text style={[styles.chip, styles.chipSuelto, etiqueta.pendiente ? styles.chipPendiente : styles.chipPublicada]}>{etiqueta.texto}</Text>
      ) : null}
      {aloj ? (
        <TouchableOpacity
          style={styles.fila}
          onPress={() => router.push(`/alojamiento/${aloj._id}` as never)}
          accessibilityRole="link"
          accessibilityLabel={t('Alojamiento valorado: {titulo}', { titulo: aloj.title })}
        >
          <Ionicons name="home-outline" size={15} color={Colors.primaryDark} />
          <Text style={[styles.enlace, styles.flexTexto]} numberOfLines={1}>{aloj.lugar ? `${aloj.title} · ${aloj.lugar}` : aloj.title}</Text>
        </TouchableOpacity>
      ) : null}
      {subs.length > 0 ? (
        <View style={styles.subs} accessibilityLabel={t('Puntuaciones del alojamiento')}>
          {subs.map((s) => (
            <View key={s.clave} style={styles.fila}>
              <Text style={styles.pequeno}>{s.texto}</Text>
              <Estrellas valor={s.valor} tamano={12} />
            </View>
          ))}
        </View>
      ) : null}
      <Text style={styles.texto}>{r.text}</Text>
      {r.reply?.text ? (
        <View style={styles.respuesta}>
          <Text style={styles.pequeno}>{`${nombreValorado ? t('Respuesta de {nombre}', { nombre: nombreValorado }) : t('Respuesta')} · ${fechaCorta(r.reply.createdAt)}`}</Text>
          <Text style={styles.texto}>{r.reply.text}</Text>
        </View>
      ) : null}
      {puedeResponder ? (
        <TouchableOpacity style={styles.botonContorno} onPress={() => setRespondiendo(true)} accessibilityRole="button">
          <Ionicons name="chatbubble-outline" size={16} color={Colors.primaryDark} />
          <Text style={styles.botonContornoTexto}>{t('Responder')}</Text>
        </TouchableOpacity>
      ) : null}
      {puedeResponder ? (
        <FormularioRespuesta
          referenciaId={r._id}
          visible={respondiendo}
          alCerrar={() => setRespondiendo(false)}
          alResponder={(nueva) => {
            setRespondiendo(false);
            alResponder?.(nueva);
          }}
        />
      ) : null}
    </View>
  );
};

// Bloque de valoración de una estancia finalizada (review de /stays): plazo y doble ciego, botón
// «Valorar», mi valoración («Pendiente de publicar» mientras siga a ciegas) y la del otro cuando ya
// es visible, con «Responder». alCambiar recarga las estancias (al valorar el segundo se publican
// las dos); alValorada (si se da) sustituye a alCambiar tras enviar la mía.
export const ValoracionEstancia = ({ estancia, rol, alCambiar, alValorada }: {
  estancia: EstanciaConDatos;
  rol: RolEstancia;
  alCambiar: () => void;
  alValorada?: () => void;
}) => {
  const [abierto, setAbierto] = useState(false);
  const estado = estadoValoracion(estancia.review);
  if (!estado) return null;
  const otro = rol === 'guest' ? estancia.host : estancia.guest;
  const quien = nombreCompleto(otro) || (rol === 'guest' ? t('el anfitrión') : t('el huésped'));
  const explicacion = textoDobleCiego(estado, quien);

  return (
    <View style={styles.bloque} accessibilityLabel={t('Valoraciones de la estancia')}>
      <View style={styles.fila}>
        <Ionicons name="star" size={16} color={AMARILLO} />
        <Text style={styles.bloqueTitulo}>{t('Valoraciones')}</Text>
      </View>
      {estado.otroHaValorado && estado.puedeValorar ? (
        <Text style={styles.avisoInfo}>{t('{quien} ya te ha valorado: valora tú también para ver su valoración.', { quien })}</Text>
      ) : null}
      {explicacion ? <Text style={styles.tenue}>{explicacion}</Text> : null}
      {estado.puedeValorar ? (
        <TouchableOpacity style={styles.botonRelleno} onPress={() => setAbierto(true)} accessibilityRole="button">
          <Ionicons name="star-outline" size={16} color={Colors.textLight} />
          <Text style={styles.botonRellenoTexto}>{t('Valorar')}</Text>
        </TouchableOpacity>
      ) : null}
      {estado.mia ? (
        <TarjetaValoracion
          referencia={estado.mia}
          titulo={t('Tu valoración')}
          etiqueta={estado.miaPublicada ? { texto: t('Publicada'), pendiente: false } : { texto: t('Pendiente de publicar'), pendiente: true }}
        />
      ) : null}
      {estado.otra ? (
        <TarjetaValoracion
          referencia={estado.otra}
          titulo={t('Valoración de {quien}', { quien })}
          puedeResponder={puedeResponderA(estado.otra, true)}
          alResponder={alCambiar}
        />
      ) : null}
      {estado.mia && estado.otroSinValorar ? <Text style={styles.tenue}>{t('{quien} no dejó valoración de esta estancia.', { quien })}</Text> : null}
      {estado.puedeValorar ? (
        <FormularioValoracion
          visible={abierto}
          estancia={estancia}
          esHuesped={rol === 'guest'}
          quien={quien}
          alCerrar={() => setAbierto(false)}
          alDesfasada={alCambiar}
          alEnviada={() => {
            setAbierto(false);
            (alValorada ?? alCambiar)();
          }}
        />
      ) : null}
    </View>
  );
};

// Media grande con estrellas y número de valoraciones.
export const MediaValoracion = ({ media, texto }: { media: number; texto: string }) => (
  <View style={styles.media} accessible accessibilityLabel={`${textoEstrellas(media)}. ${texto}`}>
    <Text style={styles.mediaNumero}>{formatoMedia(media)}</Text>
    <View style={styles.mediaCuerpo}>
      <Estrellas valor={media} tamano={18} />
      <Text style={styles.pequeno}>{texto}</Text>
    </View>
  </View>
);

// Medias de las subpuntuaciones del alojamiento (barras de 0 a 5).
export const BarrasSubpuntuaciones = ({ subpuntuaciones }: { subpuntuaciones: MediasAlojamiento['subpuntuaciones'] }) => {
  if (!subpuntuaciones.length) return null;
  return (
    <View style={styles.barras}>
      {subpuntuaciones.map((s) => (
        <View key={s.clave} style={styles.barraFila} accessible accessibilityLabel={`${s.texto}: ${textoEstrellas(s.media)}`}>
          <Text style={styles.barraTexto}>{s.texto}</Text>
          <View style={styles.barra}>
            <View style={[styles.barraRelleno, { width: `${(s.media / 5) * 100}%` }]} />
          </View>
          <Text style={styles.barraValor}>{formatoMedia(s.media)}</Text>
        </View>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  flexTexto: { flexShrink: 1 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  estrellas: { flexDirection: 'row', gap: 1 },
  linea: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  lineaTexto: { color: Colors.text, fontSize: 13, fontWeight: '600' },
  selector: { gap: 4 },
  selectorEtiqueta: { color: Colors.text, fontSize: 14 },
  selectorEtiquetaGrande: { color: Colors.text, fontSize: 16, fontWeight: '700' },
  selectorFila: { flexDirection: 'row', alignItems: 'center', gap: 2, flexWrap: 'wrap' },
  estrellaOpcion: { padding: 4, minWidth: 36, minHeight: 36, alignItems: 'center', justifyContent: 'center' },
  estrellaGrande: { padding: 4, minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  selectorValor: { color: Colors.textSecondary, fontSize: 14, fontWeight: '600', marginHorizontal: 6 },
  pantalla: { flex: 1, backgroundColor: Colors.background },
  cabecera: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
  },
  cabeceraTitulo: { color: Colors.text, fontSize: 18, fontWeight: '700' },
  icono: { width: Medidas.botonIcono, height: Medidas.botonIcono, alignItems: 'center', justifyContent: 'center' },
  contenido: { padding: 16, gap: 18 },
  grupo: { gap: 8 },
  grupoTitulo: { color: Colors.text, fontSize: 16, fontWeight: '700' },
  entrada: {
    minHeight: Medidas.altoMultilinea,
    borderWidth: 1,
    borderColor: Colors.divider,
    borderRadius: 12,
    padding: 12,
    color: Colors.text,
    fontSize: 15,
    backgroundColor: Colors.surface,
  },
  pie: { padding: 16, gap: 8, borderTopWidth: 1, borderTopColor: Colors.divider },
  pieTexto: { color: Colors.textSecondary, fontSize: 12, lineHeight: 17, textAlign: 'center' },
  botonPrincipal: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 24,
    backgroundColor: Colors.primaryDark,
    minHeight: Medidas.altoControl,
  },
  botonPrincipalTexto: { color: Colors.textLight, fontSize: 16, fontWeight: '600' },
  inactivo: { opacity: 0.6 },
  botonRelleno: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: Medidas.altoControlSm,
    paddingHorizontal: 16,
    borderRadius: Medidas.altoControlSm / 2,
    backgroundColor: Colors.primaryDark,
  },
  botonRellenoTexto: { color: Colors.textLight, fontSize: 14, fontWeight: '600' },
  botonContorno: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: Medidas.altoControlSm,
    paddingHorizontal: 14,
    borderRadius: Medidas.altoControlSm / 2,
    borderWidth: 1,
    borderColor: Colors.primaryDark,
  },
  botonContornoTexto: { color: Colors.primaryDark, fontSize: 14, fontWeight: '600' },
  enlace: { color: Colors.primaryDark, fontSize: 14, fontWeight: '600' },
  error: { color: Colors.error, fontSize: 14 },
  tenue: { color: Colors.textSecondary, fontSize: 14, lineHeight: 20 },
  pequeno: { color: Colors.textSecondary, fontSize: 12, lineHeight: 17 },
  texto: { color: Colors.text, fontSize: 14, lineHeight: 20 },
  tarjeta: {
    gap: 8,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.divider,
    backgroundColor: Colors.background,
  },
  tarjetaCabecera: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tarjetaTitulo: { color: Colors.text, fontSize: 15, fontWeight: '600' },
  chip: {
    fontSize: 12,
    fontWeight: '600',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    overflow: 'hidden',
    color: Colors.textSecondary,
    backgroundColor: Colors.surfaceGray,
  },
  chipSuelto: { alignSelf: 'flex-start' },
  chipPendiente: { color: '#8A6500', backgroundColor: 'rgba(255, 193, 7, 0.22)' },
  chipPublicada: { color: Colors.primaryDark, backgroundColor: 'rgba(139, 195, 74, 0.2)' },
  subs: { gap: 4 },
  respuesta: { gap: 2, paddingLeft: 10, borderLeftWidth: 3, borderLeftColor: Colors.primaryLight },
  bloque: {
    gap: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  bloqueTitulo: { color: Colors.text, fontSize: 15, fontWeight: '700' },
  avisoInfo: {
    color: Colors.text,
    fontSize: 13,
    lineHeight: 19,
    padding: 10,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: 'rgba(33, 150, 243, 0.08)',
  },
  media: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  mediaNumero: { color: Colors.text, fontSize: 36, fontWeight: '700' },
  mediaCuerpo: { gap: 2 },
  barras: { gap: 6 },
  barraFila: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  barraTexto: { width: 150, color: Colors.text, fontSize: 13 },
  barra: { flex: 1, height: 6, borderRadius: 3, backgroundColor: Colors.surfaceGray, overflow: 'hidden' },
  barraRelleno: { height: 6, borderRadius: 3, backgroundColor: Colors.primaryDark },
  barraValor: { width: 30, textAlign: 'right', color: Colors.text, fontSize: 13, fontWeight: '600' },
});
