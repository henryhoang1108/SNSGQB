import { Redirect, Tabs } from "expo-router";
import type { BottomTabBarProps } from "expo-router/tabs";
import { LoadingState } from "@/components/ui";
import { isKnownExpiredToken } from "@/features/auth/access-policy";
import { useAuthStore } from "@/store/auth.store";
import { hasSession } from "@/features/auth/access-policy";

import { useAppTheme } from "@/theme/useAppTheme";
import { useReducedMotionPreference, type IconName } from "@/components/design";
import { TabBarFlux, type FluxTab } from "@/components/TabBarFlux";
import { showTabBar } from "@/components/TabBarAutoHide";
import { useUnreadTabBadge } from "@/features/chat/queries";
import { useFriendRequestTabBadge } from "@/features/relationships/queries";
import { haptics } from "@/utils/haptics";

const TABS: { name: string; label: string; icon: IconName; lecturerOnly?: boolean }[] = [
  { name: "index", label: "Trang chủ", icon: "home" },
  { name: "friends", label: "Bạn bè và lời mời", icon: "people" },
  { name: "questions", label: "Câu hỏi", icon: "book" },
  { name: "messages", label: "Tin nhắn", icon: "chat" },
  { name: "exams", label: "Đề thi", icon: "exam", lecturerOnly: true },
  { name: "profile", label: "Trang cá nhân", icon: "person" },
];

export default function TabsLayout() {
  const { colors } = useAppTheme();
  const reduced = useReducedMotionPreference();
  const auth = useAuthStore(); const { hydrated } = auth;
  const signedIn = hasSession(auth);
  const unread = useUnreadTabBadge(hydrated && signedIn);
  const friendRequests = useFriendRequestTabBadge(hydrated && signedIn);
  if (!hydrated) return <LoadingState message="Đang khôi phục đăng nhập…" />;
  if (!signedIn) return <Redirect href="/(auth)/login" />;
  const lecturer = auth.user?.role === "LECTURER";
  const visibleTabs = TABS.filter(tab => !tab.lecturerOnly || lecturer);
  const fluxTabs: FluxTab[] = visibleTabs.map(tab => {
    const badge = tab.name === "messages" ? unread : tab.name === "friends" ? friendRequests : undefined;
    const accessibilityLabel = tab.name === "messages"
      ? (badge ? `Tin nhắn, ${badge === "99+" ? "hơn 99" : badge} tin chưa đọc` : "Tin nhắn")
      : tab.name === "friends"
        ? (badge ? `Bạn bè và lời mời, ${badge === "99+" ? "hơn 99" : badge} lời mời kết bạn` : "Bạn bè và lời mời")
        : undefined;
    return { key: tab.name, label: tab.label, icon: tab.icon, badge, accessibilityLabel };
  });
  const tabBar = ({ state, insets, emitter, navigateToTab }: BottomTabBarProps) => {
    const active = state.routes[state.index];
    const onPress = (key: string) => {
      const route = state.routes.find(item => item.name === key);
      if (!route) return;
      haptics.select();
      showTabBar();
      const event = emitter.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
      if (route.key !== active?.key && !event.defaultPrevented) navigateToTab(route.key);
    };
    const onLongPress = (key: string) => {
      const route = state.routes.find(item => item.name === key);
      if (route) emitter.emit({ type: "tabLongPress", target: route.key });
    };
    return <TabBarFlux tabs={fluxTabs} activeKey={active?.name ?? "index"} bottomInset={insets.bottom} onPress={onPress} onLongPress={onLongPress} />;
  };
  return (
    <Tabs
      screenListeners={{ focus: showTabBar }}
      tabBar={tabBar}
      screenOptions={{
        headerShown: false,
        animation: reduced ? "none" : "fade",
        transitionSpec: { animation: "timing", config: { duration: reduced ? 0 : 240 } },
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.textPrimary,
        tabBarActiveTintColor: colors.primaryDark,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarShowLabel: false,
      }}>
      <Tabs.Screen name="index" options={{ title: "Trang chủ" }} />
      <Tabs.Screen name="friends" options={{
        title: "Bạn bè và lời mời",
        tabBarBadge: friendRequests,
        tabBarAccessibilityLabel: friendRequests ? `Bạn bè và lời mời, ${friendRequests === "99+" ? "hơn 99" : friendRequests} lời mời kết bạn` : "Bạn bè và lời mời",
      }} />
      <Tabs.Screen name="questions" options={{ title: "Ngân hàng câu hỏi", tabBarLabel: "Câu hỏi" }} />
      <Tabs.Screen name="messages" options={{
        title: "Tin nhắn",
        tabBarBadge: unread,
        tabBarAccessibilityLabel: unread ? `Tin nhắn, ${unread === "99+" ? "hơn 99" : unread} tin chưa đọc` : "Tin nhắn",
      }} />
      <Tabs.Screen name="exams" options={{ title: "Đề thi", href: lecturer ? "/(tabs)/exams" : null }} />
      <Tabs.Screen name="profile" options={{ title: "Trang cá nhân" }} />
    </Tabs>
  );
}
