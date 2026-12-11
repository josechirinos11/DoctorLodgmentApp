import { router } from 'expo-router';
import { Alert } from 'react-native';
import type { AlojamientoConAnfitrion } from '../../types';

// Navegación desde la búsqueda (F2.09).
//
// El detalle del alojamiento es F2.10: cuando exista su pantalla en `app/alojamiento/[id].tsx`
// (deep link doctorlodgment://alojamiento/<id>), basta con poner DETALLE_DISPONIBLE a true. Hasta
// entonces, la tarjeta avisa y ofrece ver el perfil del anfitrión (F1.17), que sí existe.
export const DETALLE_DISPONIBLE = false;
export const rutaAlojamiento = (id: string) => `/alojamiento/${encodeURIComponent(id)}`;

export const abrirAnfitrion = (id: string) => router.push(`/medico/${id}`);

export function abrirAlojamiento(alojamiento: AlojamientoConAnfitrion) {
  if (DETALLE_DISPONIBLE) {
    // Ruta aún sin pantalla: con typedRoutes no se puede escribir literal hasta que exista.
    router.push(rutaAlojamiento(alojamiento._id) as Parameters<typeof router.push>[0]);
    return;
  }
  const hostId = typeof alojamiento.host === 'object' && alojamiento.host ? alojamiento.host._id : null;
  Alert.alert(
    alojamiento.title || 'Alojamiento',
    'Muy pronto podrás ver aquí el detalle del alojamiento y solicitar la estancia. Mientras tanto, puedes ver el perfil del anfitrión.',
    [
      { text: 'Cerrar', style: 'cancel' },
      ...(hostId ? [{ text: 'Ver anfitrión', onPress: () => abrirAnfitrion(hostId) }] : []),
    ],
  );
}
