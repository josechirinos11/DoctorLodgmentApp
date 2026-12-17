import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef } from 'react';
import type { ListaSeguimiento } from '../../utils/seguir';

// Médicos y seguimiento (F5.12): directorio `/medicos` (screens/DoctorsScreen.tsx; con
// `?specialty=<código>` sale ya filtrado) y listas `/medicos/<id>/seguidores` y
// `/medicos/<id>/siguiendo` (screens/FollowListScreen.tsx). Deep links doctorlodgment://medicos...
// El perfil público de cada médico sigue en `/medico/<id>` (F1.17).

export const abrirMedicos = (opciones: { especialidad?: string } = {}) =>
  router.push({ pathname: '/medicos', params: opciones.especialidad ? { specialty: opciones.especialidad } : {} });

export const abrirListaSeguimiento = (id: string, lista: ListaSeguimiento) =>
  router.push({ pathname: lista === 'siguiendo' ? '/medicos/[id]/siguiendo' : '/medicos/[id]/seguidores', params: { id } });

export const abrirMedico = (id: string) => router.push({ pathname: '/medico/[id]', params: { id } });

// ── Cambios de seguimiento entre pantallas ────────────────────────────────────────────────────
// Al seguir o dejar de seguir a alguien, las pantallas montadas debajo (perfil, listas) lo aplican
// al volver a tener el foco, sin recargar todo. Cada cambio lleva un número creciente: cada
// pantalla solo aplica los posteriores a los que ya vio (nunca los de otra sesión anterior).
let version = 0;
const cambios = new Map<string, { following: boolean; v: number }>();

export function avisarCambioSeguimiento(id: string, following: boolean) {
  version += 1;
  cambios.set(id, { following, v: version });
}

// `alVolver(cambios)` recibe { id: following } con los cambios hechos desde la última vez que esta
// pantalla tuvo el foco (o se montó). Devuelve `marcarVistos` para no recibir los que hace ella misma.
export function useCambiosSeguimiento(alVolver: (cambiados: Record<string, boolean>) => void) {
  const visto = useRef(version);
  useFocusEffect(
    useCallback(() => {
      if (visto.current === version) return;
      const desde = visto.current;
      visto.current = version;
      const cambiados: Record<string, boolean> = {};
      for (const [id, c] of cambios) if (c.v > desde) cambiados[id] = c.following;
      alVolver(cambiados);
    }, [alVolver]),
  );
  return useCallback(() => {
    visto.current = version;
  }, []);
}
