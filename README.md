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
npx expo start          # y abrir en Expo Go, emulador Android o simulador iOS
```

La guía completa del entorno local (API, MongoDB, datos de ejemplo) está en `DoctorLodgment_VPS/docs/desarrollo-local/`.

## Comprobaciones

```bash
npx tsc --noEmit                           # tipos
npm run lint                               # ESLint (expo lint)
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
│   ├── services/        # Cliente de la API y sesión (sesion.ts)
│   └── config/          # Configuración antigua de la API (se sustituye en F0.11)
├── assets/              # Iconos, splash y logos
└── types/               # Declaraciones de tipos
```

### Reglas

- Una pantalla vive en `src/modules/<dominio>/screens/<Nombre>Screen.tsx` y tiene **una sola** ruta en `app/`. El archivo de `app/` solo importa y devuelve la pantalla.
- Expo Router crea una ruta por cada archivo de `app/`: no dejar archivos vacíos ni rutas duplicadas.
- Componentes que usan varias pantallas → `src/components/`; los de un solo dominio → `src/modules/<dominio>/components/`.
- Nada de datos inventados en pantallas: si una sección aún no tiene función, se usa `<Proximamente />`.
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
