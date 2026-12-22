import { Ionicons } from '@expo/vector-icons';
import { BottomTabBar, Tabs } from 'expo-router/js-tabs';
import React from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AvisoEmail from '../../src/components/AvisoEmail';
import RequiereSesion from '../../src/components/RequiereSesion';
import Colors from '../../src/constants/Colors';
import { useChat } from '../../src/context/ChatContext';
import { t } from '../../src/i18n';
import { etiquetaNoLeidos, globoPestana } from '../../src/utils/chat';

// Pestañas definitivas de la app. Las que aún no tienen función muestran «Próximamente».
// Función (no constante): los títulos salen en el idioma activo (F9.11).
const pestanas = (): {
  name: string;
  title: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
}[] => [
  { name: 'home', title: t('Inicio'), icon: 'home' },
  { name: 'search', title: t('Buscar'), icon: 'search' },
  { name: 'events', title: t('Congresos'), icon: 'calendar' },
  { name: 'messages', title: t('Mensajes'), icon: 'chatbubbles' },
  { name: 'profile', title: t('Perfil'), icon: 'person' },
];

export default function TabLayout() {
  const insets = useSafeAreaInsets();
  // Mensajes sin leer (F6.09): globo en la pestaña Mensajes.
  const { noLeidos } = useChat();

  // Sin sesión (p. ej. enlace a /mensajes o /eventos), al login: ninguna pestaña se monta sin sesión.
  return (
    <RequiereSesion>
    <Tabs
      // Aviso de email sin confirmar (F1.12) encima de la barra, en todas las pestañas.
      tabBar={(props) => (
        <>
          <AvisoEmail />
          <BottomTabBar {...props} />
        </>
      )}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: Colors.primary,
        tabBarInactiveTintColor: Colors.textSecondary,
        tabBarStyle: {
          backgroundColor: Colors.background,
          borderTopColor: Colors.divider,
          height: 60 + insets.bottom,
          paddingBottom: 8 + insets.bottom,
          paddingTop: 8,
        },
        tabBarLabelStyle: {
          fontSize: 12,
          fontWeight: '500',
        },
      }}
    >
      {pestanas().map(({ name, title, icon }) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{
            title,
            tabBarIcon: ({ color, size }) => <Ionicons name={icon} size={size} color={color as string} />,
            ...(name === 'messages'
              ? {
                tabBarBadge: globoPestana(noLeidos),
                tabBarBadgeStyle: { backgroundColor: Colors.primaryDark, color: Colors.textLight, fontSize: 11 },
                tabBarAccessibilityLabel: noLeidos > 0 ? `${title}, ${etiquetaNoLeidos(noLeidos)}` : title,
              }
              : {}),
          }}
        />
      ))}
    </Tabs>
    </RequiereSesion>
  );
}
