// Configuración de Expo: parte de app.json y añade lo que depende de la build (F6.10, push).
//
// - Android necesita el google-services.json del proyecto de Firebase para recibir push (FCM). No
//   se sube al repo: en EAS va como variable de entorno de tipo archivo GOOGLE_SERVICES_JSON
//   (`eas env:create --name GOOGLE_SERVICES_JSON --type file ...`); en una build local basta con
//   dejarlo en la raíz de la app. Sin él la app compila igual, pero no obtiene token de push.
// - El projectId de EAS lo escribe `eas init` en app.json (extra.eas.projectId). Si no pudiera
//   escribirlo, vale también la variable EAS_PROJECT_ID. Sin projectId el push queda desactivado.
// - Errores (F9.10): la app los envía a Sentry si se compila con EXPO_PUBLIC_SENTRY_DSN (por perfil,
//   variable de EAS). La subida de source maps en la build solo se activa si además hay
//   SENTRY_AUTH_TOKEN (secreto de EAS), SENTRY_ORG y SENTRY_PROJECT: entonces se añade el plugin de
//   Sentry, que sube los mapas del bundle (y los símbolos nativos) con la misma versión y build que
//   la app. Sin ellos la build no intenta subir nada (no falla) y los errores llegan con la pila
//   sin traducir. SENTRY_URL cambia el servidor (por defecto la región UE, https://de.sentry.io/).
const fs = require('node:fs');
const path = require('node:path');

module.exports = ({ config }) => {
  const local = path.join(__dirname, 'google-services.json');
  const googleServicesFile = process.env.GOOGLE_SERVICES_JSON || (fs.existsSync(local) ? './google-services.json' : undefined);
  const projectId = config.extra?.eas?.projectId || process.env.EAS_PROJECT_ID?.trim() || undefined;
  const sentry = ['SENTRY_AUTH_TOKEN', 'SENTRY_ORG', 'SENTRY_PROJECT'].every((v) => process.env[v]?.trim());
  const pluginSentry = ['@sentry/react-native', {
    url: process.env.SENTRY_URL?.trim() || 'https://de.sentry.io/',
    organization: process.env.SENTRY_ORG?.trim(),
    project: process.env.SENTRY_PROJECT?.trim(),
  }];

  return {
    ...config,
    plugins: [...(config.plugins ?? []), ...(sentry ? [pluginSentry] : [])],
    android: { ...config.android, ...(googleServicesFile ? { googleServicesFile } : {}) },
    extra: {
      ...config.extra,
      ...(projectId ? { eas: { ...config.extra?.eas, projectId } } : {}),
    },
  };
};
