import React from "react";
import { Tabs } from "expo-router";
import { useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LayoutDashboard, CalendarDays, Plus, Sparkles, UserRound } from "lucide-react-native";
import { colors } from "@/constants/colors";
import { AppTabBar, appTabBarHeight } from "@/components/common/AppTabBar";

export default function TabLayout() {
  const insets = useSafeAreaInsets();
  const wide = useWindowDimensions().width >= 768;

  return (
    <Tabs
      tabBar={props => <AppTabBar {...props} />}
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        headerShown: false,
        sceneStyle: { backgroundColor: colors.background, paddingTop: insets.top },
        tabBarStyle: { height: appTabBarHeight(insets.bottom, wide) },
      }}
    >
      {/* Tab 1: Hoy */}
      <Tabs.Screen
        name="index"
        options={{
          title: "Inicio",
          tabBarAccessibilityLabel: "Ir al inicio",
          tabBarIcon: ({ color, focused }) => (
            <LayoutDashboard
              size={21}
              color={color}
              strokeWidth={focused ? 2.5 : 1.8}
            />
          ),
        }}
      />

      {/* Tab 2: Historial */}
      <Tabs.Screen
        name="history"
        options={{
          title: "Progreso",
          tabBarAccessibilityLabel: "Ver progreso",
          tabBarIcon: ({ color, focused }) => (
            <CalendarDays
              size={21}
              color={color}
              strokeWidth={focused ? 2.5 : 1.8}
            />
          ),
        }}
      />

      {/* Tab 3: Botón Central: Registrar Comida */}
      <Tabs.Screen
        name="record"
        options={{
          title: "Registrar",
          tabBarAccessibilityLabel: "Registrar comida",
          tabBarIcon: ({ color }) => <Plus size={21} color={color} strokeWidth={2.5} />,
        }}
      />

      {/* Tab 4: Coach IA */}
      <Tabs.Screen
        name="coach"
        options={{
          title: "Coach",
          tabBarAccessibilityLabel: "Abrir asistente",
          sceneStyle: { backgroundColor: colors.background },
          tabBarIcon: ({ color, focused }) => (
            <Sparkles
              size={21}
              color={color}
              strokeWidth={focused ? 2.5 : 1.8}
            />
          ),
        }}
      />

      {/* Tab 5: Ajustes */}
      <Tabs.Screen
        name="settings"
        options={{
          title: "Perfil",
          tabBarAccessibilityLabel: "Abrir perfil",
          tabBarIcon: ({ color, focused }) => (
            <UserRound
              size={21}
              color={color}
              strokeWidth={focused ? 2.5 : 1.8}
            />
          ),
        }}
      />
    </Tabs>
  );
}
