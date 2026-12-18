import { useCallback, useEffect, useRef, useState } from 'react';

import type { PaginaPublicaciones, Publicacion } from '../types';
import { sinAutor } from '../utils/moderacion';
import { useAlBloquear } from './useAlBloquear';
import { insertarArriba, sinPublicacion, sustituir, unirPublicaciones } from '../utils/publicaciones';

// Lista de publicaciones paginada por número de página (F5.13: publicaciones de un grupo,
// GET /groups/:id/posts?page=; sirve igual para GET /profiles/:id/posts). Mismo contrato que
// useFeed (F5.10/F5.11) para que la tarjeta y las pantallas se usen igual:
//   - primera página cada vez que cambia `clave` (cancelando la anterior), con `recargar` («tirar
//     para refrescar») o `reintentar` tras un error;
//   - siguiente con `pedirMas` (tras un error, solo con «Reintentar»); las páginas se unen sin
//     repetir (si se publica algo mientras tanto, la página siguiente puede traer una ya vista);
//   - `insertar` (la recién publicada, arriba), `actualizar`, `quitar` y `modificar(id, cambio)`
//     («me gusta» optimista) sin recargar;
//   - al bloquear a alguien (F7.09) sus publicaciones desaparecen al momento.

type Opciones = {
  clave: string;
  cargar: (pagina: number, signal: AbortSignal) => Promise<PaginaPublicaciones>;
  mensaje: (error: unknown) => string;
  // Con false no se pide nada (p. ej. mientras el grupo no se ha cargado).
  activa?: boolean;
};

export function usePublicacionesPaginadas({ clave, cargar, mensaje, activa = true }: Opciones) {
  const [publicaciones, setPublicaciones] = useState<Publicacion[]>([]);
  const [pagina, setPagina] = useState(0);
  const [paginas, setPaginas] = useState(0);
  const [cargada, setCargada] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [recargando, setRecargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [intento, setIntento] = useState(0);
  const [masCargando, setMasCargando] = useState(false);
  const [errorMas, setErrorMas] = useState<string | null>(null);

  const cb = useRef({ cargar, mensaje });
  cb.current = { cargar, mensaje };
  const controlMas = useRef<AbortController | null>(null);
  // Versión de la primera página: una página siguiente pedida antes de recargar se descarta.
  const version = useRef(0);
  const claveDatos = useRef<string | null>(null);

  useEffect(() => {
    controlMas.current?.abort();
    setMasCargando(false);
    setErrorMas(null);
    version.current += 1;
    if (!activa) return undefined;
    const control = new AbortController();
    setCargando(true);
    setError(null);
    cb.current
      .cargar(1, control.signal)
      .then((r) => {
        if (control.signal.aborted) return;
        claveDatos.current = clave;
        setPublicaciones(r.resultados ?? []);
        setPagina(r.pagina ?? 1);
        setPaginas(r.paginas ?? 1);
        setCargada(true);
      })
      .catch((e) => {
        if (control.signal.aborted) return;
        // Al refrescar la misma lista se conserva lo que ya se veía; si es otra, no.
        if (claveDatos.current !== clave) {
          claveDatos.current = null;
          setPublicaciones([]);
          setCargada(false);
        }
        setError(cb.current.mensaje(e));
      })
      .finally(() => {
        if (control.signal.aborted) return;
        setCargando(false);
        setRecargando(false);
      });
    return () => control.abort();
  }, [clave, intento, activa]);

  useEffect(() => () => controlMas.current?.abort(), []);

  const recargar = useCallback(() => {
    setRecargando(true);
    setIntento((n) => n + 1);
  }, []);
  const reintentar = useCallback(() => setIntento((n) => n + 1), []);

  const pedirMas = useCallback((reintento: boolean) => {
    if (!cargada || cargando || masCargando || pagina >= paginas || (errorMas && !reintento)) return;
    const deVersion = version.current;
    const control = new AbortController();
    controlMas.current = control;
    setMasCargando(true);
    setErrorMas(null);
    cb.current
      .cargar(pagina + 1, control.signal)
      .then((r) => {
        if (control.signal.aborted || version.current !== deVersion) return;
        setPublicaciones((actuales) => unirPublicaciones(actuales, r.resultados ?? []));
        setPagina(r.pagina ?? pagina + 1);
        setPaginas(r.paginas ?? paginas);
      })
      .catch((e) => {
        if (!control.signal.aborted && version.current === deVersion) setErrorMas(cb.current.mensaje(e));
      })
      .finally(() => {
        if (!control.signal.aborted && version.current === deVersion) setMasCargando(false);
      });
  }, [cargada, cargando, masCargando, pagina, paginas, errorMas]);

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
    hayMas: cargada && pagina < paginas,
    cargada,
    cargando,
    recargando,
    error,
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
