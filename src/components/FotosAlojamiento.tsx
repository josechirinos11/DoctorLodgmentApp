import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { ActivityIndicator, Alert, Image, PixelRatio, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import Colors from '../constants/Colors';
import { AREA_TOQUE_SM, Medidas } from '../constants/Medidas';
import { useSubidaImagen } from '../hooks/useSubidaImagen';
import { t } from '../i18n';
import { alojamientosService } from '../services/alojamientos';
import { mensajeDeError } from '../services/errores';
import type { AlojamientoPropio } from '../types';
import {
  avisoLoteFotos, esFotosLlenas, esOrdenInvalido, fotosValidas, hacerPortada, huecosFotos, MAX_FOTOS, mensajeErrorFoto,
  mensajeOrdenInvalido, moverFoto,
} from '../utils/anfitrion';
import { miniatura, repartirSubida, textoLote } from '../utils/galeria';
import { mensajeSubida } from '../utils/imagenes';
import ProgresoSubida from './ProgresoSubida';

// Fotos de un alojamiento propio (F2.11), como FotosAlojamiento de la web (F2.07): añadir varias
// (cámara o galería; se reducen y se suben de una en una con progreso y cancelación), borrar con
// confirmación, subir/bajar y «Usar como portada» (la portada es la primera, F2.03). Todo se
// guarda al momento; cada operación devuelve el alojamiento → `alCambiar`. Si la API dice que ya
// hay 10 fotos, que el orden no cuadra o que la foto ya no existe (cambios desde la web), se
// recarga con `recargar`.

type Props = {
  alojamiento: AlojamientoPropio;
  alCambiar: (a: AlojamientoPropio) => void;
  recargar: () => Promise<void>;
};

const LADO = 76;
const mensajeFoto = (error: unknown) => mensajeErrorFoto(error, mensajeSubida(error));

const BotonIcono = ({ icono, etiqueta, onPress, disabled, color = Colors.text }: {
  icono: keyof typeof Ionicons.glyphMap;
  etiqueta: string;
  onPress: () => void;
  disabled?: boolean;
  color?: string;
}) => (
  <TouchableOpacity
    style={[styles.botonIcono, disabled && styles.inactivo]}
    hitSlop={AREA_TOQUE_SM}
    onPress={onPress}
    disabled={disabled}
    accessibilityRole="button"
    accessibilityLabel={etiqueta}
    accessibilityState={{ disabled: Boolean(disabled) }}
  >
    <Ionicons name={icono} size={20} color={color} />
  </TouchableOpacity>
);

const FotosAlojamiento = ({ alojamiento, alCambiar, recargar }: Props) => {
  const imagen = useSubidaImagen('alojamiento', mensajeFoto);
  const [lote, setLote] = useState<{ hecho: number; total: number } | null>(null);
  const [trabajando, setTrabajando] = useState<string | null>(null); // URL que se ordena o borra
  const [aviso, setAviso] = useState('');
  const [error, setError] = useState<string | null>(null);

  const id = alojamiento._id;
  const fotos = fotosValidas(alojamiento);
  const huecos = huecosFotos(alojamiento);
  const ocupado = Boolean(lote) || imagen.ocupado || Boolean(trabajando);
  const ladoPx = PixelRatio.getPixelSizeForLayoutSize(LADO);

  const limpiar = () => {
    setAviso('');
    setError(null);
    imagen.limpiarError();
  };

  const anadir = async () => {
    if (ocupado || huecos <= 0) return;
    limpiar();
    const elegidas = await imagen.seleccionarVarias(huecos);
    const { aSubir, sobran } = repartirSubida(elegidas, huecos);
    if (!aSubir.length) return;
    const total = aSubir.length;
    let subidas = 0;
    try {
      for (const foto of aSubir) {
        setLote({ hecho: subidas + 1, total });
        const archivo = await imagen.preparar(foto);
        if (!archivo) break; // no se pudo leer: el motivo queda en imagen.error
        const fallo: { error?: unknown } = {};
        const actualizado = await imagen.subir(archivo, async (a, opciones) => {
          try {
            return await alojamientosService.subirFoto(id, a, opciones);
          } catch (e) {
            fallo.error = e;
            throw e;
          }
        });
        if (!actualizado) {
          // Cancelada o fallida (motivo en imagen.error). Llena desde otro sitio: fotos reales.
          if (esFotosLlenas(fallo.error)) await recargar().catch(() => {});
          break;
        }
        alCambiar(actualizado);
        subidas += 1;
      }
    } finally {
      setLote(null);
    }
    setAviso(avisoLoteFotos(subidas, total, sobran));
  };

  const ordenar = async (nuevas: string[], url: string, texto: string) => {
    if (ocupado || nuevas === fotos) return;
    limpiar();
    setTrabajando(url);
    try {
      alCambiar(await alojamientosService.ordenarFotos(id, nuevas));
      setAviso(texto);
    } catch (e) {
      if (esOrdenInvalido(e)) {
        await recargar().catch(() => {});
        setError(mensajeOrdenInvalido());
      } else {
        setError(mensajeDeError(e, t('No se pudo cambiar el orden. Inténtalo de nuevo.')));
      }
    } finally {
      setTrabajando(null);
    }
  };

  const borrar = (url: string, n: number) => {
    Alert.alert(t('Borrar foto'), t('¿Borrar la foto {n} del alojamiento? Esta acción no se puede deshacer.', { n }), [
      { text: t('Cancelar'), style: 'cancel' },
      {
        text: t('Borrar'),
        style: 'destructive',
        onPress: async () => {
          limpiar();
          setTrabajando(url);
          try {
            alCambiar(await alojamientosService.quitarFoto(id, url));
          } catch (e) {
            // 404: ya no estaba (p. ej. borrada desde la web).
            if ((e as { status?: number })?.status === 404) await recargar().catch(() => {});
            setError(mensajeDeError(e, t('No se pudo borrar la foto. Inténtalo de nuevo.')));
          } finally {
            setTrabajando(null);
          }
        },
      },
    ]);
  };

  return (
    <View style={styles.contenedor}>
      <View style={styles.cabecera}>
        <Text style={styles.contador} accessibilityLabel={t('{n} de {max} fotos', { n: fotos.length, max: MAX_FOTOS })}>{`${fotos.length}/${MAX_FOTOS}`}</Text>
        <Text style={styles.textoTenue}>
          {t('La primera es la portada: es la que se ve en la búsqueda. Usa las flechas para cambiar el orden. JPEG, PNG, WebP o HEIC.')}
        </Text>
      </View>

      {fotos.map((url, i) => (
        <View key={url} style={styles.fila}>
          <Image source={{ uri: miniatura(url, ladoPx, ladoPx) }} style={styles.miniatura} accessibilityLabel={i === 0 ? t('Foto {n} (portada)', { n: i + 1 }) : t('Foto {n}', { n: i + 1 })} />
          <View style={styles.filaCuerpo}>
            <Text style={styles.filaTitulo}>{t('Foto {n}', { n: i + 1 })}</Text>
            {i === 0 ? <Text style={styles.chipPortada}>{t('Portada')}</Text> : null}
          </View>
          {trabajando === url ? <ActivityIndicator size="small" color={Colors.primaryDark} style={styles.cargando} /> : null}
          <View style={styles.acciones}>
            <BotonIcono
              icono="arrow-up"
              etiqueta={t('Mover la foto {n} antes', { n: i + 1 })}
              onPress={() => ordenar(moverFoto(fotos, i, -1), url, t('Foto movida a la posición {n}.', { n: i }))}
              disabled={ocupado || i === 0}
            />
            <BotonIcono
              icono="arrow-down"
              etiqueta={t('Mover la foto {n} después', { n: i + 1 })}
              onPress={() => ordenar(moverFoto(fotos, i, 1), url, t('Foto movida a la posición {n}.', { n: i + 2 }))}
              disabled={ocupado || i === fotos.length - 1}
            />
            <BotonIcono
              icono={i === 0 ? 'star' : 'star-outline'}
              etiqueta={t('Usar la foto {n} como portada', { n: i + 1 })}
              onPress={() => ordenar(hacerPortada(fotos, i), url, t('Portada cambiada.'))}
              disabled={ocupado || i === 0}
              color={Colors.primaryDark}
            />
            <BotonIcono icono="trash-outline" etiqueta={t('Borrar la foto {n}', { n: i + 1 })} onPress={() => borrar(url, i + 1)} disabled={ocupado} color={Colors.error} />
          </View>
        </View>
      ))}

      {!fotos.length ? (
        <Text style={styles.vacio}>{t('Aún no hay fotos. Los anuncios con fotos reciben muchas más solicitudes.')}</Text>
      ) : null}

      {huecos > 0 ? (
        <TouchableOpacity
          style={[styles.anadir, ocupado && styles.inactivo]}
          onPress={anadir}
          disabled={ocupado}
          accessibilityRole="button"
        >
          <Ionicons name="images-outline" size={22} color={Colors.primaryDark} />
          <Text style={styles.anadirTexto}>{ocupado ? t('Un momento…') : t('Añadir fotos')}</Text>
        </TouchableOpacity>
      ) : (
        <Text style={styles.textoTenue}>{t('Has llegado al máximo de {n} fotos. Borra alguna para añadir otras.', { n: MAX_FOTOS })}</Text>
      )}

      <ProgresoSubida {...imagen} que={lote ? textoLote(lote.hecho, lote.total) : t('foto')} />
      {aviso ? (
        <View style={styles.aviso} accessibilityLiveRegion="polite">
          <Ionicons name="information-circle-outline" size={20} color={Colors.info} />
          <Text style={styles.avisoTexto}>{aviso}</Text>
        </View>
      ) : null}
      {error ? (
        <View style={[styles.aviso, styles.avisoError]} accessibilityRole="alert">
          <Ionicons name="alert-circle-outline" size={20} color={Colors.error} />
          <Text style={styles.errorTexto}>{error}</Text>
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  contenedor: {
    gap: 12,
  },
  cabecera: {
    gap: 4,
  },
  contador: {
    color: Colors.primaryDark,
    fontSize: 22,
    fontWeight: '700',
  },
  textoTenue: {
    color: Colors.textSecondary,
    fontSize: 14,
    lineHeight: 20,
  },
  fila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.divider,
    backgroundColor: Colors.surface,
  },
  miniatura: {
    width: LADO,
    height: LADO,
    borderRadius: 8,
    backgroundColor: Colors.surfaceGray,
  },
  filaCuerpo: {
    flex: 1,
    gap: 4,
    alignItems: 'flex-start',
  },
  filaTitulo: {
    color: Colors.text,
    fontSize: 14,
    fontWeight: '600',
  },
  chipPortada: {
    color: Colors.primaryDark,
    fontSize: 11,
    fontWeight: '700',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: 'rgba(139, 195, 74, 0.2)',
  },
  cargando: {
    marginRight: 4,
  },
  acciones: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    width: 84,
    gap: 4,
  },
  botonIcono: {
    width: Medidas.botonIconoSm,
    height: Medidas.botonIconoSm,
    borderRadius: Medidas.botonIconoSm / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.background,
  },
  inactivo: {
    opacity: 0.35,
  },
  vacio: {
    color: Colors.textSecondary,
    fontSize: 15,
    lineHeight: 21,
    textAlign: 'center',
  },
  anadir: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: Medidas.altoControl,
    borderRadius: 12,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: Colors.primary,
    backgroundColor: Colors.surface,
  },
  anadirTexto: {
    color: Colors.primaryDark,
    fontSize: 15,
    fontWeight: '600',
  },
  aviso: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(33, 150, 243, 0.08)',
  },
  avisoTexto: {
    flex: 1,
    color: Colors.text,
    fontSize: 14,
    lineHeight: 20,
  },
  avisoError: {
    backgroundColor: 'rgba(244, 67, 54, 0.08)',
  },
  errorTexto: {
    flex: 1,
    color: Colors.error,
    fontSize: 14,
    lineHeight: 20,
  },
});

export default FotosAlojamiento;
