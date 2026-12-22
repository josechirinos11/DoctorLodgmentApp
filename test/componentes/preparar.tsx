// Preparación común de las pruebas de componentes (jest.config.js → setupFilesAfterEnv).
//
// Simula lo que en Jest no existe o no debe tocarse: el almacén seguro (memoria), AsyncStorage,
// la navegación de expo-router (funciones jest.fn que las pruebas pueden mirar) y el WebView de
// los mapas. La API se simula en cada prueba con `simularApi` (entorno.tsx).
import { configure } from '@testing-library/react-native';
import React from 'react';

// findBy*/waitFor esperan hasta 5 s (en el CI el primer pintado de cada fichero es lento).
configure({ asyncUtilTimeout: 5000 });

// expo-secure-store: un Map en memoria (`__almacen` para mirarlo en las pruebas).
jest.mock('expo-secure-store', () => {
  const almacen = new Map<string, string>();
  return {
    __almacen: almacen,
    WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'WHEN_UNLOCKED_THIS_DEVICE_ONLY',
    getItemAsync: jest.fn(async (clave: string) => almacen.get(clave) ?? null),
    setItemAsync: jest.fn(async (clave: string, valor: string) => { almacen.set(clave, valor); }),
    deleteItemAsync: jest.fn(async (clave: string) => { almacen.delete(clave); }),
  };
});

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

// expo-router: `router` y los hooks que usan las pantallas. `useFocusEffect` se comporta como un
// efecto (la pantalla «recibe el foco» al montarse). Los parámetros de ruta se fijan con
// `fijarParametros()` de entorno.tsx.
jest.mock('expo-router', () => {
  const ReactReal = jest.requireActual('react');
  const router = {
    push: jest.fn(),
    replace: jest.fn(),
    navigate: jest.fn(),
    back: jest.fn(),
    dismiss: jest.fn(),
    setParams: jest.fn(),
    canGoBack: jest.fn(() => true),
  };
  const estado = { parametros: {} as Record<string, string> };
  const navegacion = { setOptions: jest.fn(), addListener: jest.fn(() => () => {}), goBack: jest.fn() };
  return {
    __estado: estado,
    router,
    useRouter: () => router,
    useLocalSearchParams: () => estado.parametros,
    useGlobalSearchParams: () => estado.parametros,
    usePathname: () => '/',
    useNavigation: () => navegacion,
    // expo-router 58: avisar al salir con cambios (usePreventRemove) y foco de la pantalla.
    usePreventRemove: jest.fn(() => jest.fn()),
    useIsFocused: () => true,
    useFocusEffect: (efecto: () => void | (() => void)) => ReactReal.useEffect(efecto, [efecto]),
    Link: ({ children }: { children: React.ReactNode }) => children,
    Redirect: () => null,
    Stack: Object.assign(({ children }: { children?: React.ReactNode }) => children ?? null, { Screen: () => null }),
    Tabs: Object.assign(({ children }: { children?: React.ReactNode }) => children ?? null, { Screen: () => null }),
  };
});

// expo-notifications 58: el simulador de jest-expo no devuelve suscripciones con `remove()` y
// `setNotificationHandler` (que push.ts llama al cargarse) falla. En Jest no hay push.
jest.mock('expo-notifications', () => ({
  ...jest.requireActual('expo-notifications'),
  setNotificationHandler: jest.fn(),
}));

// Márgenes seguros fijos (sin SafeAreaProvider), como recomienda la propia librería.
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

// El WebView de los mapas (Leaflet) no se puede ejecutar en Jest: se pinta una caja vacía.
jest.mock('react-native-webview', () => {
  const { View } = jest.requireActual('react-native');
  const WebView = (props: object) => <View testID="webview-simulado" {...props} />;
  return { __esModule: true, default: WebView, WebView };
});

// @sentry/react-native (F9.10) es nativo: funciones vacías que las pruebas pueden mirar. Sin
// EXPO_PUBLIC_SENTRY_DSN la app ni siquiera las llama.
jest.mock('@sentry/react-native', () => ({
  init: jest.fn(),
  captureException: jest.fn(() => '0123456789abcdef0123456789abcdef'),
  setTag: jest.fn(),
}));

// Idioma (F9.11): las pruebas van en español (el dispositivo simulado dice es-ES y no hay idioma
// guardado). Para probar en inglés: `fijarIdioma('en')` de src/i18n antes de montar (y volver a
// 'es' al terminar; ver test/componentes/idiomas.test.tsx). `__guardado` para mirar lo guardado.
jest.mock('../../src/i18n/dispositivo', () => {
  const estado = { guardado: null as string | null };
  return {
    __estado: estado,
    idiomasDelDispositivo: jest.fn(() => ['es-ES']),
    leerIdiomaGuardado: jest.fn(async () => estado.guardado),
    guardarIdioma: jest.fn(async (idioma: string) => { estado.guardado = idioma; }),
  };
});

// Los avisos de la app (console.warn con describirError, y el de expo-notifications al cargarse
// fuera de una build) no ensucian la salida. Las pruebas pueden mirar `console.warn` (jest.Mock).
jest.spyOn(console, 'warn').mockImplementation(() => {});

afterEach(async () => {
  // Cada prueba empieza sin sesión: almacén vacío y sin token en memoria (sesion.ts lo cachea).
  const { almacenToken } = require('../../src/services/sesion');
  await almacenToken.borrar();
  const SecureStore = jest.requireMock('expo-secure-store');
  SecureStore.__almacen.clear();
  jest.requireMock('expo-router').__estado.parametros = {};
});
