import { rutaParaEnlace } from '../src/services/enlaces';

// Enlaces que abren la app (F10.03): los de la web (https://app.doctorlodgment.com/…, enlaces
// universales de iOS y App Links de Android) se traducen a la pantalla de la app; los del esquema
// propio (doctorlodgment://…) siguen igual. Lógica en src/utils/enlaces.ts.
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }): string {
  try {
    return rutaParaEnlace(path, initial);
  } catch (error) {
    // Un fallo aquí cerraría la app: se abre sin más.
    console.warn('Enlace: no se pudo interpretar:', error);
    return initial ? '/' : '';
  }
}
