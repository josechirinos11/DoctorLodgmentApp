import { Platform } from 'react-native';

// Única fuente de la URL de la API de la app.
//
// Se configura con variables públicas de Expo (`EXPO_PUBLIC_*`), que se incrustan en el
// bundle al compilar: ver `.env.example`.
//
// - desarrollo (`npx expo start`): `EXPO_PUBLIC_API_URL`, o si no hay, la API local por
//   defecto del emulador o simulador (`http://10.0.2.2:3000` en Android, `http://localhost:3000`
//   en iOS y web).
// - pruebas (`EXPO_PUBLIC_APP_ENV=pruebas`): `EXPO_PUBLIC_API_URL`, obligatoria.
// - produccion: SIEMPRE la API de producción. Una build de release (sin `__DEV__`) es
//   producción salvo que se marque explícitamente como pruebas, así un `.env` de desarrollo
//   nunca puede colarse en una build publicada.

export type Entorno = 'desarrollo' | 'pruebas' | 'produccion';

export const URL_API_PRODUCCION = 'https://api.doctorlodgment.com';

const URL_API_LOCAL = Platform.OS === 'android' ? 'http://10.0.2.2:3000' : 'http://localhost:3000';

function leerEntorno(): Entorno {
  const pedido = process.env.EXPO_PUBLIC_APP_ENV?.trim().toLowerCase();
  if (pedido === 'pruebas') return 'pruebas';
  if (!__DEV__) return 'produccion';
  return pedido === 'produccion' ? 'produccion' : 'desarrollo';
}

function limpiarUrl(url: string | undefined): string {
  return (url ?? '').trim().replace(/\/+$/, '');
}

function resolverUrlApi(entorno: Entorno): string {
  const configurada = limpiarUrl(process.env.EXPO_PUBLIC_API_URL);
  if (entorno === 'produccion') return URL_API_PRODUCCION;
  if (entorno === 'pruebas') {
    if (!configurada) {
      throw new Error('Falta EXPO_PUBLIC_API_URL: es obligatoria en el entorno de pruebas.'); // i18n-ignorar (error de configuración de la build)
    }
    return configurada;
  }
  return configurada || URL_API_LOCAL;
}

export const ENTORNO: Entorno = leerEntorno();
export const API_URL: string = resolverUrlApi(ENTORNO);
