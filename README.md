# Doctor Lodgment App

Aplicación móvil (Expo / React Native) de DoctorLodgment: la red de médicos para encontrar alojamiento cerca de su hospital, compartir novedades, ir a congresos y hablar entre colegas.

![Logo Doctor Lodgment](./assets/images/logo.jpeg)

## Tecnologías

- Expo SDK 58, React Native 0.88 (nueva arquitectura), React 19.3, TypeScript 6
- Android: `targetSdk` 36 / `compileSdk` 37 (Google Play exige API 36 desde el 31-08-2026); iOS: se compila con Xcode 26 o posterior (Apple exige el SDK de iOS 26 desde el 28-04-2026)
- Expo Router (rutas por archivos en `app/`)
- API: `DoctorLodgmentNODEjs`

## Arrancar en local

```bash
npm install
cp .env.example .env    # y ajusta EXPO_PUBLIC_API_URL
npx expo start          # y abrir en Expo Go, emulador Android o simulador iOS (o en una build de desarrollo, ver «Builds (EAS)»)
npx expo start --go     # forzar Expo Go (con expo-dev-client instalado, `expo start` abre la build de desarrollo)
```

### Entornos y URL de la API

La URL de la API sale solo de `src/config/entorno.ts`, que lee dos variables públicas de Expo (en `.env` o en el entorno al compilar):

| Entorno | Cuándo | URL de la API |
|---|---|---|
| `desarrollo` | `npx expo start` sin `EXPO_PUBLIC_APP_ENV` | `EXPO_PUBLIC_API_URL`, o `http://10.0.2.2:3000` (Android) / `http://localhost:3000` (iOS y web) |
| `pruebas` | `EXPO_PUBLIC_APP_ENV=pruebas` | `EXPO_PUBLIC_API_URL` (obligatoria) |
| `produccion` | `EXPO_PUBLIC_APP_ENV=produccion` o cualquier build de release que no sea de pruebas | siempre `https://api.doctorlodgment.com` |

`.env.example` explica qué URL usar en emulador Android, simulador iOS y móvil físico. Tras cambiar el `.env`, reinicia con `npx expo start --clear`.

La guía completa del entorno local (API, MongoDB, datos de ejemplo) está en `DoctorLodgment_VPS/docs/desarrollo-local/`.

## Comprobaciones

```bash
npx tsc --noEmit                           # tipos
npm run lint                               # ESLint (expo lint)
npm test                                   # todas las pruebas (las dos de abajo)
npm run test:logica                        # lógica pura con node --test (test/*.test.mjs)
npm run test:componentes                   # sesión, servicios y pantallas con Jest (test/componentes/**/*.test.tsx)
npm run i18n                               # textos sin traducir o sin traducción al inglés (también en npm test)
npm run auditar:medidas                    # controles con altos sueltos en vez de Medidas (también en npm test)
npx expo export --platform android         # el bundle compila (sale en dist/, ignorado por git)
```

### Pruebas de componentes y pantallas

`jest-expo` + React Native Testing Library (`jest.config.js`). La API **siempre** va simulada (no hay red) y la sesión es la real (`AuthProvider` y el cliente `api` de `src/services/sesion.ts` con sus interceptores):

- `test/componentes/preparar.tsx`: simula `expo-secure-store` (memoria), AsyncStorage, `expo-router` (`router.push/replace/back` son `jest.fn`), los márgenes seguros y el WebView de los mapas.
- `test/componentes/entorno.tsx`: `simularApi({ 'GET /ruta/:id': cuerpo | respuesta(status, cuerpo) | SIN_RED | (peticion) => ... })` (adaptador de axios; `api.de(metodo, ruta)`, `api.noSimuladas`), `montar(<Pantalla />, { usuario, rutas, parametros })` (con `usuario` deja un token y simula `GET /auth/profile`) y `usuarioDePrueba()`.
- Pantallas cubiertas (`test/componentes/pantallas/`): inicio de sesión, registro, cambiar contraseña, «Mis estancias» y perfil público. Si cambias sus textos o su comportamiento, actualiza su prueba.
- Los ficheros de Jest son `.tsx` dentro de `test/componentes/` (así `node --test` no los recoge). Los catálogos que la app cachea por módulo (`/specialties`, `/legal`) se piden una vez por fichero de pruebas.

## Idiomas (F9.11)

La app está en **español e inglés** (inglés británico), con los mismos criterios y traducciones que la web (F9.08), sin librería externa:

- `src/i18n/index.ts`: el texto en español **es** la clave. `t('Guardar cambios')`, variables con llaves `t('Hola, {nombre}', { nombre })` (nunca `${}` en la clave), plurales `tn(n, '{n} noche', '{n} noches')`; frases con partes de React (negritas, enlaces) con `tx()` de `src/i18n/react.tsx`. Fechas sin `Intl` (Hermes): `mesCorto`, `mesLargo`, `diaSemanaCorto`; decimales con `numeroDecimal`; ordenar con `compararTextos`.
- Diccionario de inglés por zonas en `src/i18n/en/` (comun, cuenta, alojamientos, estancias, eventos, social, mensajes). Los errores de la API se traducen por su `code` (`src/i18n/en/erroresApi.ts`, copia de la web): `ErrorApi.message` ya sale traducido y el texto original queda en `ErrorApi.textoApi`. Un `code` nuevo en la API → añadirlo aquí y en la web.
- Idioma: el elegido en **Ajustes → Idioma** (se guarda en el dispositivo); si no, el del móvil (`expo-localization`, módulo nativo); si no es español ni inglés, español. Al cambiarlo se vuelve a montar toda la app (`src/context/IdiomaContext.tsx`). Por eso **`t()` nunca se llama al cargar un módulo**: las constantes con textos van en funciones o en `porIdioma(() => ({ … }))`.
- Textos de permisos de iOS y nombre de la app por idioma: `locales/es.json` y `locales/en.json` (`expo.locales` de `app.json`; se aplican en la build nativa).
- `npm run i18n` (y `npm test`, vía `test/i18n.test.mjs`) revisa todo el código con el compilador de TypeScript: cada `t()` tiene traducción con las mismas `{llaves}`, ningún `t()` se ejecuta al cargar un módulo y no quedan textos visibles sin traducir (texto en JSX, `placeholder`, `accessibilityLabel`, `Alert.alert`…). Si una cadena que parece española no es texto visible (un `code`, un valor que se envía a la API), se marca con `// i18n-ignorar` en su línea.
- Pruebas: las de componentes van en español (`preparar.tsx` simula un dispositivo `es-ES`); para probar en inglés, `fijarIdioma('en')` antes de montar y volver a `'es'` al terminar (ver `test/componentes/idiomas.test.tsx`).

## Permisos y privacidad (F10.01)

La app solo pide estos permisos, siempre en el momento de usarlos:

| Permiso | Cuándo se pide | iOS (`Info.plist`) | Android |
|---|---|---|---|
| Cámara | Al elegir «Hacer foto» (perfil, documentos, alojamientos, chat, publicaciones) | `NSCameraUsageDescription` (plugin `expo-image-picker`) | `CAMERA` |
| Fotos | Solo en sistemas antiguos: el selector de fotos del sistema no necesita permiso | `NSPhotoLibraryUsageDescription` | ninguno (selector de fotos de Android) |
| Ubicación mientras se usa | Al pulsar «Cerca de mí» (no se guarda) | `NSLocationWhenInUseUsageDescription` (plugin `expo-location`, sin «siempre») | `ACCESS_FINE_LOCATION` + `ACCESS_COARSE_LOCATION` |
| Notificaciones | Desde la tarjeta «Activa las notificaciones» de Inicio o Ajustes | (sin texto: lo pide el sistema) | `POST_NOTIFICATIONS` |

- Los textos de iOS están en español en `app.json` (plugins) y por idioma en `locales/es.json` y `locales/en.json`: **cambiarlos en los tres sitios a la vez**.
- `android.blockedPermissions` de `app.json` quita del manifiesto los permisos que añaden las librerías y la app no usa (almacenamiento, `READ_MEDIA_*`, micrófono, ubicación en segundo plano, biometría, ventana flotante, install referrer). `expo-secure-store` va con `faceIDPermission: false` (no se usa Face ID). Si una función nueva necesita uno de ellos, quitarlo de la lista y añadir su texto.
- `ios.infoPlist.ITSAppUsesNonExemptEncryption: false`: la app solo usa el cifrado estándar del sistema (HTTPS), así que App Store Connect no pide documentación de exportación.
- `ios.privacyManifests` (manifiesto de privacidad de Apple, `PrivacyInfo.xcprivacy`): sin seguimiento; datos recogidos iguales a la ficha «Privacidad de la app» del plan de tiendas (`implementaciones/doctorlodgment/2026-12-22-publicar-tiendas/`, §5.4) y a `DoctorLodgment_VPS/legal/datos.json`; y los motivos de las «required reason APIs» que usan React Native, los módulos de Expo y Sentry (`UserDefaults`, `FileTimestamp`, `SystemBootTime`, `DiskSpace`). Si se añade una librería nativa, revisar su `PrivacyInfo.xcprivacy` (`find node_modules -name PrivacyInfo.xcprivacy`) y sumar sus tipos y motivos; si se añade analítica o se cambian los datos recogidos, actualizar también las fichas de las tiendas y `legal/datos.json`.
- Comprobación: `npx expo prebuild --platform android --clean` y revisar `android/app/src/main/AndroidManifest.xml` (los bloqueados salen con `tools:node="remove"`); `npx expo prebuild --platform ios --no-install` genera `ios/DoctorLodgment/Info.plist` y `PrivacyInfo.xcprivacy`.
- Solo iPhone (`ios.supportsTablet: false`) en la primera versión: evita las capturas y la revisión en iPad.

## Medidas de los controles (F9.13)

Todas las pantallas usan las medidas comunes de `src/constants/Medidas.ts` (mismo criterio que la web, F9.12, con los mínimos táctiles del móvil: 44 pt iOS / 48 dp Android):

| Medida | Valor | Para |
| --- | --- | --- |
| `Medidas.altoControl` | 48 | campos de una línea, selectores (fecha, lista, ubicación) y botones normales |
| `Medidas.altoControlSm` | 44 | botones pequeños (tarjetas, avisos, seguir, grupo), pestañas y la barra de escribir de chat y comentarios |
| `Medidas.botonIcono` | 44 | botones de solo icono: cabecera (atrás, acciones), visores, contadores, adjuntar |
| `Medidas.botonIconoSm` / `Medidas.altoChip` | 36 | botones de icono compactos y chips seleccionables, siempre con `hitSlop={AREA_TOQUE_SM}` (área táctil 44) |
| `Medidas.altoMultilinea` / `altoMultilineaGrande` | 120 / 140 | campos de varias líneas / texto de una publicación |
| `radioCampo`, `rellenoCampo`, `separacionCampos`, `separacionEtiqueta`… | | resto de medidas de formularios |

- En los estilos de un control (`entrada`, `boton…`, `headerBoton`, `chip`, `pestana`, `conmutador…`, `selector`, `buscador`, `inputContainer`/`campoTexto`) **no** se ponen `height`/`minHeight`/`width` numéricos ni se dimensiona el control solo con `paddingVertical`: se usa `Medidas`. Un campo con icono es una caja (`inputContainer`) con el alto y un `TextInput` con `alignSelf: 'stretch'`.
- `npm run auditar:medidas` (y `npm test`, vía `test/medidas.test.mjs`) lo comprueba en todo `src/` y `app/` con el compilador de TypeScript. Excepción justificada: `// medida-libre: <motivo>` en la línea del estilo o de la propiedad.
- `test/componentes/medidas.test.tsx` renderiza los formularios de acceso, registro y cambiar contraseña (en español e inglés) y comprueba que campos y botón miden lo mismo y empiezan en el mismo borde.
- El radio de las esquinas no se ha uniformado (los botones píldora siguen siéndolo: `borderRadius: Medidas.altoControl / 2`).

## Identidad de la app

| Qué | Valor | Dónde |
|---|---|---|
| Nombre visible | `DoctorLodgment` | `app.json` → `expo.name` |
| Slug de Expo | `doctorlodgment` | `expo.slug` (lo usará el proyecto de EAS, F0.16) |
| Identificador iOS | `com.doctorlodgment.app` | `expo.ios.bundleIdentifier` |
| Paquete Android | `com.doctorlodgment.app` | `expo.android.package` |
| Esquema de enlaces | `doctorlodgment://` | `expo.scheme` (p. ej. `doctorlodgment://login`) |
| Color de fondo de icono y splash | `#121413` (el fondo oscuro de la marca, como la web y la portada) | `android.adaptiveIcon.backgroundColor` y plugin `expo-splash-screen` |

> El identificador iOS y el paquete Android **no se pueden cambiar una vez publicada la app** en App Store / Google Play (sería otra app). Mientras no se publique, se pueden cambiar sin coste.

### Iconos y splash

Todos salen del monograma «LD» de la marca (`assets/images/marca/monograma-original.png`, el mismo que usan la web y la portada) con el script `generar_iconos.py` (Pillow), guardado en la carpeta de implementación de la tarea F0.15:

| Archivo | Medida | Uso |
|---|---|---|
| `assets/images/icon.png` | 1024×1024, opaco | Icono iOS y general (iOS no admite transparencia) |
| `assets/images/adaptive-icon.png` | 1024×1024, transparente | Icono adaptativo Android (primer plano, logo dentro de la zona segura); el fondo es `backgroundColor` |
| `assets/images/adaptive-icon-monochrome.png` | 1024×1024, silueta blanca | Icono temático de Android 13+ |
| `assets/images/splash-icon.png` | 1024×1024, transparente | Pantalla de inicio (se dibuja a 200 px de ancho sobre `#121413`) |
| `assets/images/favicon.png` | 48×48 | Favicon de la versión web |
| `assets/images/marca/monograma.png` | recortado, transparente | Monograma limpio para usar dentro de la app |

Los iconos y el splash solo cambian en una build nativa nueva (en Expo Go se ve el icono de Expo Go).

### Versión y número de build

- **Versión** (`expo.version`, ahora `1.0.0`): la que ve el usuario en la tienda. Formato `MAYOR.MENOR.PARCHE`: se sube el PARCHE en correcciones, el MENOR al añadir funciones y el MAYOR en cambios grandes. Mantener igual `version` de `package.json`.
- **Número de build** (`ios.buildNumber`, ahora `"1"`, y `android.versionCode`, ahora `1`): número interno que las tiendas exigen que **suba en cada build que se sube**, aunque la versión no cambie. Nunca se reutiliza ni se baja.
- Con EAS Build el número de build lo lleva EAS (`appVersionSource: "remote"` en `eas.json` y `autoIncrement` en el perfil `production`): los valores de `app.json` solo cuentan para las builds locales (`npx expo run:android`). La versión visible sí se sigue cambiando en `app.json`.

## Builds (EAS)

Las builds instalables se generan con [EAS Build](https://docs.expo.dev/build/introduction/) según los perfiles de `eas.json`. Cada perfil fija el entorno y la URL de la API (ver «Entornos y URL de la API»):

| Perfil | Para qué | Instalación | `EXPO_PUBLIC_APP_ENV` | API |
|---|---|---|---|---|
| `development` | Desarrollar con *dev client* (lo necesitan push, módulos nativos nuevos…). Carga el JS desde `npx expo start` | APK interno (Android) / iPhone registrado | `desarrollo` | `http://10.0.2.2:3000` (emulador); en un móvil físico, la del `.env` al arrancar Metro |
| `development-simulator` | Igual, para el simulador de iOS | Simulador iOS | `desarrollo` | `http://localhost:3000` |
| `preview` | Pruebas internas de una build completa (sin Metro) | APK (Android) / ad hoc en iPhones registrados (iOS) | `pruebas` | `https://api.doctorlodgment.com` (aún no hay servidor de pruebas: **los datos son reales**; cambiar la URL aquí cuando lo haya) |
| `production` | Tiendas (Google Play / App Store y TestFlight) | AAB / IPA de tienda; número de build automático | `produccion` | `https://api.doctorlodgment.com` |

```bash
npm run eas:desarrollo:android   # development, Android
npm run eas:desarrollo:ios       # development-simulator, simulador iOS
npm run eas:pruebas              # preview, Android e iOS
npm run eas:produccion           # production, Android e iOS
```

Los scripts usan `npx eas-cli` (no hace falta instalarlo global). La build se hace en los servidores de Expo y al terminar EAS da un enlace/QR para instalarla. Con una build `development` instalada se arranca Metro con `npx expo start` y la app se conecta a él. El envío a las tiendas está en «Publicar en las tiendas».

### Publicar en las tiendas (F10.04 / F10.05)

El perfil `submit.production` de `eas.json` envía la build de `production` a Google Play y a App Store Connect sin preguntas. Los datos que dependen de las cuentas de José están marcados con `PENDIENTE_JOSE_…` (búscalos con `grep -n PENDIENTE_JOSE eas.json`) o se pasan por variable de entorno; ninguna clave va al repo (`.gitignore` excluye `credenciales/`, `*service-account*.json` y `AuthKey_*.p8`).

| Dato | Dónde | De dónde sale |
| --- | --- | --- |
| Clave JSON de la cuenta de servicio de Google Play | Variable `GOOGLE_SERVICE_ACCOUNT_KEY_PATH` (ruta al archivo, fuera del repo o en `credenciales/`) | Google Cloud → cuenta de servicio con clave JSON, invitada en Play Console (Usuarios y permisos) con permiso de publicar. Alternativa: subirla a EAS (`npx eas-cli credentials` → Android → production → Google Service Account) y quitar `serviceAccountKeyPath` de `eas.json` |
| `ascAppId` | `eas.json` → `submit.production.ios` (`PENDIENTE_JOSE_ASC_APP_ID`) | App Store Connect → la app → Información de la app → «Apple ID» (número) |
| `appleTeamId` | `eas.json` → `submit.production.ios` (`PENDIENTE_JOSE_APPLE_TEAM_ID`) | developer.apple.com → Membership → Team ID |
| Inicio de sesión de Apple | `npx eas-cli submit` lo pide la primera vez (o variable `EXPO_APPLE_ID`) | Cuenta de Apple Developer de José |

Android se envía a la pista **interna** como **borrador** (`track: internal`, `releaseStatus: draft`): nada llega a los usuarios hasta que se publique a mano en Play Console. iOS sube la build a App Store Connect/TestFlight; el envío a revisión se hace a mano en App Store Connect.

```bash
npx eas-cli login                                                    # cuenta de Expo (una vez)
npx eas-cli build --profile production --platform android            # AAB firmado (o: npm run eas:produccion para las dos)
npx eas-cli build --profile production --platform ios                # IPA de tienda (Xcode 26+ en EAS)
GOOGLE_SERVICE_ACCOUNT_KEY_PATH=/ruta/fuera/del/repo/play.json \
  npx eas-cli submit --profile production --platform android --latest
npx eas-cli submit --profile production --platform ios --latest
```

- **La primera subida a Google Play se hace a mano**: Play Console → Probar → Prueba interna → Crear versión → subir el `.aab` que da EAS. A partir de ahí ya vale `eas submit`.
- Cada build de `production` sube sola el número de build (`autoIncrement`); la versión visible (`expo.version` en `app.json`) se cambia a mano antes de una versión nueva.
- Fichas, formularios de privacidad, notas para el revisor y pasos completos de cada tienda: `implementaciones/doctorlodgment/2026-12-22-publicar-tiendas/PLAN_IMPLEMENTACION.md` (fuera de este repo).

### Build de desarrollo local (sin EAS)

Con Android Studio (SDK + emulador) se puede compilar en el propio ordenador:

```bash
npx expo prebuild --platform android   # genera android/ (ignorado por git; se regenera siempre desde app.json)
npm run android                        # = npx expo run:android: compila, instala en el emulador y arranca Metro
```

Las carpetas `android/` e `ios/` **no se suben**: se generan desde `app.json` y los plugins (*prebuild*). Cualquier cambio nativo se hace en `app.json` o con un plugin, nunca a mano en `android/`. Si Gradle se queda sin memoria, añadir a `android/gradle.properties` `org.gradle.parallel=false` y `org.gradle.workers.max=2`; para ir más rápido en el emulador, solo su arquitectura: `cd android && ./gradlew assembleDebug -PreactNativeArchitectures=x86_64`.

### Cuentas y credenciales

- **Cuenta de Expo**: la gestiona José. El proyecto se vincula una vez con `npx eas-cli login` y `npx eas-cli init`, que escribe `extra.eas.projectId` (y `owner`) en `app.json`; ese cambio sí se sube.
- **Firma de Android** (keystore) y **certificados y perfiles de iOS**: los genera y guarda EAS en la cuenta de Expo (`npx eas-cli credentials`). No se guardan en el repo (`.gitignore` excluye `*.jks`, `*.p8`, `*.p12`, `*.key`, `*.mobileprovision`) ni se comparten por chat o correo.
- **Apple Developer** (iOS en dispositivo, TestFlight, App Store) y **Google Play Console**: cuentas de José. Para builds internas de iOS hay que registrar cada iPhone con `npx eas-cli device:create`.
- No hay workflow de EAS en GitHub Actions: las builds se lanzan a mano.

### Notificaciones push (F6.10)

La app usa `expo-notifications`: pide permiso desde la tarjeta «Activa las notificaciones» de Inicio (o en Ajustes → Notificaciones), registra el dispositivo en la API (`POST /notifications/devices`) al entrar y en cada arranque con sesión, lo da de baja al cerrar sesión y, al tocar un aviso, abre su pantalla (lógica en `src/utils/push.ts`, nativo en `src/services/push.ts` y `src/context/PushContext.tsx`). La API envía por el servicio de Expo (F6.05, `EXPO_PUSH_ACTIVO=1`).

Sin `extra.eas.projectId` el push queda **desactivado** (no sale la tarjeta ni se pide permiso). Para activarlo:

1. `npx eas-cli init` (escribe el projectId en `app.json`; si no pudiera por `app.config.js`, añadir `"extra": { "eas": { "projectId": "…" } }` a `app.json` o usar la variable `EAS_PROJECT_ID`).
2. **Android (FCM)**: crear el proyecto en Firebase con el paquete `com.doctorlodgment.app`, descargar `google-services.json` y subirlo a EAS como variable de archivo: `npx eas-cli env:create --name GOOGLE_SERVICES_JSON --type file --value ./google-services.json --visibility secret` (en todos los entornos). `app.config.js` lo pone en `android.googleServicesFile`. Para una build local, basta con dejar el archivo en la raíz (está en `.gitignore`). Subir también la clave de la cuenta de servicio de FCM V1 con `npx eas-cli credentials` (Android → Push Notifications: FCM V1).
3. **iOS (APNs)**: `npx eas-cli credentials` (iOS → Push Notifications) genera la clave de APNs con la cuenta de Apple Developer.
4. Hacer una build nueva (`npm run eas:desarrollo:android`, etc.): el módulo es nativo y Expo Go no recibe push en Android.

En desarrollo, `EXPO_PUBLIC_PUSH_TOKEN_PRUEBA=ExponentPushToken[prueba-local]` en el `.env` sustituye al token real (solo en entorno `desarrollo`) para probar el permiso y el registro contra la API local sin EAS.

### Errores (Sentry, F9.10)

La app envía sus fallos a Sentry (región UE) con `@sentry/react-native`: cierres inesperados nativos de Android/iOS, errores de JavaScript sin capturar, promesas rechazadas sin `catch` y fallos al pintar una pantalla (el `ErrorBoundary` de `app/_layout.tsx` muestra «Algo ha fallado» con la referencia del error y «Reintentar»). Cada error lleva la versión y la build de la app (`com.doctorlodgment.app@<versión>+<build>`), el entorno (`desarrollo`, `pruebas`, `produccion`), el modelo y el sistema del móvil, y las últimas peticiones a la API (ruta sin parámetros, código y su `X-Request-Id`, para enlazarlo con el error de la API: etiqueta `peticion`).

**Sin datos personales** (`src/utils/capturaErrores.ts`, con pruebas): nunca usuario, IP, token, cuerpos, campos de formularios, contenido, consola, toques, capturas de pantalla ni jerarquía de vistas; los mensajes se limpian de emails, tokens, ids, coordenadas y teléfonos, y las URL van sin query. Sin sesiones ni rendimiento (no es analítica). Los errores de la API (`ErrorApi`) no se envían: ya los registra el servidor.

Configuración (variables de EAS, `npx eas-cli env:create`, en los entornos `preview` y `production` de `eas.json`):

| Variable | Qué es | Sin ella |
| --- | --- | --- |
| `EXPO_PUBLIC_SENTRY_DSN` | DSN del proyecto **de la app** en Sentry (no es secreto: va dentro de la app) | No se inicia Sentry ni se manda nada |
| `SENTRY_AUTH_TOKEN` (secreto) + `SENTRY_ORG` + `SENTRY_PROJECT` | Token de organización de Sentry y slugs, para subir los source maps y símbolos en la build | La build no sube nada y los errores llegan con la pila sin traducir |
| `SENTRY_URL` (opcional) | Servidor de Sentry | `https://de.sentry.io/` (región UE) |

En Sentry: crear la organización en la región de la UE, aceptar el DPA y activar en el proyecto «Prevent Storing of IP Addresses» y el «Data Scrubber». `metro.config.js` añade a cada bundle su «debug ID» para que Sentry encuentre su source map. El módulo es nativo: hace falta una build nueva (no funciona en Expo Go). En local se puede probar poniendo `EXPO_PUBLIC_SENTRY_DSN` en el `.env`.

## Estructura

```
DoctorLodgmentApp/
├── app/                        # Rutas (Expo Router): solo enlazan cada ruta con su pantalla
│   ├── _layout.tsx             # Pila raíz + AuthProvider + ChatProvider (tiempo real) + PushProvider (push)
│   ├── index.tsx               # Redirige a /home o /login según la sesión
│   ├── login.tsx, signup.tsx
│   ├── (tabs)/                 # Pestañas
│   │   ├── _layout.tsx         # Definición de las pestañas
│   │   ├── home.tsx            # Inicio (feed)
│   │   ├── search.tsx          # Buscar alojamiento
│   │   ├── events.tsx          # Congresos
│   │   ├── messages.tsx        # Mensajes
│   │   └── profile.tsx         # Perfil
│   └── edit-profile.tsx, my-photos.tsx, settings.tsx, change-password.tsx, privacy.tsx  # Modales
├── src/
│   ├── modules/<dominio>/screens/   # ÚNICA carpeta de pantallas, una por dominio
│   │   ├── auth/        LoginScreen, SignUpScreen
│   │   ├── home/        HomeScreen
│   │   ├── search/      SearchScreen
│   │   ├── events/      EventsScreen (+ components/ BuscarEventos, EventosQueVoy; navegacion.ts)
│   │   ├── messages/    MessagesScreen (lista), ConversationScreen (/mensajes/<id>; navegacion.ts)
│   │   ├── profile/     ProfileScreen, EditProfileScreen, MyPhotosScreen
│   │   └── settings/    SettingsScreen, ChangePasswordScreen, PrivacyScreen
│   ├── components/      # Componentes compartidos (Logo, Proximamente, AvisoEmail, SelectorEspecialidades...)
│   ├── constants/       # Colores
│   ├── context/         # AuthContext (sesión), ChatContext (socket, mensajes sin leer), IdiomaContext (idioma)
│   ├── i18n/            # Idiomas: t(), tn(), porIdioma(), fechas; en/ = diccionario de inglés (F9.11)
│   ├── services/        # sesion.ts (cliente `api`, token) + un servicio por dominio:
│   │                    #   auth, usuarios, alojamientos, estancias, eventos, referencias, perfiles, chat, especialidades
│   │                    #   errores.ts (ErrorApi) y peticion.ts (utilidades comunes)
│   ├── types/           # Tipos de las respuestas de la API (Usuario, Alojamiento, Estancia...)
│   ├── utils/           # fechas.ts (días AAAA-MM-DD de la API), perfil.ts (registro, especialidades, email)
│   └── config/          # entorno.ts: entorno y URL de la API (única fuente)
├── assets/              # Iconos, splash y logos
└── types/               # Declaraciones de tipos
```

### Reglas

- Una pantalla vive en `src/modules/<dominio>/screens/<Nombre>Screen.tsx` y tiene **una sola** ruta en `app/`. El archivo de `app/` solo importa y devuelve la pantalla.
- Expo Router crea una ruta por cada archivo de `app/`: no dejar archivos vacíos ni rutas duplicadas.
- Componentes que usan varias pantallas → `src/components/`; los de un solo dominio → `src/modules/<dominio>/components/`.
- Nada de datos inventados en pantallas: si una sección aún no tiene función, se usa `<Proximamente />`.
- Las pantallas no llaman a `api` ni construyen URLs: usan los servicios de `src/services/` (p. ej. `alojamientosService.buscar(filtros)`), que devuelven datos tipados (`src/types/`) y lanzan siempre `ErrorApi` (`message` legible, `status` y `code`). Para mostrar un error: `mensajeDeError(error, t('texto por defecto'))`. Las imágenes se suben como `ArchivoLocal` (`{ uri }`) en el campo `file`.
- Sin `console.log` de depuración. Los errores se registran con `console.warn` y `describirError` (nunca el objeto de axios, el token ni el email).

## Navegación

| Pestaña | Ruta | Estado |
| --- | --- | --- |
| Inicio | `/home` | Próximamente: feed de publicaciones |
| Buscar | `/search` | Próximamente: alojamientos con lista y mapa |
| Congresos | `/events` | Eventos de `GET /events` con texto, lugar, fechas y filtros, en lista o mapa; «A los que voy» (`GET /events/attending`). Detalle: F4.10 (`/evento/<id>`) |
| Mensajes | `/messages` | Conversaciones con no leídos (globo en la pestaña) y hilo `/mensajes/<id>` con texto e imágenes, en tiempo real (Socket.IO, `src/services/tiempoReal.ts`) |
| Perfil | `/profile` | Datos de la sesión, accesos a editar perfil, fotos, ajustes, contraseña y privacidad; cerrar sesión |

Fuera de las pestañas: `/login`, `/signup`, `/restablecer` y `/verificar-email` (enlaces de los correos) y los modales `/edit-profile`, `/my-photos`, `/settings`, `/change-password`, `/privacy`.

### Enlaces de la web en la app (F10.03)

Los enlaces de `https://app.doctorlodgment.com` abren la app si está instalada (iOS: `ios.associatedDomains`; Android: `android.intentFilters` con `autoVerify`, en `app.json`) y, si no, la web. `app/+native-intent.tsx` traduce cada enlace a su pantalla con `resolverEnlace` de `src/utils/enlaces.ts` (`/alojamientos/<id>` → `/alojamiento/<id>`, `/eventos/<id>` → `/evento/<id>`, `/medicos/<id>` → `/medico/<id>`, `/publicaciones/<id>` → `/publicacion/<id>`, `/eventos/nuevo` y `/eventos/<id>/editar` → `/mis-eventos/...`; grupos, mensajes y notificaciones igual). Los correos abren `/restablecer?token=` y `/verificar-email?token=` (pantallas propias, sin sesión). Una ruta de la web sin pantalla se abre en el navegador de la app (nunca con `Linking.openURL`: Android volvería a la app). Sin sesión, la pantalla manda al login y al entrar se vuelve al enlace. El esquema `doctorlodgment://<ruta de la app>` sigue igual.

- Las rutas deben ser las mismas que `app-links/datos.json` de DoctorLodgment_VPS (F10.02): si cambian, cambiar `RUTAS_ENLACES`, `app.json` y `datos.json` a la vez (`test/enlaces.test.mjs` compara `RUTAS_ENLACES` con `app.json`).
- Solo funcionan con los `.well-known` publicados (Team ID y huella SHA-256 en `datos.json`) y una build nueva. Para probar en el emulador sin verificar el dominio: `adb shell pm set-app-links-user-selection --user cur --package com.doctorlodgment.app true app.doctorlodgment.com` y `adb shell am start -a android.intent.action.VIEW -d "https://app.doctorlodgment.com/eventos/<id>"`.

## Documentación

- `NEUMORPHIC_DESIGN.md`: estilo visual neomórfico.
- `DEPENDENCIES.md` y `TROUBLESHOOTING.md`: dependencias y problemas frecuentes.
