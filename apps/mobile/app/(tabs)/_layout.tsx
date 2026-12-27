import { Redirect, Tabs } from "expo-router";
import { LoadingState } from "@/components/ui";
import { isKnownExpiredToken } from "@/features/auth/access-policy";
import { useAuthStore } from "@/store/auth.store";
import { hasSession } from "@/features/auth/access-policy";

import { useAppTheme } from "@/theme/useAppTheme";
import { FocusIcon, useReducedMotionPreference } from "@/components/design";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { softSurface } from "@/theme/surfaces";
import { TAB_BAR_HEIGHT, tabBarBottomMargin } from "@/components/TabBarInset";
import { showTabBar, tabBarOffset } from "@/components/TabBarAutoHide";
import { useUnreadTabBadge } from "@/features/chat/queries";
import { haptics } from "@/utils/haptics";

export default function TabsLayout() {
  const { colors, isDark } = useAppTheme();
  const reduced = useReducedMotionPreference();
  const insets = useSafeAreaInsets();
  const slide = tabBarOffset();
  const auth = useAuthStore(); const { hydrated } = auth;
  const signedIn = hasSession(auth);
  const unread = useUnreadTabBadge(hydrated && signedIn);
  if (!hydrated) return <LoadingState message="Đang khôi phục đăng nhập…" />;
  if (!signedIn) return <Redirect href="/(auth)/login" />;
  return (
    <Tabs
      screenListeners={{ tabPress: () => { haptics.select(); showTabBar(); }, focus: showTabBar }}
      screenOptions={{
        headerShown: false,
        animation: reduced ? "none" : "fade",
        transitionSpec: { animation: "timing", config: { duration: reduced ? 0 : 240 } },
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.textPrimary,
        tabBarActiveTintColor: colors.primaryDark,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarShowLabel: true,
        tabBarLabelPosition: "below-icon",
        // Floating pill over the content (tab screens reserve room at the end of their lists via useTabBarInset).
        tabBarStyle: { ...softSurface(colors, isDark), position: "absolute", left: 12, right: 12, bottom: tabBarBottomMargin(insets), height: TAB_BAR_HEIGHT,
          paddingTop: 4, paddingBottom: 4, borderRadius: 28, backgroundColor: colors.surface, borderTopWidth: 0,
          // Slides fully below the screen edge while hidden (see TabBarAutoHide).
          ...(slide ? { transform: [{ translateY: slide.interpolate({ inputRange: [0, 1], outputRange: [0, TAB_BAR_HEIGHT + tabBarBottomMargin(insets) + 24] }) }] } : {}) },
        tabBarItemStyle: { paddingVertical: 2 },
        tabBarIconStyle: { marginBottom: -2 },
        tabBarLabelStyle: { fontSize: 10.5, fontWeight: "600" },
      }}>
      <Tabs.Screen name="index" options={{ title: "Trang chủ", tabBarIcon: props => <FocusIcon name="home" {...props} /> }} />
      <Tabs.Screen name="questions" options={{ title: "Ngân hàng câu hỏi", tabBarLabel: "Câu hỏi", tabBarIcon: props => <FocusIcon name="book" {...props} /> }} />
      <Tabs.Screen name="messages" options={{
        title: "Tin nhắn",
        tabBarIcon: props => <FocusIcon name="chat" {...props} />,
        tabBarBadge: unread,
        tabBarBadgeStyle: { backgroundColor: colors.danger, color: colors.textOnDanger, fontSize: 10, fontWeight: "700" },
        tabBarAccessibilityLabel: unread ? `Tin nhắn, ${unread === "99+" ? "hơn 99" : unread} tin chưa đọc` : "Tin nhắn",
      }} />
      <Tabs.Screen name="exams" options={{ title: "Đề thi", href: auth.user?.role === "LECTURER" ? "/(tabs)/exams" : null, tabBarIcon: props => <FocusIcon name="exam" {...props} /> }} />
      <Tabs.Screen name="profile" options={{ title: "Cá nhân", tabBarIcon: props => <FocusIcon name="person" {...props} /> }} />
    </Tabs>
  );
}
