// Resolución de importaciones para `npm run test:logica` (node --test con --experimental-strip-types):
// en la app los imports relativos van sin extensión (`../i18n`, `./en/comun`), como los resuelve
// Metro; Node necesita la ruta exacta. Si no encuentra el módulo, prueba `.ts`, `.tsx` e `/index.ts`.
export async function resolve(especificador, contexto, siguiente) {
  try {
    return await siguiente(especificador, contexto);
  } catch (error) {
    if (!/^\.{1,2}\//.test(especificador) || /\.\w+$/.test(especificador)) throw error;
    for (const fin of ['.ts', '.tsx', '/index.ts']) {
      try { return await siguiente(especificador + fin, contexto); } catch { /* siguiente opción */ }
    }
    throw error;
  }
}
