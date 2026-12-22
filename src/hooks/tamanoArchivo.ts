import { getInfoAsync } from 'expo-file-system/legacy'; // API clásica (SDK 54+)

// Tamaño en bytes de un archivo local (p. ej. una foto ya reducida, F5.10), o null si no se
// puede saber. Sirve para comprobar que varias fotos caben juntas en una petición de 10 MB.
export async function tamanoArchivo(uri: string): Promise<number | null> {
  try {
    const info = await getInfoAsync(uri);
    return info.exists && typeof info.size === 'number' ? info.size : null;
  } catch {
    return null;
  }
}
