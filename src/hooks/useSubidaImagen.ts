import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Linking } from 'react-native';

import { t } from '../i18n';
import { ErrorApi } from '../services/errores';
import type { ArchivoLocal, OpcionesSubida } from '../services/peticion';
import {
  MAX_BYTES_IMAGEN, TIPOS_IMAGEN, type UsoImagen, calidadDe, mensajeSubida, nombreJpg, redimensionado, textoIlegible, tipoDeFoto,
} from '../utils/imagenes';

// Elegir una foto (cámara o galería), reducirla y subirla con progreso y cancelación (F0.13).
//
//   const imagen = useSubidaImagen('avatar');
//   const res = await imagen.elegirYSubir((archivo, opciones) => usuariosService.subirFotoPerfil(id, archivo, opciones));
//   <ProgresoSubida {...imagen} />   // progreso, botón Cancelar y error
//
// - Usos y tamaños en `src/utils/imagenes.ts` (LADOS, los mismos que la web).
// - La foto se recomprime siempre a JPEG: sale sin EXIF ni GPS y pesa mucho menos de 10 MB.
// - La galería usa el selector del sistema (no pide permiso en Android 13+ ni iOS 14+);
//   la cámara sí: se explica antes de pedirlo y, si se deniega, se ofrece abrir Ajustes.
// - Los textos de permisos para las tiendas están en app.json (plugin expo-image-picker) y, por
//   idioma, en locales/*.json (F9.11).

export type OrigenImagen = 'camara' | 'galeria';
export type EstadoSubida = 'inactivo' | 'preparando' | 'subiendo';
export type EnviarImagen<T> = (archivo: ArchivoLocal, opciones: OpcionesSubida) => Promise<T>;

const textoCamara = () => t('DoctorLodgment usa la cámara solo cuando tú haces una foto para tu perfil, tus documentos, tus alojamientos, tus mensajes o la portada de un evento que propones.');

// Pregunta de dónde sacar la foto. `null` si el usuario cancela.
export function preguntarOrigen(titulo = t('Añadir foto')): Promise<OrigenImagen | null> {
  return new Promise((resolver) => {
    Alert.alert(
      titulo,
      undefined,
      [
        { text: t('Hacer una foto'), onPress: () => resolver('camara') },
        { text: t('Elegir de la galería'), onPress: () => resolver('galeria') },
        { text: t('Cancelar'), style: 'cancel', onPress: () => resolver(null) },
      ],
      { cancelable: true, onDismiss: () => resolver(null) },
    );
  });
}

function confirmar(titulo: string, mensaje: string, aceptar: string): Promise<boolean> {
  return new Promise((resolver) => {
    Alert.alert(
      titulo,
      mensaje,
      [
        { text: t('Ahora no'), style: 'cancel', onPress: () => resolver(false) },
        { text: aceptar, onPress: () => resolver(true) },
      ],
      { cancelable: true, onDismiss: () => resolver(false) },
    );
  });
}

function avisarPermisoDenegado(titulo: string, mensaje: string, puedePreguntar: boolean) {
  if (puedePreguntar) {
    Alert.alert(titulo, mensaje);
    return;
  }
  // Denegado para siempre: solo se puede cambiar en los ajustes del sistema.
  Alert.alert(titulo, `${mensaje} ${t('Puedes activarlo en los ajustes del teléfono.')}`, [
    { text: t('Ahora no'), style: 'cancel' },
    { text: t('Abrir ajustes'), onPress: () => { Linking.openSettings().catch(() => {}); } },
  ]);
}

async function permisoCamara(): Promise<boolean> {
  let permiso = await ImagePicker.getCameraPermissionsAsync();
  if (permiso.granted) return true;
  if (permiso.canAskAgain) {
    if (!(await confirmar(t('Acceso a la cámara'), textoCamara(), t('Continuar')))) return false;
    permiso = await ImagePicker.requestCameraPermissionsAsync();
    if (permiso.granted) return true;
  }
  avisarPermisoDenegado(t('Sin acceso a la cámara'), t('Sin permiso no se puede hacer la foto, pero puedes elegir una de la galería.'), permiso.canAskAgain);
  return false;
}

// `maximo` > 1: se pueden elegir varias (el selector no deja pasar de ese número).
async function abrirGaleria(maximo = 1): Promise<ImagePicker.ImagePickerResult | null> {
  const opciones: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'],
    ...(maximo > 1 ? { allowsMultipleSelection: true, selectionLimit: maximo } : {}),
    quality: 1, // se comprime después, una sola vez
    // iOS entrega JPEG en lugar de HEIC: se lee igual en todos los dispositivos.
    preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
  };
  try {
    return await ImagePicker.launchImageLibraryAsync(opciones);
  } catch {
    // Versiones antiguas del sistema piden permiso de fotos para el selector.
    const permiso = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permiso.granted) {
      avisarPermisoDenegado(t('Sin acceso a tus fotos'), t('Sin permiso no se puede elegir una foto.'), permiso.canAskAgain);
      return null;
    }
    return ImagePicker.launchImageLibraryAsync(opciones);
  }
}

// Como elegirFoto, pero de la galería se pueden elegir hasta `maximo` (la cámara hace una).
// Lista vacía si se cancela o falta el permiso.
export async function elegirFotos(origen: OrigenImagen, maximo: number): Promise<ImagePicker.ImagePickerAsset[]> {
  if (origen === 'camara' || maximo <= 1) {
    const foto = await elegirFoto(origen);
    return foto ? [foto] : [];
  }
  const resultado = await abrirGaleria(maximo);
  if (!resultado || resultado.canceled) return [];
  return resultado.assets ?? [];
}

// Abre la cámara o la galería. `null` si se cancela o falta el permiso.
export async function elegirFoto(origen: OrigenImagen): Promise<ImagePicker.ImagePickerAsset | null> {
  let resultado: ImagePicker.ImagePickerResult | null;
  if (origen === 'camara') {
    if (!(await permisoCamara())) return null;
    resultado = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1, exif: false });
  } else {
    resultado = await abrirGaleria();
  }
  if (!resultado || resultado.canceled) return null;
  return resultado.assets[0] ?? null;
}

// Reduce la foto al lado máximo del uso y la guarda como JPEG. Si el dispositivo no puede
// leerla pero el original ya lo admite la API, se sube tal cual (la API la reduce igual).
export async function prepararImagen(foto: ImagePicker.ImagePickerAsset, uso: UsoImagen): Promise<ArchivoLocal> {
  const liberar: { release(): void }[] = [];
  try {
    const contexto = ImageManipulator.manipulate(foto.uri);
    liberar.push(contexto);
    // Se renderiza primero para tener las medidas reales (con la orientación EXIF aplicada).
    let imagen = await contexto.renderAsync();
    liberar.push(imagen);
    const cambio = redimensionado(imagen.width, imagen.height, uso);
    if (cambio) {
      const reducir = ImageManipulator.manipulate(imagen).resize(cambio);
      liberar.push(reducir);
      imagen = await reducir.renderAsync();
      liberar.push(imagen);
    }
    const guardada = await imagen.saveAsync({ compress: calidadDe(uso), format: SaveFormat.JPEG });
    return { uri: guardada.uri, name: nombreJpg(foto.fileName), type: 'image/jpeg' };
  } catch {
    const tipo = tipoDeFoto(foto);
    const cabe = !foto.fileSize || foto.fileSize <= MAX_BYTES_IMAGEN;
    if (TIPOS_IMAGEN.includes(tipo) && cabe) return { uri: foto.uri, name: foto.fileName ?? undefined, type: tipo };
    throw new Error(textoIlegible());
  } finally {
    for (const objeto of liberar) {
      try {
        objeto.release();
      } catch { /* ya liberado */ }
    }
  }
}

// `mensajeError` traduce el fallo de la subida a un texto (por defecto, el de las imágenes; los
// documentos de verificación pasan el suyo, que también habla de PDF).
export function useSubidaImagen(uso: UsoImagen = 'galeria', mensajeError: (error: unknown) => string = mensajeSubida) {
  const [estado, setEstado] = useState<EstadoSubida>('inactivo');
  const [progreso, setProgreso] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const controlador = useRef<AbortController | null>(null);
  const montado = useRef(true);

  // Al salir de la pantalla se cancela la subida en curso.
  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
      controlador.current?.abort();
    };
  }, []);

  const ponerEstado = useCallback((nuevo: EstadoSubida) => {
    if (montado.current) setEstado(nuevo);
  }, []);

  // Pregunta el origen (si no se indica), abre cámara o galería y prepara la foto.
  // Devuelve el archivo listo para subir, o `null` si se cancela o falla (ver `error`).
  const seleccionar = useCallback(async (origen?: OrigenImagen): Promise<ArchivoLocal | null> => {
    setError(null);
    try {
      const elegido = origen ?? (await preguntarOrigen());
      if (!elegido) return null;
      const foto = await elegirFoto(elegido);
      if (!foto) return null;
      ponerEstado('preparando');
      return await prepararImagen(foto, uso);
    } catch (e) {
      if (montado.current) setError(e instanceof Error && e.message === textoIlegible() ? e.message : t('No se pudo abrir la foto. Inténtalo de nuevo.'));
      return null;
    } finally {
      ponerEstado('inactivo');
    }
  }, [uso, ponerEstado]);

  // Varias fotos de una vez (p. ej. la galería, F1.16): pregunta el origen (si no se indica) y
  // devuelve las fotos elegidas SIN preparar (hasta `maximo`; la cámara, una). Cada una se
  // prepara con `preparar` justo antes de subirla, para no reducirlas todas de golpe.
  const seleccionarVarias = useCallback(async (maximo: number, origen?: OrigenImagen): Promise<ImagePicker.ImagePickerAsset[]> => {
    setError(null);
    try {
      const elegido = origen ?? (await preguntarOrigen(maximo > 1 ? t('Añadir fotos') : t('Añadir foto')));
      if (!elegido) return [];
      return await elegirFotos(elegido, maximo);
    } catch {
      if (montado.current) setError(t('No se pudo abrir la foto. Inténtalo de nuevo.'));
      return [];
    }
  }, []);

  // Reduce una foto elegida con `seleccionarVarias`. `null` si no se puede leer (ver `error`).
  const preparar = useCallback(async (foto: ImagePicker.ImagePickerAsset): Promise<ArchivoLocal | null> => {
    setError(null);
    ponerEstado('preparando');
    try {
      return await prepararImagen(foto, uso);
    } catch (e) {
      if (montado.current) setError(e instanceof Error && e.message === textoIlegible() ? e.message : t('No se pudo abrir la foto. Inténtalo de nuevo.'));
      return null;
    } finally {
      ponerEstado('inactivo');
    }
  }, [uso, ponerEstado]);

  // Envío con progreso y cancelación sin un archivo concreto: p. ej. una publicación con varias
  // fotos en UNA petición (F5.10). Devuelve la respuesta, o `null` si se cancela o falla (ver `error`).
  const enviar = useCallback(async <T>(peticion: (opciones: OpcionesSubida) => Promise<T>): Promise<T | null> => {
    controlador.current?.abort();
    const actual = new AbortController();
    controlador.current = actual;
    setError(null);
    setProgreso(0);
    ponerEstado('subiendo');
    try {
      return await peticion({
        signal: actual.signal,
        alProgreso: (fraccion) => { if (montado.current) setProgreso(fraccion); },
      });
    } catch (e) {
      const cancelada = actual.signal.aborted || (e instanceof ErrorApi && e.cancelada);
      if (!cancelada && montado.current) setError(mensajeError(e));
      return null;
    } finally {
      if (controlador.current === actual) {
        controlador.current = null;
        ponerEstado('inactivo');
      }
    }
  }, [ponerEstado, mensajeError]);

  // Sube el archivo con la función del servicio (p. ej. usuariosService.subirFotoPerfil).
  // Devuelve su respuesta, o `null` si se cancela o falla (ver `error`: 400 formato, 413 tamaño...).
  const subir = useCallback(
    <T>(archivo: ArchivoLocal, enviarImagen: EnviarImagen<T>): Promise<T | null> => enviar((opciones) => enviarImagen(archivo, opciones)),
    [enviar],
  );

  const elegirYSubir = useCallback(async <T>(enviar: EnviarImagen<T>, origen?: OrigenImagen): Promise<T | null> => {
    const archivo = await seleccionar(origen);
    return archivo ? subir(archivo, enviar) : null;
  }, [seleccionar, subir]);

  const cancelar = useCallback(() => { controlador.current?.abort(); }, []);
  const limpiarError = useCallback(() => setError(null), []);

  return {
    estado,
    ocupado: estado !== 'inactivo',
    progreso,
    error,
    seleccionar,
    seleccionarVarias,
    preparar,
    subir,
    enviar,
    elegirYSubir,
    cancelar,
    limpiarError,
  };
}

export type SubidaImagen = ReturnType<typeof useSubidaImagen>;
