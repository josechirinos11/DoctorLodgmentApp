import { useCallback, useEffect, useState } from 'react';

import { especialidadesService } from '../services/especialidades';
import type { Especialidad } from '../types';

// Catálogo de especialidades (GET /specialties) para una pantalla: `lista` es null mientras
// carga o si falló (`error`); `reintentar` lo vuelve a pedir.
export function useEspecialidades() {
  const [lista, setLista] = useState<Especialidad[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    let vivo = true;
    setError(null);
    especialidadesService
      .listar()
      .then((datos) => vivo && setLista(datos))
      .catch((e) => vivo && setError(e));
    return () => {
      vivo = false;
    };
  }, [intento]);

  const reintentar = useCallback(() => setIntento((n) => n + 1), []);
  return { lista, error, reintentar };
}
