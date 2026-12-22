import * as DocumentPicker from 'expo-document-picker';
import { Alert, Platform } from 'react-native';

import { t } from '../i18n';
import type { ArchivoLocal } from '../services/peticion';
import { TIPO_PDF, nombrePdf, validarPdf } from '../utils/verificacion';
import type { OrigenImagen } from './useSubidaImagen';

// Documentos de verificación (F1.14): de dónde sacar el documento y el selector de PDF.
// Las fotos van por useSubidaImagen('documento') (cámara o galería, reducidas a 2600 px); el PDF
// se sube tal cual con el selector de archivos del sistema (no pide permisos).

export type OrigenDocumento = OrigenImagen | 'pdf';

// Pregunta de dónde sacar el documento. `null` si se cancela. Android solo admite tres botones
// en un Alert: allí se cancela tocando fuera o con «atrás».
export function preguntarOrigenDocumento(titulo: string): Promise<OrigenDocumento | null> {
  return new Promise((resolver) => {
    Alert.alert(
      titulo,
      t('Haz una foto nítida y completa, elige una de la galería o un PDF (hasta 10 MB).'),
      [
        { text: t('Hacer una foto'), onPress: () => resolver('camara') },
        { text: t('Galería'), onPress: () => resolver('galeria') },
        { text: 'PDF', onPress: () => resolver('pdf') },
        ...(Platform.OS === 'ios' ? [{ text: t('Cancelar'), style: 'cancel' as const, onPress: () => resolver(null) }] : []),
      ],
      { cancelable: true, onDismiss: () => resolver(null) },
    );
  });
}

// Abre el selector de archivos para un PDF. `null` si se cancela; lanza Error con un mensaje para
// el usuario si el archivo no es un PDF o pasa de 10 MB.
export async function elegirPdf(): Promise<ArchivoLocal | null> {
  const resultado = await DocumentPicker.getDocumentAsync({
    type: TIPO_PDF,
    multiple: false,
    // Copia en la caché de la app: así se puede leer para subirlo (las URI content:// de otras
    // apps pueden dejar de valer).
    copyToCacheDirectory: true,
  });
  if (resultado.canceled) return null;
  const archivo = resultado.assets?.[0];
  if (!archivo) return null;
  const fallo = validarPdf(archivo);
  if (fallo) throw new Error(fallo);
  return { uri: archivo.uri, name: nombrePdf(archivo.name), type: TIPO_PDF };
}
