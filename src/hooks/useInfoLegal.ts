import { useCallback, useEffect, useState } from 'react';

import { legalService } from '../services/legal';
import type { InfoLegal } from '../types';
import { infoLegal } from '../utils/legal';

// Textos legales vigentes (GET /legal, F8.03) para el registro, la pantalla de aceptación y los
// enlaces de Ajustes/Privacidad (F8.07). Una petición por ejecución de la app (la API la cachea
// 5 minutos); si falla se olvida para reintentar y mientras tanto se usan las URL de la portada
// (sin versiones: sin ellas no se puede aceptar).
let cache: Promise<InfoLegal> | null = null;
function cargarInfoLegal(forzar = false): Promise<InfoLegal> {
  if (!cache || forzar) {
    cache = legalService.info().then(infoLegal, (e) => {
      cache = null;
      throw e;
    });
  }
  return cache;
}

type Estado = { info: InfoLegal; cargando: boolean; error: unknown };

// { info, cargando, error, recargar }. `recargar()` (tras un 409 VERSION_LEGAL_DESACTUALIZADA o al
// pulsar «Reintentar») pide otra vez las versiones y devuelve la info nueva (null si falla).
export function useInfoLegal() {
  const [estado, setEstado] = useState<Estado>({ info: infoLegal(null), cargando: true, error: null });

  useEffect(() => {
    let vivo = true;
    cargarInfoLegal().then(
      (info) => { if (vivo) setEstado({ info, cargando: false, error: null }); },
      (error) => { if (vivo) setEstado((e) => ({ ...e, cargando: false, error })); },
    );
    return () => { vivo = false; };
  }, []);

  const recargar = useCallback(async (): Promise<InfoLegal | null> => {
    setEstado((e) => ({ ...e, cargando: true, error: null }));
    try {
      const info = await cargarInfoLegal(true);
      setEstado({ info, cargando: false, error: null });
      return info;
    } catch (error) {
      setEstado((e) => ({ ...e, cargando: false, error }));
      return null;
    }
  }, []);

  return { ...estado, recargar };
}
