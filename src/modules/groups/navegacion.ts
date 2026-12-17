import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef } from 'react';
import type { Grupo } from '../../types';

// Grupos por especialidad (F5.13): listado `/grupos` (screens/GroupsScreen.tsx; con `?mine=1` sale
// solo con los míos), página del grupo `/grupos/<id>` (screens/GroupScreen.tsx) y sus miembros
// `/grupos/<id>/miembros` (screens/GroupMembersScreen.tsx). Deep links doctorlodgment://grupos...

export const abrirGrupos = (opciones: { soloMios?: boolean } = {}) =>
  router.push({ pathname: '/grupos', params: opciones.soloMios ? { mine: '1' } : {} });

export const rutaGrupo = (id: string) => `/grupos/${encodeURIComponent(id)}` as const;

// Si se abre desde una lista, el grupo que ya se ve se pinta al momento (luego se recarga).
const vistos = new Map<string, Grupo>();
export function abrirGrupo(id: string, grupo?: Grupo) {
  if (grupo) vistos.set(id, grupo);
  router.push({ pathname: '/grupos/[id]', params: { id } });
}
export const tomarGrupoVisto = (id: string): Grupo | null => {
  const g = vistos.get(id) ?? null;
  vistos.delete(id);
  return g;
};

export const abrirMiembrosGrupo = (id: string) => router.push({ pathname: '/grupos/[id]/miembros', params: { id } });

// ── Cambios de membresía entre pantallas ──────────────────────────────────────────────────────
// Al unirse o salir de un grupo, las pantallas montadas debajo (listado, Inicio) lo aplican al volver
// a tener el foco, sin recargar todo. Cada cambio lleva un número creciente: cada pantalla solo aplica
// los posteriores a los que ya vio (como el seguimiento de médicos, F5.12).
let version = 0;
const cambios = new Map<string, { grupo: Grupo; v: number }>();

export function avisarCambioGrupo(grupo: Grupo) {
  version += 1;
  cambios.set(grupo._id, { grupo, v: version });
}

// `alVolver(cambiados)` recibe { id: grupo } con los cambios hechos desde la última vez que esta
// pantalla tuvo el foco (o se montó). Devuelve `marcarVistos` para no recibir los que hace ella misma.
export function useCambiosGrupos(alVolver: (cambiados: Record<string, Grupo>) => void) {
  const visto = useRef(version);
  useFocusEffect(
    useCallback(() => {
      if (visto.current === version) return;
      const desde = visto.current;
      visto.current = version;
      const cambiados: Record<string, Grupo> = {};
      for (const [id, c] of cambios) if (c.v > desde) cambiados[id] = c.grupo;
      alVolver(cambiados);
    }, [alVolver]),
  );
  return useCallback(() => {
    visto.current = version;
  }, []);
}
