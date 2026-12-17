// Configuración de Expo: parte de app.json y añade lo que depende de la build (F6.10, push).
//
// - Android necesita el google-services.json del proyecto de Firebase para recibir push (FCM). No
//   se sube al repo: en EAS va como variable de entorno de tipo archivo GOOGLE_SERVICES_JSON
//   (`eas env:create --name GOOGLE_SERVICES_JSON --type file ...`); en una build local basta con
//   dejarlo en la raíz de la app. Sin él la app compila igual, pero no obtiene token de push.
// - El projectId de EAS lo escribe `eas init` en app.json (extra.eas.projectId). Si no pudiera
//   escribirlo, vale también la variable EAS_PROJECT_ID. Sin projectId el push queda desactivado.
const fs = require('node:fs');
const path = require('node:path');

module.exports = ({ config }) => {
  const local = path.join(__dirname, 'google-services.json');
  const googleServicesFile = process.env.GOOGLE_SERVICES_JSON || (fs.existsSync(local) ? './google-services.json' : undefined);
  const projectId = config.extra?.eas?.projectId || process.env.EAS_PROJECT_ID?.trim() || undefined;

  return {
    ...config,
    android: { ...config.android, ...(googleServicesFile ? { googleServicesFile } : {}) },
    extra: {
      ...config.extra,
      ...(projectId ? { eas: { ...config.extra?.eas, projectId } } : {}),
    },
  };
};
