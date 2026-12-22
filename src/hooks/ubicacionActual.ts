import * as Location from 'expo-location';

import { porIdioma, t } from '../i18n';

// «Cerca de mí» (F2.09): la ubicación del usuario SOLO cuando la pide con el botón (el permiso se
// pregunta en ese momento, nunca al abrir la app). No se guarda en ningún sitio: se usa para la
// consulta y se olvida.

export type Ubicacion =
  | { ok: true; lat: number; lng: number }
  | { ok: false; motivo: 'permiso' | 'servicio' | 'fallo'; puedePreguntar: boolean };

const ESPERA_MS = 15000;

const conLimite = <T>(promesa: Promise<T>, ms: number): Promise<T | null> =>
  Promise.race([promesa, new Promise<null>((resolver) => setTimeout(() => resolver(null), ms))]);

export async function ubicacionActual(): Promise<Ubicacion> {
  try {
    // Si ya está concedido no se vuelve a pedir (solo se pregunta la primera vez).
    let permiso = await Location.getForegroundPermissionsAsync();
    if (permiso.status !== 'granted') permiso = await Location.requestForegroundPermissionsAsync();
    if (permiso.status !== 'granted') return { ok: false, motivo: 'permiso', puedePreguntar: permiso.canAskAgain };
    // Algunos dispositivos no responden nunca (sin señal, ajustes de precisión): todo con límite.
    if ((await conLimite(Location.hasServicesEnabledAsync(), 5000).catch(() => true)) === false) {
      return { ok: false, motivo: 'servicio', puedePreguntar: true };
    }
    // Alta precisión: el proveedor «equilibrado» de Android no usa el GPS, y sin la ubicación por
    // red (Wi-Fi/antenas desactivada, o el emulador) no llega nunca ninguna posición. Sin el
    // diálogo de Google «Precisión de la ubicación»: dejaba la petición esperando detrás del
    // diálogo y el límite de tiempo saltaba mientras el usuario lo leía.
    const actual = await conLimite(
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High, mayShowUserSettingsDialog: false }),
      ESPERA_MS,
    ).catch(() => null);
    const pos = actual ?? (await conLimite(Location.getLastKnownPositionAsync({ maxAge: 10 * 60000 }), 3000).catch(() => null));
    if (!pos) return { ok: false, motivo: 'fallo', puedePreguntar: true };
    return { ok: true, lat: pos.coords.latitude, lng: pos.coords.longitude };
  } catch {
    return { ok: false, motivo: 'fallo', puedePreguntar: true };
  }
}

export const TEXTO_UBICACION: Record<'permiso' | 'servicio' | 'fallo', string> = porIdioma(() => ({
  permiso: t('Para buscar cerca de ti, permite que DoctorLodgment use tu ubicación. También puedes escribir una ciudad o mover el mapa.'),
  servicio: t('La ubicación del teléfono está desactivada. Actívala o escribe una ciudad.'),
  fallo: t('No se pudo saber dónde estás. Inténtalo de nuevo o escribe una ciudad.'),
}));
