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
