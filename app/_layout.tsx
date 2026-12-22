import { Stack, type ErrorBoundaryProps } from 'expo-router';
import React from 'react';
import PantallaFallo from '../src/components/PantallaFallo';
import PuertaLegal from '../src/components/legal/PuertaLegal';
import Colors from '../src/constants/Colors';
import { AuthProvider } from '../src/context/AuthContext';
import { ChatProvider } from '../src/context/ChatContext';
import { IdiomaProvider } from '../src/context/IdiomaContext';
import { NotificacionesProvider } from '../src/context/NotificacionesContext';
import { PushProvider } from '../src/context/PushContext';
import { iniciarCaptura } from '../src/services/capturaErrores';

// Errores a Sentry (F9.10): antes de pintar nada. Sin EXPO_PUBLIC_SENTRY_DSN no hace nada.
iniciarCaptura();

// Un fallo al pintar cualquier pantalla muestra «Algo ha fallado» (y se envía a Sentry) en lugar de
// cerrar la app.
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return <PantallaFallo error={error} retry={retry} />;
}

export default function RootLayout() {
  return (
    // Idioma (F9.11): lo decide antes de pintar y, al cambiarlo en Ajustes, vuelve a montar todo.
    <IdiomaProvider>
    <AuthProvider>
      {/* Chat en tiempo real y globo de Mensajes (F6.09): necesita la sesión. */}
      <ChatProvider>
      {/* Notificaciones push (F6.10): registro del dispositivo y abrir la pantalla del aviso tocado. */}
      <PushProvider>
      {/* Total de notificaciones sin leer para la campana de Inicio (F6.11). */}
      <NotificacionesProvider>
      <Stack screenOptions={{
        headerShown: false,
        animation: 'slide_from_right',
        contentStyle: { backgroundColor: Colors.secondary }
      }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="login" />
        <Stack.Screen name="signup" />
        {/* Enlaces de los correos (F10.03): funcionan con y sin sesión. */}
        <Stack.Screen name="restablecer" />
        <Stack.Screen name="verificar-email" />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="edit-profile" options={{ presentation: 'modal' }} />
        <Stack.Screen name="change-password" options={{ presentation: 'modal' }} />
        <Stack.Screen name="my-photos" options={{ presentation: 'modal' }} />
        <Stack.Screen name="privacy" options={{ presentation: 'modal' }} />
        <Stack.Screen name="settings" options={{ presentation: 'modal' }} />
        <Stack.Screen name="verification" options={{ presentation: 'modal' }} />
        <Stack.Screen name="medico/[id]" />
        <Stack.Screen name="medicos/index" />
        <Stack.Screen name="medicos/[id]/seguidores" />
        <Stack.Screen name="medicos/[id]/siguiendo" />
        <Stack.Screen name="grupos/index" />
        <Stack.Screen name="grupos/[id]/index" />
        <Stack.Screen name="grupos/[id]/miembros" />
        <Stack.Screen name="alojamiento/[id]" />
        <Stack.Screen name="mis-alojamientos/index" />
        <Stack.Screen name="mis-alojamientos/[id]" />
        <Stack.Screen name="estancias" />
        <Stack.Screen name="evento/[id]" />
        <Stack.Screen name="mis-eventos/[id]" />
        <Stack.Screen name="publicar" options={{ presentation: 'modal' }} />
        <Stack.Screen name="publicacion/[id]" />
        <Stack.Screen name="mensajes/[id]" />
        <Stack.Screen name="notificaciones/index" />
        <Stack.Screen name="notificaciones/preferencias" />
        <Stack.Screen name="bloqueados" />
        <Stack.Screen name="borrar-cuenta" options={{ presentation: 'modal' }} />
      </Stack>
      {/* Términos y privacidad pendientes de aceptar (F8.07): tapa toda la app hasta aceptarlos. */}
      <PuertaLegal />
      </NotificacionesProvider>
      </PushProvider>
      </ChatProvider>
    </AuthProvider>
    </IdiomaProvider>
  );
}
