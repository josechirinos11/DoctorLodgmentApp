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

// ── Detalle de una publicación con sus comentarios (F5.11) ────────────────────────────────────
// Ruta `app/publicacion/[id].tsx` (deep link doctorlodgment://publicacion/<id>; servirá para los
// avisos de «me gusta»/comentario, F6.11), pantalla `screens/PostDetailScreen.tsx`. Si se abre desde
// una lista, la publicación que ya se ve se pasa para pintarla al momento (luego se recarga).
// `comentar`: abre el teclado para escribir (desde el botón «Comentar» de una sin comentarios).
const vistas = new Map<string, Publicacion>();
export const rutaPublicacion = (id: string) => `/publicacion/${encodeURIComponent(id)}` as const;
export function abrirPublicacion(p: Publicacion, opciones: { comentar?: boolean } = {}) {
  vistas.set(p._id, p);
  router.push({ pathname: '/publicacion/[id]', params: { id: p._id, ...(opciones.comentar ? { comentar: '1' } : {}) } });
}
export const tomarPublicacionVista = (id: string): Publicacion | null => {
  const p = vistas.get(id) ?? null;
  vistas.delete(id);
  return p;
};

// Cambios hechos en el detalle («me gusta», número de comentarios, o que ya no existe): las listas
// montadas debajo los aplican al volver a tener el foco, sin recargar. `null` = quitarla.
const cambios = new Map<string, Publicacion | null>();
export const avisarCambioPublicacion = (p: Publicacion) => {
  cambios.set(p._id, p);
};
export const avisarPublicacionQuitada = (id: string) => {
  cambios.set(id, null);
};

// En una lista de publicaciones: aplica los cambios pendientes al volver a la pantalla. Si hay
// varias listas montadas a la vez, la primera que recibe el foco se los queda.
export function useRecibirCambiosPublicaciones(actualizar: (p: Publicacion) => void, quitar: (id: string) => void) {
  useFocusEffect(
    useCallback(() => {
      if (cambios.size === 0) return;
      const pendientes = [...cambios.entries()];
      cambios.clear();
      for (const [id, p] of pendientes) {
        if (p) actualizar(p);
        else quitar(id);
      }
    }, [actualizar, quitar]),
  );
}
