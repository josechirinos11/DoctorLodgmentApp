# Dependencias para Doctor Lodgment App

Este archivo documenta las dependencias necesarias para ejecutar la aplicación Doctor Lodgment.

## Instalación de dependencias

Ejecutar el siguiente comando en el directorio raíz del proyecto:

```bash
npm install
```

## Dependencias principales

1. **@react-native-async-storage/async-storage**: Para almacenamiento persistente de datos como tokens JWT.
2. **axios**: Cliente HTTP para realizar solicitudes a la API.
3. **expo-location**: Para acceder a la ubicación del dispositivo.
4. Mapas: Leaflet + OpenStreetMap dentro de `react-native-webview` (F2.09), sin clave de Google Maps. `react-native-maps` se quitó en F10.01 porque no se usaba.

## Preparación del logo

Coloca el archivo de imagen del logo en:
- `assets/images/logo.jpeg`

Asegúrate de que el logo tenga un fondo transparente para mejor integración en la UI. 