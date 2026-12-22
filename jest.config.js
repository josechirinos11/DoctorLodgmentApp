// Pruebas de componentes y pantallas (F9.09): jest-expo + React Native Testing Library.
//
// - `npm run test:logica`: lógica pura con `node --test` (test/*.test.mjs, sin React Native).
// - `npm run test:componentes`: este Jest, SOLO con test/componentes/**/*.test.tsx (la API
//   siempre simulada con `simularApi` de test/componentes/entorno.tsx: nunca hay red).
// `npm test` ejecuta las dos.
module.exports = {
  preset: 'jest-expo',
  roots: ['<rootDir>/test/componentes'],
  testMatch: ['**/*.test.tsx'],
  setupFilesAfterEnv: ['<rootDir>/test/componentes/preparar.tsx'],
  // Igual que la guía de Expo: se transforman los paquetes de React Native/Expo que se publican sin compilar.
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@sentry/react-native|native-base|react-native-svg)',
  ],
  clearMocks: true,
};
