import { Redirect, Tabs } from "expo-router";
import { ActivityIndicator } from "react-native";
import { useAuthStore } from "@/store/auth.store";

import { useAppTheme } from "@/theme/useAppTheme";
import { FocusIcon } from "@/components/design";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function TabsLayout() {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { user, hydrated } = useAuthStore();
  if (!hydrated) return <ActivityIndicator color={colors.primaryDark} />;
  if (!user) return <Redirect href="/(auth)/login" />;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        animation: "fade",
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.textPrimary,
        tabBarActiveTintColor: colors.primaryDark,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarLabelStyle: { fontSize: 10, fontWeight: "600", marginTop: 3 },
        tabBarStyle: { height: 68 + Math.max(insets.bottom, 8), paddingTop: 8, paddingBottom: Math.max(insets.bottom, 8), backgroundColor: colors.surface, borderTopColor: colors.divider, elevation: 0 },
      }}>
      <Tabs.Screen name="index" options={{ title: "Trang chủ", tabBarIcon: props => <FocusIcon name="home" {...props} /> }} />
      <Tabs.Screen name="questions" options={{ title: "Khám phá", tabBarIcon: props => <FocusIcon name="book" {...props} /> }} />
      <Tabs.Screen name="exams" options={{ title: "Đề thi", href: user.role === "LECTURER" ? "/(tabs)/exams" : null, tabBarIcon: props => <FocusIcon name="exam" {...props} /> }} />
      <Tabs.Screen name="profile" options={{ title: "Cá nhân", tabBarIcon: props => <FocusIcon name="person" {...props} /> }} />
    </Tabs>
  );
}
