import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { detectarIdioma, fijarIdioma, idiomaActual, type Idioma } from '../i18n';
import { guardarIdioma, idiomasDelDispositivo, leerIdiomaGuardado } from '../i18n/dispositivo';

// Idioma de la app (F9.11). Al arrancar decide el idioma (el guardado → los del dispositivo →
// español) antes de pintar nada, y `cambiarIdioma` (selector de Ajustes) lo guarda y vuelve a montar
// toda la app (`key`), para que todas las pantallas, también las ya abiertas, salgan en el nuevo.
type ValorIdioma = {
  idioma: Idioma;
  cambiarIdioma: (nuevo: Idioma) => Promise<void>;
};

const IdiomaContext = createContext<ValorIdioma>({
  idioma: 'es',
  cambiarIdioma: async () => {},
});

export const useIdioma = () => useContext(IdiomaContext);

export function IdiomaProvider({ children }: { children: React.ReactNode }) {
  const [idioma, setIdioma] = useState<Idioma | null>(null);

  useEffect(() => {
    let vigente = true;
    void leerIdiomaGuardado().then((guardado) => {
      if (!vigente) return;
      fijarIdioma(detectarIdioma({ guardado, dispositivo: idiomasDelDispositivo() }));
      setIdioma(idiomaActual());
    });
    return () => { vigente = false; };
  }, []);

  const cambiarIdioma = useCallback(async (nuevo: Idioma) => {
    await guardarIdioma(nuevo);
    fijarIdioma(nuevo);
    setIdioma(idiomaActual());
  }, []);

  const valor = useMemo(() => (idioma ? { idioma, cambiarIdioma } : null), [idioma, cambiarIdioma]);

  // Hasta saber el idioma (una lectura del almacenamiento, instantánea) no se pinta nada: sigue
  // la pantalla de inicio (splash).
  if (!valor) return null;
  return (
    <IdiomaContext.Provider value={valor}>
      <React.Fragment key={valor.idioma}>{children}</React.Fragment>
    </IdiomaContext.Provider>
  );
}
