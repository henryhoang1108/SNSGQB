import { Redirect, Tabs } from "expo-router";
import { LoadingState } from "@/components/ui";
import { DEMO_MODE } from "@/demo";
import { isKnownExpiredToken } from "@/features/auth/access-policy";
import { useAuthStore } from "@/store/auth.store";

import { useAppTheme } from "@/theme/useAppTheme";
import { FocusIcon, useReducedMotionPreference } from "@/components/design";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { softSurface } from "@/theme/surfaces";

export default function TabsLayout() {
  const { colors, isDark } = useAppTheme();
  const reduced = useReducedMotionPreference();
  const insets = useSafeAreaInsets();
  const { user, accessToken, hydrated } = useAuthStore();
  if (!hydrated) return <LoadingState message="Đang khôi phục phiên…" />;
  if (!DEMO_MODE && (!user || !accessToken || isKnownExpiredToken(accessToken))) return <Redirect href="/(auth)/login" />;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        animation: reduced ? "none" : "fade",
        transitionSpec: { animation: "timing", config: { duration: reduced ? 0 : 240 } },
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.textPrimary,
        tabBarActiveTintColor: colors.primaryDark,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarShowLabel: false,
        tabBarStyle: { ...softSurface(colors, isDark), height: 62, paddingTop: 7, paddingBottom: 7, marginHorizontal: 18, marginBottom: Math.max(insets.bottom, 10), marginTop: 6, borderRadius: 22, backgroundColor: colors.surface, borderTopWidth: 0.5 },
      }}>
      <Tabs.Screen name="index" options={{ title: "Trang chủ", tabBarIcon: props => <FocusIcon name="home" {...props} /> }} />
      <Tabs.Screen name="questions" options={{ title: "Ngân hàng câu hỏi", tabBarIcon: props => <FocusIcon name="book" {...props} /> }} />
      <Tabs.Screen name="messages" options={{ title: "Tin nhắn", headerShown: false, tabBarIcon: props => <FocusIcon name="chat" {...props} /> }} />
      <Tabs.Screen name="exams" options={{ title: "Đề thi", href: user?.role === "LECTURER" ? "/(tabs)/exams" : null, tabBarIcon: props => <FocusIcon name="exam" {...props} /> }} />
      <Tabs.Screen name="profile" options={{ title: "Cá nhân", tabBarIcon: props => <FocusIcon name="person" {...props} /> }} />
    </Tabs>
  );
}
