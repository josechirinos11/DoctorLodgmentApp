import { router } from 'expo-router';
import { Alert } from 'react-native';
import { t } from '../../i18n';
import type { AlojamientoConAnfitrion } from '../../types';

// Navegación desde la búsqueda (F2.09) y demás listados de alojamientos.
//
// Detalle del alojamiento (F2.10): app/alojamiento/[id].tsx (deep link doctorlodgment://alojamiento/<id>).
// DETALLE_DISPONIBLE se deja como interruptor: a false, la tarjeta avisa y ofrece ver el perfil
// del anfitrión (F1.17) en lugar de abrir el detalle.
export const DETALLE_DISPONIBLE = true;
export const rutaAlojamiento = (id: string) => `/alojamiento/${encodeURIComponent(id)}` as const;

export const abrirAnfitrion = (id: string) => router.push(`/medico/${id}`);

export function abrirAlojamiento(alojamiento: AlojamientoConAnfitrion) {
  if (DETALLE_DISPONIBLE) {
    router.push(rutaAlojamiento(alojamiento._id));
    return;
  }
  const hostId = typeof alojamiento.host === 'object' && alojamiento.host ? alojamiento.host._id : null;
  Alert.alert(
    alojamiento.title || t('Alojamiento'),
    t('Muy pronto podrás ver aquí el detalle del alojamiento y solicitar la estancia. Mientras tanto, puedes ver el perfil del anfitrión.'),
    [
      { text: t('Cerrar'), style: 'cancel' },
      ...(hostId ? [{ text: t('Ver anfitrión'), onPress: () => abrirAnfitrion(hostId) }] : []),
    ],
  );
}
