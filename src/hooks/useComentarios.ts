import { useCallback, useEffect, useRef, useState } from 'react';

import { publicacionesService } from '../services/publicaciones';
import { sinAutor } from '../utils/moderacion';
import { useAlBloquear } from './useAlBloquear';
import type { Comentario } from '../types';
import { mensajeErrorComentarios, paginaSiguienteComentarios, unirComentarios } from '../utils/publicaciones';

// Comentarios de una publicación (F5.11 sobre GET /posts/:id/comments, F5.03), como el componente
// `Comentarios` de la web (F5.07):
//   - la primera página al montar; «Ver comentarios anteriores» pide la página que contiene el
//     siguiente que falta (`paginaSiguienteComentarios`) y une por _id, porque lo que uno añade o
//     borra desplaza las páginas de la API;
//   - `anadir` (el recién publicado, arriba) y `quitar` (borrado) sin recargar;
//   - `alCambiarContador` recibe { total } al cargar y { delta } al añadir/borrar, para mantener al
//     día `commentsCount` de la publicación;
//   - al bloquear a alguien (F7.09) sus comentarios desaparecen al momento (y bajan los contadores).

type CambioContador = { delta?: number; total?: number };

export function useComentarios(postId: string, alCambiarContador?: (cambio: CambioContador) => void) {
  const [comentarios, setComentarios] = useState<Comentario[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [noDisponible, setNoDisponible] = useState(false); // 404: la publicación ya no está

  const control = useRef<AbortController | null>(null);
  const cargados = useRef(0);
  cargados.current = comentarios.length;
  const contador = useRef(alCambiarContador);
  contador.current = alCambiarContador;

  const cargar = useCallback(async (desdeCero: boolean) => {
    control.current?.abort();
    const c = new AbortController();
    control.current = c;
    setCargando(true);
    setError(null);
    try {
      const pagina = await publicacionesService.comentarios(postId, paginaSiguienteComentarios(desdeCero ? 0 : cargados.current), c.signal);
      if (c.signal.aborted) return;
      setComentarios((actuales) => (desdeCero ? pagina.resultados : unirComentarios(actuales, pagina.resultados)));
      setTotal(pagina.total);
      if (Number.isFinite(pagina.total)) contador.current?.({ total: pagina.total });
    } catch (e) {
      if (c.signal.aborted) return;
      if ((e as { status?: number } | null)?.status === 404) setNoDisponible(true);
      setError(mensajeErrorComentarios(e));
    } finally {
      if (!c.signal.aborted) setCargando(false);
    }
  }, [postId]);

  useEffect(() => {
    cargar(true);
    return () => control.current?.abort();
  }, [cargar]);

  const anadir = useCallback((c: Comentario) => {
    setComentarios((lista) => [c, ...lista.filter((x) => x._id !== c._id)]);
    setTotal((t) => (t ?? 0) + 1);
    contador.current?.({ delta: 1 });
  }, []);

  const quitar = useCallback((id: string) => {
    setComentarios((lista) => lista.filter((x) => x._id !== id));
    setTotal((t) => Math.max(0, (t ?? 1) - 1));
    contador.current?.({ delta: -1 });
  }, []);

  useAlBloquear((usuarioId) => {
    const quitados = comentarios.length - sinAutor(comentarios, usuarioId).length;
    if (!quitados) return;
    setComentarios((lista) => sinAutor(lista, usuarioId));
    setTotal((t) => Math.max(0, (t ?? quitados) - quitados));
    contador.current?.({ delta: -quitados });
  });

  const verMas = useCallback(() => cargar(false), [cargar]);
  const reintentar = useCallback(() => cargar(cargados.current === 0), [cargar]);

  const hayMas = total !== null && comentarios.length < total;
  return {
    comentarios,
    total,
    cargando,
    error,
    noDisponible,
    hayMas,
    quedan: total !== null ? Math.max(0, total - comentarios.length) : 0,
    verMas,
    reintentar,
    anadir,
    quitar,
  };
}
