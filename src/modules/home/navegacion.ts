import { router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import type { Publicacion } from '../../types';

// Publicar (F5.10): pantalla modal `screens/NewPostScreen.tsx` en la ruta `app/publicar.tsx`
// (deep link doctorlodgment://publicar). Con `evento` o `grupo` (ids) sale ya asociada: sirve para
// publicar desde el detalle de un evento (F4.x) o la página de un grupo (F5.13).
export const abrirPublicar = (opciones: { evento?: string; grupo?: string } = {}) =>
  router.push({ pathname: '/publicar', params: opciones });

// La publicación recién creada se entrega al feed, que la pone arriba sin recargar al volver a
// tener el foco (como `alPublicar` de la web). Solo se toma una vez.
let pendiente: Publicacion | null = null;
export const entregarPublicacion = (p: Publicacion) => {
  pendiente = p;
};
export const tomarPublicacionNueva = (): Publicacion | null => {
  const p = pendiente;
  pendiente = null;
  return p;
};

// En una lista de publicaciones: `insertar` recibe la recién publicada al volver a la pantalla.
export function useRecibirPublicacion(insertar: (p: Publicacion) => void) {
  useFocusEffect(
    useCallback(() => {
      const nueva = tomarPublicacionNueva();
      if (nueva) insertar(nueva);
    }, [insertar]),
  );
}
