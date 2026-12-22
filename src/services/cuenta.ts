// API clásica (desde SDK 54 vive en expo-file-system/legacy; la nueva es File/Paths).
import * as FileSystem from 'expo-file-system/legacy';

import type { RespuestaBaja } from '../types';
import { t } from '../i18n';
import { nombreDeCabecera } from '../utils/legal';
import { aErrorApi, ErrorApi } from './errores';
import { pedir } from './peticion';
import { api } from './sesion';

// La cuenta del propio usuario: borrarla (F8.04, ROUTES sección 43) y descargar sus datos (F8.05,
// sección 44). Cerrar la sesión local tras borrar es cosa de AuthContext.borrarCuenta.

const PREFIJO_EXPORTACION = 'doctorlodgment-mis-datos-';

// Borra del caché las copias de descargas anteriores (llevan datos personales).
async function borrarExportacionesAnteriores(dir: string) {
  try {
    const nombres = await FileSystem.readDirectoryAsync(dir);
    await Promise.all(nombres
      .filter((n) => n.startsWith(PREFIJO_EXPORTACION))
      .map((n) => FileSystem.deleteAsync(dir + n, { idempotent: true })));
  } catch {
    // Sin permiso para leer el caché o ya borrado: no impide la descarga nueva.
  }
}

export const cuentaService = {
  // DELETE /users/me { password } → 200 { deleted: true } o 202 { deleted: false }. Errores: 400
  // CONTRASENA_REQUERIDA / CONTRASENA_INCORRECTA, 409 ESTANCIA_EN_CURSO / ULTIMO_ADMIN /
  // CUENTA_EN_BORRADO, 429 de nginx (sin JSON). La API borra también sus dispositivos de push.
  borrar: (password: string) => pedir(api.delete<RespuestaBaja>('/users/me', { data: { password } })),

  // GET /users/me/export: el JSON se pide como texto con el cliente de siempre (token, 401 y errores
  // ErrorApi; 429 EXPORTACION_DEMASIADO_PRONTO con el tiempo de espera en `message`) y se guarda en
  // el caché de la app para compartirlo con el menú del sistema. Devuelve la URI local y el nombre.
  descargarDatos: async (): Promise<{ uri: string; nombre: string }> => {
    let texto: string;
    let disposicion: string | null = null;
    try {
      const r = await api.get<string>('/users/me/export', { responseType: 'text', transformResponse: (d) => d, timeout: 60000 });
      texto = typeof r.data === 'string' ? r.data : JSON.stringify(r.data);
      const cabecera = r.headers?.['content-disposition'];
      disposicion = typeof cabecera === 'string' ? cabecera : null;
    } catch (error) {
      // Con responseType 'text' el JSON de error llega sin interpretar: se interpreta para tener
      // `message` y `code` (p. ej. el tiempo de espera del 429).
      const e = error as { response?: { data?: unknown } };
      if (e?.response && typeof e.response.data === 'string') {
        try {
          e.response.data = JSON.parse(e.response.data);
        } catch {
          // No era JSON (p. ej. el 429 de nginx): queda el mensaje genérico.
        }
      }
      throw aErrorApi(error);
    }
    const dir = FileSystem.cacheDirectory;
    if (!dir) throw new ErrorApi(t('No hay dónde guardar el fichero en este dispositivo.'));
    await borrarExportacionesAnteriores(dir);
    const nombre = nombreDeCabecera(disposicion);
    const uri = dir + nombre;
    await FileSystem.writeAsStringAsync(uri, texto, { encoding: FileSystem.EncodingType.UTF8 });
    return { uri, nombre };
  },
};
