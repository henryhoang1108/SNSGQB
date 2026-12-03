import { NotificationObserver } from "@/features/discovery/queries";
import { useEffect } from "react";
import { AppState, Text, View } from "react-native";
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from "expo-router";
import { QueryClientProvider } from "@tanstack/react-query";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { useAuthStore, syncDeviceFid } from "@/store/auth.store";
import { observeNetwork, useNetworkStore } from "@/store/network.store";
import { queryClient } from "@/api/query-client";
import { useHiddenVaultLifecycle } from "@/features/chat/hidden-vault.lifecycle";
import { useChatLifecycle } from "@/features/chat/lifecycle";
import { useAppTheme } from "@/theme/useAppTheme";
import { useThemeStore } from "@/theme/theme.store";
import { LoadingState } from "@/components/ui";
import { useNativePush } from "@/features/push/lifecycle";
import { useStackMotionOptions } from "@/navigation/motion";

export default function RootLayout() {
  const { colors, isDark } = useAppTheme();
  const motion = useStackMotionOptions();
  const themeHydrated = useThemeStore(s => s.hydrated);
  const hydrateTheme = useThemeStore(s => s.hydrate);
  useEffect(() => { void hydrateTheme(); }, [hydrateTheme]);
  const hydrate = useAuthStore(s => s.hydrate);
  const userId = useAuthStore(s => s.user?.userId);
  const online = useNetworkStore(s => s.online);
  useChatLifecycle();
  useHiddenVaultLifecycle();
  useNativePush();
  useEffect(() => observeNetwork(), []);
  useEffect(() => { void hydrate(); }, [hydrate]);
  useEffect(() => {
    if (!userId || online === false) return;
    void syncDeviceFid().catch(() => {});
    const listener = AppState.addEventListener("change", state => {
      if (state === "active") { void syncDeviceFid().catch(() => {}); }
    });
    return () => { listener.remove(); };
  }, [userId, online]);
  const baseTheme = isDark ? DarkTheme : DefaultTheme;
  const navigationTheme = { ...baseTheme, colors: { ...baseTheme.colors, primary: colors.primaryDark,
    background: colors.background, card: colors.surface, text: colors.textPrimary, border: colors.border, notification: colors.danger } };
  return <SafeAreaProvider><QueryClientProvider client={queryClient}><ThemeProvider value={navigationTheme}>
    <NotificationObserver />
    <StatusBar style={isDark ? "light" : "dark"} />
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {online === false && <SafeAreaView edges={["top"]} style={{ backgroundColor: colors.danger }}>
        <Text accessibilityRole="alert" accessibilityLiveRegion="assertive" style={{ color: colors.textOnDanger, padding: 10, textAlign: "center" }}>Không có kết nối mạng</Text>
      </SafeAreaView>}
      {!themeHydrated ? <LoadingState message="Đang tải…" /> : <Stack screenOptions={{ ...motion, headerStyle: { backgroundColor: colors.surface }, headerTintColor: colors.textPrimary,
        headerShadowVisible: false, headerTitleStyle: { fontSize: 16, fontWeight: "600" },
        contentStyle: { backgroundColor: colors.background } }}>
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="notifications" options={{ headerShown: false }} />
        <Stack.Screen name="search" options={{ title: "Tìm kiếm" }} />
        <Stack.Screen name="chat" options={{ headerShown: false }} />
        <Stack.Screen name="question" options={{ headerShown: false }} />
        <Stack.Screen name="social" options={{ headerShown: false }} />
        <Stack.Screen name="exam" options={{ title: "Đề thi" }} />
        <Stack.Screen name="game" options={{ headerShown: false }} />
        <Stack.Screen name="settings" options={{ title: "Giao diện & cài đặt" }} />
        <Stack.Screen name="profile" options={{ title: "Chỉnh sửa hồ sơ" }} />
      </Stack>}
    </View>
  </ThemeProvider></QueryClientProvider></SafeAreaProvider>;
}
