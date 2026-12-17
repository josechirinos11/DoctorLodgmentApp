import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import React, { memo, useState } from 'react';
import { PixelRatio, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Colors from '../../constants/Colors';
import type { Especialidad, Publicacion } from '../../types';
import { miniatura } from '../../utils/galeria';
import { nombreCompleto, nombreEspecialidad } from '../../utils/perfil';
import { disposicionFotos, fechaPublicacion, nombreGrupo, textoContadores } from '../../utils/publicaciones';
import AvatarUsuario from '../AvatarUsuario';

// Tarjeta de una publicación del feed (F5.10, como TarjetaPublicacion de la web F5.06): autor (abre
// su perfil), fecha («editada» si se cambió el texto), evento y grupo, texto («Ver más» si es largo),
// fotos en rejilla (miniaturas de Cloudinary; al tocar, el visor con la original) y contadores en
// solo lectura (los botones de «me gusta» y comentarios son de F5.11). `alOpciones` solo se pasa
// si el que mira puede editarla o borrarla.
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
  alOpciones?: (publicacion: Publicacion) => void;
};

const esLargo = (texto: string) => texto.length > TEXTO_LARGO || texto.split('\n').length > LINEAS_CORTO;

const TarjetaPublicacion = ({ publicacion: p, ancho, catalogo, alAbrirAutor, alAbrirEvento, alAbrirFoto, alOpciones }: Props) => {
  const [expandido, setExpandido] = useState(false);
  const autor = p.author;
  const nombre = nombreCompleto(autor) || 'Médico';
  const especialidad = autor.specialties?.[0] ? nombreEspecialidad(catalogo, autor.specialties[0]) : '';
  const subtitulo = [especialidad, autor.city].filter(Boolean).join(' · ');
  const fecha = fechaPublicacion(p.createdAt);
  const anchoFotos = ancho - 2 * RELLENO;
  const { celdas, alto } = disposicionFotos(p.images, anchoFotos, HUECO);
  const contadores = textoContadores(p);
  const largo = esLargo(p.text);

  return (
    <View style={[styles.tarjeta, { width: ancho }]}>
      <View style={styles.cabecera}>
        <Pressable
          style={styles.autor}
          onPress={() => alAbrirAutor(autor._id)}
          accessibilityRole="button"
          accessibilityLabel={`${nombre}. Ver su perfil`}
        >
          <AvatarUsuario usuario={autor} tamano={44} />
          <View style={styles.autorTextos}>
            <Text style={styles.nombre} numberOfLines={1}>{nombre}</Text>
            <Text style={styles.subtitulo} numberOfLines={1}>
              {[subtitulo, fecha, p.editedAt ? 'editada' : ''].filter(Boolean).join(' · ')}
            </Text>
          </View>
        </Pressable>
        {alOpciones ? (
          <TouchableOpacity
            style={styles.opciones}
            onPress={() => alOpciones(p)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Opciones de la publicación"
          >
            <Ionicons name="ellipsis-horizontal" size={22} color={Colors.textSecondary} />
          </TouchableOpacity>
        ) : null}
      </View>

      {p.event || p.group ? (
        <View style={styles.chips}>
          {p.event ? (
            <TouchableOpacity
              style={styles.chip}
              onPress={() => alAbrirEvento(p.event!._id)}
              accessibilityRole="link"
              accessibilityLabel={`Evento: ${p.event.title}. Ver el evento`}
            >
              <Ionicons name="calendar-outline" size={14} color={Colors.primaryDark} />
              <Text style={styles.chipTexto} numberOfLines={1}>{p.event.title}</Text>
            </TouchableOpacity>
          ) : null}
          {p.group ? (
            <View style={styles.chip} accessibilityLabel={`Publicado en el grupo ${nombreGrupo(p.group)}`}>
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
              <Text style={styles.verMas}>{expandido ? 'Ver menos' : 'Ver más'}</Text>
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
              accessibilityLabel={`Ver en grande la foto ${i + 1} de ${celdas.length} de la publicación de ${nombre}`}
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

      {contadores ? <Text style={styles.contadores}>{contadores}</Text> : null}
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
    width: 36,
    height: 36,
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
  contadores: {
    paddingHorizontal: RELLENO,
    color: Colors.textSecondary,
    fontSize: 13,
  },
});

export default memo(TarjetaPublicacion);
