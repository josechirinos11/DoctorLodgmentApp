# Doctor Lodgment App

Aplicación móvil (Expo / React Native) de DoctorLodgment: la red de médicos para encontrar alojamiento cerca de su hospital, compartir novedades, ir a congresos y hablar entre colegas.

![Logo Doctor Lodgment](./assets/images/logo.jpeg)

## Tecnologías

- Expo SDK 53, React Native 0.79, TypeScript
- Expo Router (rutas por archivos en `app/`)
- API: `DoctorLodgmentNODEjs`

## Arrancar en local

```bash
npm install
cp .env.example .env    # y ajusta EXPO_PUBLIC_API_URL
npx expo start          # y abrir en Expo Go, emulador Android o simulador iOS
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
npm test                                   # pruebas unitarias (node --test, test/*.test.mjs)
npx expo export --platform android         # el bundle compila (sale en dist/, ignorado por git)
```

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
- Cuando se configure EAS Build (F0.16), lo normal es dejar que EAS lleve la cuenta del número de build (`appVersionSource: "remote"` y `autoIncrement` en el perfil de producción); entonces los valores de `app.json` solo sirven para las builds locales.

## Estructura

```
DoctorLodgmentApp/
├── app/                        # Rutas (Expo Router): solo enlazan cada ruta con su pantalla
│   ├── _layout.tsx             # Pila raíz + AuthProvider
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
│   │   ├── events/      EventsScreen
│   │   ├── messages/    MessagesScreen
│   │   ├── profile/     ProfileScreen, EditProfileScreen, MyPhotosScreen
│   │   └── settings/    SettingsScreen, ChangePasswordScreen, PrivacyScreen
│   ├── components/      # Componentes compartidos (Logo, Proximamente)
│   ├── constants/       # Colores
│   ├── context/         # AuthContext (sesión)
│   ├── services/        # sesion.ts (cliente `api`, token) + un servicio por dominio:
│   │                    #   auth, usuarios, alojamientos, estancias, referencias, perfiles, chat
│   │                    #   errores.ts (ErrorApi) y peticion.ts (utilidades comunes)
│   ├── types/           # Tipos de las respuestas de la API (Usuario, Alojamiento, Estancia...)
│   ├── utils/           # fechas.ts (días AAAA-MM-DD de la API)
│   └── config/          # entorno.ts: entorno y URL de la API (única fuente)
├── assets/              # Iconos, splash y logos
└── types/               # Declaraciones de tipos
```

### Reglas

- Una pantalla vive en `src/modules/<dominio>/screens/<Nombre>Screen.tsx` y tiene **una sola** ruta en `app/`. El archivo de `app/` solo importa y devuelve la pantalla.
- Expo Router crea una ruta por cada archivo de `app/`: no dejar archivos vacíos ni rutas duplicadas.
- Componentes que usan varias pantallas → `src/components/`; los de un solo dominio → `src/modules/<dominio>/components/`.
- Nada de datos inventados en pantallas: si una sección aún no tiene función, se usa `<Proximamente />`.
- Las pantallas no llaman a `api` ni construyen URLs: usan los servicios de `src/services/` (p. ej. `alojamientosService.buscar(filtros)`), que devuelven datos tipados (`src/types/`) y lanzan siempre `ErrorApi` (`message` legible, `status` y `code`). Para mostrar un error: `mensajeDeError(error, 'texto por defecto')`. Las imágenes se suben como `ArchivoLocal` (`{ uri }`) en el campo `file`.
- Sin `console.log` de depuración. Los errores se registran con `console.warn` y `describirError` (nunca el objeto de axios, el token ni el email).

## Navegación

| Pestaña | Ruta | Estado |
| --- | --- | --- |
| Inicio | `/home` | Próximamente: feed de publicaciones |
| Buscar | `/search` | Próximamente: alojamientos con lista y mapa |
| Congresos | `/events` | Próximamente: eventos médicos |
| Mensajes | `/messages` | Próximamente: chat entre médicos |
| Perfil | `/profile` | Datos de la sesión, accesos a editar perfil, fotos, ajustes, contraseña y privacidad; cerrar sesión |

Fuera de las pestañas: `/login`, `/signup` y los modales `/edit-profile`, `/my-photos`, `/settings`, `/change-password`, `/privacy`.

## Documentación

- `NEUMORPHIC_DESIGN.md`: estilo visual neomórfico.
- `DEPENDENCIES.md` y `TROUBLESHOOTING.md`: dependencias y problemas frecuentes.
