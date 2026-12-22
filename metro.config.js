// Metro (F9.10): la configuración por defecto de Expo con la de Sentry, que añade a cada bundle un
// «debug ID» para que Sentry encuentre su source map (subido en las builds de EAS si hay
// SENTRY_AUTH_TOKEN; ver app.config.js). Sin Sentry configurado no cambia nada más.
const { getSentryExpoConfig } = require('@sentry/react-native/metro');

module.exports = getSentryExpoConfig(__dirname);
