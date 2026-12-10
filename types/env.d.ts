// Variables públicas de Expo (se incrustan en el bundle al compilar). Ver `.env.example`.
declare namespace NodeJS {
  interface ProcessEnv {
    /** desarrollo | pruebas | produccion. Sin valor: desarrollo con `expo start`, produccion en release. */
    EXPO_PUBLIC_APP_ENV?: string;
    /** URL base de la API, sin barra final. Ignorada en producción. */
    EXPO_PUBLIC_API_URL?: string;
  }
}
