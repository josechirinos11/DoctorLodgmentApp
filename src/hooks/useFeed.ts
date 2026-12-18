import { useCallback, useEffect, useRef, useState } from 'react';

import { publicacionesService } from '../services/publicaciones';
import type { Publicacion } from '../types';
import {
  esCursorInvalido, insertarArriba, mensajeErrorFeed, sinPublicacion, sustituir, unirPublicaciones,
} from '../utils/publicaciones';
import { sinAutor } from '../utils/moderacion';
import { useAlBloquear } from './useAlBloquear';

// Feed de publicaciones por cursor (F5.10 sobre GET /feed, F5.05), como useListaPublicaciones de
// la web (F5.06):
//   - primera página al montar y con `recargar` («tirar para refrescar»: las nuevas solo entran
//     pidiendo de nuevo la primera página) o `reintentar` tras un error;
//   - siguiente con `pedirMas` usando `nextCursor` (tras un error, solo con «Reintentar»);
//   - 400 CURSOR_INVALIDO al pedir más: se vuelve a la primera página con un aviso;
//   - `insertar` (la recién publicada, arriba), `actualizar` (editada) y `quitar` (borrada) sin recargar;
//   - `modificar(id, cambio)` aplica un cambio sobre la versión más reciente de una publicación
//     («me gusta» optimista y la respuesta que llega después, F5.11);
//   - al bloquear a alguien (F7.09) sus publicaciones desaparecen al momento.

export function useFeed() {
  const [publicaciones, setPublicaciones] = useState<Publicacion[]>([]);
  const [siguiente, setSiguiente] = useState<string | null>(null);
  const [descubrimiento, setDescubrimiento] = useState(false);
  const [cargada, setCargada] = useState(false); // ya hay una primera página
  const [cargando, setCargando] = useState(true);
  const [recargando, setRecargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [intento, setIntento] = useState(0);
  const [masCargando, setMasCargando] = useState(false);
  const [errorMas, setErrorMas] = useState<string | null>(null);

  const controlMas = useRef<AbortController | null>(null);
  // Versión de la primera página: una página siguiente pedida antes de recargar se descarta.
  const version = useRef(0);

  useEffect(() => {
    controlMas.current?.abort();
    setMasCargando(false);
    setErrorMas(null);
    version.current += 1;
    const control = new AbortController();
    setCargando(true);
    setError(null);
    publicacionesService
      .feed(null, control.signal)
      .then((pagina) => {
        if (control.signal.aborted) return;
        setPublicaciones(pagina.resultados);
        setSiguiente(pagina.nextCursor);
        setDescubrimiento(Boolean(pagina.descubrimiento));
        setCargada(true);
      })
      .catch((e) => {
        // Si falla al refrescar, se conserva lo que ya se veía (con el error encima).
        if (!control.signal.aborted) setError(mensajeErrorFeed(e));
      })
      .finally(() => {
        if (control.signal.aborted) return;
        setCargando(false);
        setRecargando(false);
      });
    return () => control.abort();
  }, [intento]);

  useEffect(() => () => controlMas.current?.abort(), []);

  const recargar = useCallback(() => {
    setAviso(null);
    setRecargando(true);
    setIntento((n) => n + 1);
  }, []);
  const reintentar = useCallback(() => {
    setAviso(null);
    setIntento((n) => n + 1);
  }, []);

  const pedirMas = useCallback((reintento: boolean) => {
    if (!cargada || cargando || masCargando || !siguiente || (errorMas && !reintento)) return;
    const deVersion = version.current;
    const control = new AbortController();
    controlMas.current = control;
    setMasCargando(true);
    setErrorMas(null);
    publicacionesService
      .feed(siguiente, control.signal)
      .then((pagina) => {
        if (control.signal.aborted || version.current !== deVersion) return;
        setPublicaciones((actuales) => unirPublicaciones(actuales, pagina.resultados));
        setSiguiente(pagina.nextCursor);
      })
      .catch((e) => {
        if (control.signal.aborted || version.current !== deVersion) return;
        if (esCursorInvalido(e)) {
          setAviso(mensajeErrorFeed(e));
          setIntento((n) => n + 1);
          return;
        }
        setErrorMas(mensajeErrorFeed(e));
      })
      .finally(() => {
        if (!control.signal.aborted && version.current === deVersion) setMasCargando(false);
      });
  }, [cargada, cargando, masCargando, siguiente, errorMas]);

  useAlBloquear((usuarioId) => setPublicaciones((lista) => sinAutor(lista, usuarioId)));

  const insertar = useCallback((p: Publicacion) => setPublicaciones((lista) => insertarArriba(lista, p)), []);
  const actualizar = useCallback((p: Publicacion) => setPublicaciones((lista) => sustituir(lista, p)), []);
  const quitar = useCallback((id: string) => setPublicaciones((lista) => sinPublicacion(lista, id)), []);
  const modificar = useCallback(
    (id: string, cambio: (p: Publicacion) => Publicacion) =>
      setPublicaciones((lista) => lista.map((p) => (p._id === id ? cambio(p) : p))),
    [],
  );

  return {
    publicaciones,
    hayMas: Boolean(siguiente),
    descubrimiento,
    cargada,
    cargando,
    recargando,
    error,
    aviso,
    masCargando,
    errorMas,
    recargar,
    reintentar,
    pedirMas,
    insertar,
    actualizar,
    quitar,
    modificar,
  };
}
