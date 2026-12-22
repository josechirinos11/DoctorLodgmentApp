import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import React, { memo, useRef, useState } from 'react';
import { PixelRatio, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Colors from '../../constants/Colors';
import { Medidas } from '../../constants/Medidas';
import { publicacionesService } from '../../services/publicaciones';
import { t } from '../../i18n';
import type { Especialidad, Publicacion, Usuario } from '../../types';
import { miniatura } from '../../utils/galeria';
import { nombreCompleto, nombreEspecialidad } from '../../utils/perfil';
import {
  conMeGusta, conMeGustaDe, conRespuestaMeGusta, disposicionFotos, etiquetaMeGusta, fechaPublicacion, mensajeErrorMeGusta,
  motivoSinInteractuar, nombreGrupo, textoBotonComentarios, textoMeGusta,
} from '../../utils/publicaciones';
import AvatarUsuario from '../AvatarUsuario';
import { MenuModeracion } from '../moderacion/Moderacion';

// Tarjeta de una publicación del feed (F5.10, como TarjetaPublicacion de la web F5.06): autor (abre
// su perfil), fecha («editada» si se cambió el texto), evento y grupo, texto («Ver más» si es largo),
// fotos en rejilla (miniaturas de Cloudinary; al tocar, el visor con la original) y la barra de
// acciones (F5.11, como la web F5.07): «me gusta» optimista (se pinta al momento con vibración
// ligera, se corrige con la respuesta de la API y, si falla, vuelve a como estaba; mientras hay una
// petición en curso los toques se ignoran) y el botón de comentarios (`alComentar`). Los cambios se
// piden a la lista con `alCambiar(id, cambio)`, que los aplica sobre la versión más reciente.
// `alOpciones` solo se pasa si el que mira puede editarla o borrarla. Con `alAbrirGrupo` (F5.13) el chip
// del grupo abre su página (en la propia página del grupo no se pasa).
// Sin `alOpciones`, el «…» abre «Denunciar esta publicación» (F7.09; no sale en las propias ni a los
// administradores); con «Bloquear también», las listas la quitan solas (useAlBloquear).
//
// Con React.memo: las funciones que recibe deben ser estables (useCallback) para no repintar todo el
// feed al cambiar una sola publicación.

const HUECO = 4;
const TEXTO_LARGO = 400;
const LINEAS_CORTO = 8;

type Props = {
  publicacion: Publicacion;
  ancho: number; // ancho de la tarjeta
  catalogo: Especialidad[] | null;
  alAbrirAutor: (id: string) => void;
  alAbrirEvento: (id: string) => void;
  alAbrirFoto: (publicacion: Publicacion, indice: number) => void;
  alAbrirGrupo?: (id: string) => void;
  alOpciones?: (publicacion: Publicacion) => void;
  usuario: Usuario | null;
  alCambiar: (id: string, cambio: (p: Publicacion) => Publicacion) => void;
  alComentar: (publicacion: Publicacion) => void;
};

const esLargo = (texto: string) => texto.length > TEXTO_LARGO || texto.split('\n').length > LINEAS_CORTO;

const TarjetaPublicacion = ({
  publicacion: p, ancho, catalogo, alAbrirAutor, alAbrirEvento, alAbrirFoto, alAbrirGrupo, alOpciones, usuario, alCambiar, alComentar,
}: Props) => {
  const [expandido, setExpandido] = useState(false);
  const [meGustaOcupado, setMeGustaOcupado] = useState(false);
  const [errorMeGusta, setErrorMeGusta] = useState<string | null>(null);
  const meGustaEnCurso = useRef(false);
  const autor = p.author;
  const nombre = nombreCompleto(autor) || t('Médico');
  const especialidad = autor.specialties?.[0] ? nombreEspecialidad(catalogo, autor.specialties[0]) : '';
  const subtitulo = [especialidad, autor.city].filter(Boolean).join(' · ');
  const fecha = fechaPublicacion(p.createdAt);
  const anchoFotos = ancho - 2 * RELLENO;
  const { celdas, alto } = disposicionFotos(p.images, anchoFotos, HUECO);
  const largo = esLargo(p.text);

  const alternarMeGusta = async () => {
    if (meGustaEnCurso.current) return; // toques repetidos mientras se envía
    const dar = !p.likedByMe;
    const motivo = dar ? motivoSinInteractuar(usuario) : null;
    if (motivo) {
      setErrorMeGusta(motivo);
      return;
    }
    const antes = { likedByMe: p.likedByMe, likesCount: p.likesCount };
    meGustaEnCurso.current = true;
    setMeGustaOcupado(true);
    setErrorMeGusta(null);
    if (dar) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    alCambiar(p._id, (x) => conMeGusta(x, dar));
    try {
      const r = await (dar ? publicacionesService.darMeGusta(p._id) : publicacionesService.quitarMeGusta(p._id));
      alCambiar(p._id, (x) => conRespuestaMeGusta(x, r));
    } catch (e) {
      alCambiar(p._id, (x) => conMeGustaDe(x, antes));
      setErrorMeGusta(mensajeErrorMeGusta(e));
    } finally {
      meGustaEnCurso.current = false;
      setMeGustaOcupado(false);
    }
  };

  return (
    <View style={[styles.tarjeta, { width: ancho }]}>
      <View style={styles.cabecera}>
        <Pressable
          style={styles.autor}
          onPress={() => alAbrirAutor(autor._id)}
          accessibilityRole="button"
          accessibilityLabel={t('{nombre}. Ver su perfil', { nombre })}
        >
          <AvatarUsuario usuario={autor} tamano={44} />
          <View style={styles.autorTextos}>
            <Text style={styles.nombre} numberOfLines={1}>{nombre}</Text>
            <Text style={styles.subtitulo} numberOfLines={1}>
              {[subtitulo, fecha, p.editedAt ? t('editada') : ''].filter(Boolean).join(' · ')}
            </Text>
          </View>
        </Pressable>
        {alOpciones ? (
          <TouchableOpacity
            style={styles.opciones}
            onPress={() => alOpciones(p)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={t('Opciones de la publicación')}
          >
            <Ionicons name="ellipsis-horizontal" size={22} color={Colors.textSecondary} />
          </TouchableOpacity>
        ) : (
          <MenuModeracion
            tipo="post"
            id={p._id}
            responsable={autor}
            nombreResponsable={nombre}
            estilo={styles.opciones}
            etiqueta={t('Más opciones de la publicación de {nombre}', { nombre })}
          />
        )}
      </View>

      {p.event || p.group ? (
        <View style={styles.chips}>
          {p.event ? (
            <TouchableOpacity
              style={styles.chip}
              onPress={() => alAbrirEvento(p.event!._id)}
              accessibilityRole="link"
              accessibilityLabel={t('Evento: {titulo}. Ver el evento', { titulo: p.event.title })}
            >
              <Ionicons name="calendar-outline" size={14} color={Colors.primaryDark} />
              <Text style={styles.chipTexto} numberOfLines={1}>{p.event.title}</Text>
            </TouchableOpacity>
          ) : null}
          {p.group && alAbrirGrupo ? (
            <TouchableOpacity
              style={styles.chip}
              onPress={() => alAbrirGrupo(p.group!._id)}
              accessibilityRole="link"
              accessibilityLabel={t('Publicado en el grupo {nombre}. Ver el grupo', { nombre: nombreGrupo(p.group) })}
            >
              <Ionicons name="people-outline" size={14} color={Colors.primaryDark} />
              <Text style={styles.chipTexto} numberOfLines={1}>{nombreGrupo(p.group)}</Text>
            </TouchableOpacity>
          ) : p.group ? (
            <View style={styles.chip} accessibilityLabel={t('Publicado en el grupo {nombre}', { nombre: nombreGrupo(p.group) })}>
              <Ionicons name="people-outline" size={14} color={Colors.primaryDark} />
              <Text style={styles.chipTexto} numberOfLines={1}>{nombreGrupo(p.group)}</Text>
            </View>
          ) : null}
        </View>
      ) : null}

      {p.text ? (
        <View style={styles.cuerpo}>
          <Text style={styles.texto} numberOfLines={largo && !expandido ? LINEAS_CORTO : undefined} selectable>
            {p.text}
          </Text>
          {largo ? (
            <TouchableOpacity onPress={() => setExpandido((v) => !v)} hitSlop={6} accessibilityRole="button">
              <Text style={styles.verMas}>{expandido ? t('Ver menos') : t('Ver más')}</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}

      {celdas.length > 0 ? (
        <View style={[styles.fotos, { width: anchoFotos, height: alto }]}>
          {celdas.map((c, i) => (
            <Pressable
              key={`${i}-${p.images[i].url}`}
              style={{ position: 'absolute', left: c.x, top: c.y, width: c.ancho, height: c.alto }}
              onPress={() => alAbrirFoto(p, i)}
              accessibilityRole="imagebutton"
              accessibilityLabel={t('Ver en grande la foto {n} de {total} de la publicación de {nombre}', { n: i + 1, total: celdas.length, nombre })}
            >
              <Image
                source={{
                  uri: miniatura(
                    p.images[i].url,
                    PixelRatio.getPixelSizeForLayoutSize(c.ancho),
                    PixelRatio.getPixelSizeForLayoutSize(c.alto),
                  ),
                }}
                style={styles.foto}
                contentFit="cover"
                transition={150}
                cachePolicy="memory-disk"
                recyclingKey={p.images[i].url}
              />
            </Pressable>
          ))}
        </View>
      ) : null}

      <View style={styles.acciones}>
        <TouchableOpacity
          style={styles.accion}
          onPress={alternarMeGusta}
          hitSlop={4}
          accessibilityRole="togglebutton"
          accessibilityState={{ checked: Boolean(p.likedByMe), busy: meGustaOcupado }}
          accessibilityLabel={etiquetaMeGusta(p)}
          accessibilityHint={p.likedByMe ? t('Quita tu «me gusta»') : undefined}
        >
          <Ionicons
            name={p.likedByMe ? 'heart' : 'heart-outline'}
            size={22}
            color={p.likedByMe ? Colors.error : Colors.textSecondary}
          />
          <Text style={[styles.accionTexto, p.likedByMe ? styles.accionActiva : null]}>{textoMeGusta(p)}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.accion}
          onPress={() => alComentar(p)}
          hitSlop={4}
          accessibilityRole="button"
          accessibilityLabel={textoBotonComentarios(p)}
          accessibilityHint={t('Abre los comentarios')}
        >
          <Ionicons name="chatbubble-outline" size={20} color={Colors.textSecondary} />
          <Text style={styles.accionTexto}>{textoBotonComentarios(p)}</Text>
        </TouchableOpacity>
      </View>
      {errorMeGusta ? (
        <Text style={styles.error} accessibilityRole="alert">{errorMeGusta}</Text>
      ) : null}
    </View>
  );
};

const RELLENO = 14;

const styles = StyleSheet.create({
  tarjeta: {
    alignSelf: 'center',
    paddingVertical: RELLENO,
    gap: 10,
    borderRadius: 16,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  cabecera: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: RELLENO,
    gap: 8,
  },
  autor: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  autorTextos: {
    flex: 1,
  },
  nombre: {
    color: Colors.text,
    fontSize: 16,
    fontWeight: '700',
  },
  subtitulo: {
    color: Colors.textSecondary,
    fontSize: 13,
    marginTop: 2,
  },
  opciones: {
    width: Medidas.botonIconoSm,
    height: Medidas.botonIconoSm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingHorizontal: RELLENO,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    maxWidth: '100%',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 14,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.divider,
  },
  chipTexto: {
    flexShrink: 1,
    color: Colors.primaryDark,
    fontSize: 13,
    fontWeight: '600',
  },
  cuerpo: {
    paddingHorizontal: RELLENO,
    gap: 4,
  },
  texto: {
    color: Colors.text,
    fontSize: 15,
    lineHeight: 22,
  },
  verMas: {
    color: Colors.primaryDark,
    fontSize: 14,
    fontWeight: '600',
  },
  fotos: {
    alignSelf: 'center',
    borderRadius: 10,
    overflow: 'hidden',
  },
  foto: {
    width: '100%',
    height: '100%',
    backgroundColor: Colors.surfaceGray,
  },
  acciones: {
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: RELLENO - 6,
    paddingTop: 2,
  },
  accion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: Medidas.altoControlSm,
    paddingHorizontal: 8,
    borderRadius: Medidas.altoControlSm / 2,
  },
  accionTexto: {
    color: Colors.textSecondary,
    fontSize: 14,
    fontWeight: '600',
  },
  accionActiva: {
    color: Colors.error,
  },
  error: {
    paddingHorizontal: RELLENO,
    color: Colors.error,
    fontSize: 13,
    lineHeight: 18,
  },
});

export default memo(TarjetaPublicacion);
