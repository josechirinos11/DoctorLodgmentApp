import * as Sentry from '@sentry/react-native';

import { ENTORNO } from '../config/entorno';
import { MAX_MIGAS, crearLimpiador, leerDsn, nuevoIdPeticion, type Evento, type Miga } from '../utils/capturaErrores';

// Captura de errores de la app (F9.10) con @sentry/react-native (región UE).
//
//   EXPO_PUBLIC_SENTRY_DSN  DSN del proyecto de la app en Sentry. Sin él (o mal escrito) no se inicia
//                           nada y la app no hace ninguna petición extra. Va por perfil de EAS.
//
// Recoge sola: los cierres inesperados nativos (Android/iOS), los errores de JavaScript sin capturar y
// las promesas rechazadas sin catch. Los fallos al pintar una pantalla los recoge el ErrorBoundary de
// `app/_layout.tsx` (PantallaFallo). La versión y la build salen de la app nativa
// (`com.doctorlodgment.app@<versión>+<build>`), las mismas con las que EAS sube los source maps.
// Qué se envía y qué no: `src/utils/capturaErrores.ts`.

const limpiador = crearLimpiador();
let activa = false;

export const capturaActiva = () => activa;

// Se llama una vez al cargar `app/_layout.tsx`, antes de pintar nada (las pruebas pasan el DSN).
export function iniciarCaptura(dsnConfigurado: string | undefined = process.env.EXPO_PUBLIC_SENTRY_DSN): boolean {
  if (activa) return true;
  const dsn = leerDsn(dsnConfigurado);
  if (!dsn) return false;
  try {
    Sentry.init({
      dsn,
      environment: ENTORNO,
      sendDefaultPii: false,
      // Sin sesiones (analítica de uso), rendimiento, perfiles, replay, capturas ni jerarquía de vistas
      // (llevarían textos de la pantalla).
      enableAutoSessionTracking: false,
      tracesSampleRate: undefined,
      attachScreenshot: false,
      attachViewHierarchy: false,
      enableCaptureFailedRequests: false,
      maxBreadcrumbs: MAX_MIGAS,
      beforeBreadcrumb: (miga, pista) =>
        limpiador.antesDeMiga(miga as Miga, pista as Parameters<typeof limpiador.antesDeMiga>[1]) as typeof miga | null,
      beforeSend: (evento, pista) => limpiador.antesDeEnviar(evento as unknown as Evento, pista) as unknown as typeof evento | null,
    });
    activa = true;
  } catch {
    activa = false;
  }
  return activa;
}

// Envía un error (nunca lanza). Devuelve el id del evento o null si la captura no está activa.
export function capturarError(error: unknown, origen = 'app'): string | null {
  if (!activa) return null;
  try {
    return Sentry.captureException(error, { tags: { origen } });
  } catch {
    return null;
  }
}

// Cabecera X-Request-Id propia de la app (`app-…`) para cada petición a la API, solo con la captura
// activa. La API la usa en su registro y en Sentry; la respuesta la devuelve y queda en las migas.
export const idPeticion = (): string | undefined => (activa ? nuevoIdPeticion() : undefined);
