import { useCallback, useEffect, useRef, useState } from 'react';

import { t } from '../i18n';
import { unirPaginas } from '../utils/busqueda';

// Lista paginada con scroll infinito (F4.09; mismo comportamiento que la búsqueda de
// alojamientos, F2.09): primera página cada vez que cambia `clave` (cancelando la anterior),
// página siguiente con `pedirMas` (tras un error, solo con «Reintentar»), «tirar para refrescar»
// con `recargar` y reintento tras un error con `reintentar`.
//   clave: identifica la consulta (p. ej. JSON de sus parámetros).
//   cargar(pagina, signal): pide una página a la API.
//   problema: si no es null, no se pide nada y se muestra como error (validación previa).
//   mensaje(error, porDefecto): texto de un error de la API.

export type Pagina<T> = { resultados: T[]; total: number; pagina: number; paginas: number };

type Opciones<T> = {
  clave: string;
  cargar: (pagina: number, signal: AbortSignal) => Promise<Pagina<T>>;
  problema?: string | null;
  mensaje: (error: unknown, porDefecto: string) => string;
  textoError?: string;
  textoErrorMas?: string;
};

export function useListaPaginada<T extends { _id: string }>({
  clave, cargar, problema = null, mensaje, textoError = t('No se pudo cargar la lista.'), textoErrorMas = t('No se pudieron cargar más resultados.'),
}: Opciones<T>) {
  const [datos, setDatos] = useState<Pagina<T> | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [intento, setIntento] = useState(0);
  const [recargando, setRecargando] = useState(false);
  const [masCargando, setMasCargando] = useState(false);
  const [errorMas, setErrorMas] = useState<string | null>(null);

  const cb = useRef({ cargar, mensaje });
  cb.current = { cargar, mensaje };
  const claveActual = useRef(clave);
  claveActual.current = clave;
  const controlMas = useRef<AbortController | null>(null);
  // Consulta a la que corresponden los datos mostrados.
  const claveDatos = useRef<string | null>(null);

  useEffect(() => {
    controlMas.current?.abort();
    setMasCargando(false);
    setErrorMas(null);
    if (problema) {
      setError(problema);
      setCargando(false);
      setRecargando(false);
      return undefined;
    }
    const control = new AbortController();
    setCargando(true);
    setError(null);
    cb.current
      .cargar(1, control.signal)
      .then((pagina) => {
        if (control.signal.aborted) return;
        claveDatos.current = clave;
        setDatos(pagina);
      })
      .catch((e) => {
        if (control.signal.aborted) return;
        // Si falla una consulta nueva, los datos de la anterior ya no valen (no se muestran
        // como si fueran su resultado); si falla al refrescar la misma, se conservan.
        if (claveDatos.current !== clave) {
          claveDatos.current = null;
          setDatos(null);
        }
        setError(cb.current.mensaje(e, textoError));
      })
      .finally(() => {
        if (control.signal.aborted) return;
        setCargando(false);
        setRecargando(false);
      });
    return () => control.abort();
  }, [clave, intento, problema, textoError]);

  useEffect(() => () => controlMas.current?.abort(), []);

  const pedirMas = useCallback((reintento: boolean) => {
    if (!datos || cargando || masCargando || (errorMas && !reintento) || datos.pagina >= datos.paginas) return;
    const deClave = clave;
    const control = new AbortController();
    controlMas.current = control;
    setMasCargando(true);
    setErrorMas(null);
    cb.current
      .cargar(datos.pagina + 1, control.signal)
      .then((pagina) => {
        if (control.signal.aborted || claveActual.current !== deClave) return;
        setDatos((d) => (d ? { ...pagina, resultados: unirPaginas(d.resultados, pagina.resultados) } : pagina));
      })
      .catch((e) => {
        if (!control.signal.aborted) setErrorMas(cb.current.mensaje(e, textoErrorMas));
      })
      .finally(() => {
        if (!control.signal.aborted) setMasCargando(false);
      });
  }, [datos, cargando, masCargando, errorMas, clave, textoErrorMas]);

  const reintentar = useCallback(() => setIntento((n) => n + 1), []);
  const recargar = useCallback(() => {
    setRecargando(true);
    setIntento((n) => n + 1);
  }, []);

  return { datos, cargando, error, recargando, masCargando, errorMas, pedirMas, reintentar, recargar };
}
