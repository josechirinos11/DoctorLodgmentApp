// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', '.expo/*', 'src/components/mapa/leaflet.generado.ts'],
  },
  // Expo SDK 58 (eslint-config-expo 58) trae las reglas nuevas de eslint-plugin-react-hooks pensadas
  // para React Compiler. La app no usa React Compiler y el código es anterior: se dejan apagadas
  // (pasarlas a error exige revisar ~60 efectos y refs; ver el plan de tiendas, C1).
  {
    rules: {
      'react-hooks/set-state-in-effect': 'off',
      'react-hooks/refs': 'off',
      'react-hooks/globals': 'off',
      // TypeScript ya comprueba los nombres de los espacios importados (falla con los enum de
      // expo-notifications reexportados).
      'import/namespace': 'off',
    },
  },
  {
    files: ['app.config.js'],
    languageOptions: { globals: { __dirname: 'readonly', require: 'readonly', module: 'writable', process: 'readonly' } },
  },
  {
    // Pruebas: los `jest.mock` necesitan `require` dentro de la fábrica, y las de lógica agrupan
    // los imports por zona.
    files: ['test/**'],
    rules: {
      '@typescript-eslint/no-require-imports': 'off',
      'import/first': 'off',
    },
  },
]);
