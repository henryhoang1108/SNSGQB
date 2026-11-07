import { Redirect, Tabs } from "expo-router";
import { ActivityIndicator } from "react-native";
import { useAuthStore } from "@/store/auth.store";

import { colors } from "@/theme/colors";

export default function TabsLayout() {
  const { user, hydrated } = useAuthStore();
  if (!hydrated) return <ActivityIndicator />;
  if (!user) return <Redirect href="/(auth)/login" />;
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.textPrimary,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
      }}>
      <Tabs.Screen name="index" options={{ title: "Bảng tin" }} />
      <Tabs.Screen name="questions" options={{ title: "Câu hỏi" }} />
      <Tabs.Screen name="exams" options={{ title: "Đề thi", href: user.role === "LECTURER" ? "/(tabs)/exams" : null }} />
      <Tabs.Screen name="profile" options={{ title: "Cá nhân" }} />
    </Tabs>
  );
}
