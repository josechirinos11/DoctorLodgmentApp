import { useCallback, useState } from 'react';
import { Alert } from 'react-native';

import { publicacionesService } from '../services/publicaciones';
import { t } from '../i18n';
import type { Publicacion, Usuario } from '../types';
import {
  esPublicacionNoDisponible, mensajeErrorBorrar, puedeBorrarPublicacion, puedeEditarPublicacion, textoPublicacionNoDisponible,
} from '../utils/publicaciones';

// Menú «…» de una publicación en una lista (F5.10; sacado de HomeScreen en F5.13 para usarlo también
// en la página de un grupo): «Editar el texto» (solo el autor; abre `EditarPublicacion` con
// `editando`) y «Borrar» (el autor o un administrador, con confirmación). `quitar` la saca de la lista.
//   const acciones = useOpcionesPublicacion(user, quitar);
//   <TarjetaPublicacion alOpciones={puedeBorrarPublicacion(p, user) ? acciones.opciones : undefined} />
//   <EditarPublicacion publicacion={acciones.editando} alCerrar={acciones.cerrarEdicion} ... />
export function useOpcionesPublicacion(usuario: Usuario | null, quitar: (id: string) => void) {
  const [editando, setEditando] = useState<Publicacion | null>(null);
  const [borrando, setBorrando] = useState<string | null>(null);

  const borrar = useCallback(async (p: Publicacion) => {
    setBorrando(p._id);
    try {
      await publicacionesService.borrar(p._id);
      quitar(p._id);
    } catch (e) {
      if (esPublicacionNoDisponible(e)) {
        quitar(p._id);
        Alert.alert(t('Publicación'), textoPublicacionNoDisponible());
      } else {
        Alert.alert(t('No se pudo borrar'), mensajeErrorBorrar(e));
      }
    } finally {
      setBorrando(null);
    }
  }, [quitar]);

  const opciones = useCallback((p: Publicacion) => {
    const acciones: { text: string; style?: 'cancel' | 'destructive'; onPress?: () => void }[] = [];
    if (puedeEditarPublicacion(p, usuario)) acciones.push({ text: t('Editar el texto'), onPress: () => setEditando(p) });
    if (puedeBorrarPublicacion(p, usuario)) {
      acciones.push({
        text: t('Borrar'),
        style: 'destructive',
        onPress: () => Alert.alert(
          t('Borrar la publicación'),
          t('Se borrará con sus fotos, «me gusta» y comentarios. No se puede deshacer.'),
          [
            { text: t('Cancelar'), style: 'cancel' },
            { text: t('Borrar'), style: 'destructive', onPress: () => { borrar(p); } },
          ],
        ),
      });
    }
    acciones.push({ text: t('Cancelar'), style: 'cancel' });
    Alert.alert(t('Publicación'), undefined, acciones, { cancelable: true });
  }, [usuario, borrar]);

  const cerrarEdicion = useCallback(() => setEditando(null), []);

  return { opciones, borrando, editando, cerrarEdicion };
}
