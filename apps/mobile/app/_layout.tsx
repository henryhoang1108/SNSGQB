import { NotificationObserver } from "@/features/discovery/queries";
import { useEffect } from "react";
import { AppState, View } from "react-native";
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from "expo-router";
import { QueryClientProvider } from "@tanstack/react-query";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { useAuthStore, syncDeviceFid } from "@/store/auth.store";
import { observeNetwork, useNetworkStore } from "@/store/network.store";
import { queryClient } from "@/api/query-client";
import { useHiddenVaultLifecycle } from "@/features/chat/hidden-vault.lifecycle";
import { useChatLifecycle } from "@/features/chat/lifecycle";
import { useOutboxSender } from "@/features/chat/outbox";
import { useSyncQueueRunner } from "@/offline/sync-queue";
import { useAppTheme } from "@/theme/useAppTheme";
import { useThemeStore } from "@/theme/theme.store";
import { useDataSaverStore } from "@/store/data-saver.store";
import { LoadingState } from "@/components/ui";
import { useNativePush } from "@/features/push/lifecycle";
import { useStackMotionOptions } from "@/navigation/motion";
import { ToastHost } from "@/components/Toast";
import { UndoBar } from "@/components/UndoBar";
import { usePrefsStore } from "@/store/prefs.store";
import { useShakeGesture } from "@/features/help/shake";
import { QuickTour } from "@/features/help/QuickTour";
import { hasSession } from "@/features/auth/access-policy";
import { OfflineBanner } from "@/components/OfflineBanner";
import { persistCache, restoreCache } from "@/offline/storage";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { restoreDrafts } from "@/offline/drafts";

export default function RootLayout() {
  const { colors, isDark } = useAppTheme();
  const motion = useStackMotionOptions();
  const themeHydrated = useThemeStore(s => s.hydrated);
  const hydrateTheme = useThemeStore(s => s.hydrate);
  useEffect(() => { void hydrateTheme(); void useDataSaverStore.getState().hydrate(); void usePrefsStore.getState().hydrate(); }, [hydrateTheme]);
  const hydrate = useAuthStore(s => s.hydrate);
  const userId = useAuthStore(s => s.user?.userId);
  const online = useNetworkStore(s => s.online);
  useChatLifecycle();
  useOutboxSender();
  useSyncQueueRunner();
  useHiddenVaultLifecycle();
  useNativePush();
  useEffect(() => observeNetwork(), []);
  useEffect(() => { void hydrate(); }, [hydrate]);
  const offlineSession = useAuthStore(s => s.offline);
  const signedIn = useAuthStore(hasSession);
  useShakeGesture(signedIn);
  // Reopened offline: as soon as the network is back, swap the saved profile for a live session.
  useEffect(() => { if (offlineSession && online === true) void hydrate(); }, [offlineSession, online, hydrate]);
  // Bring back last session's data and drafts for this account, then keep the on-device copy fresh.
  useEffect(() => {
    const scope = questionBankScope();
    if (userId == null || !scope) return;
    void restoreCache(userId, scope); void restoreDrafts(userId, scope);
    return persistCache(() => { const now = questionBankScope(); const id = useAuthStore.getState().user?.userId; return now && id != null ? { userId: id, scope: now } : null; });
  }, [userId]);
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
      <OfflineBanner online={online} />
      {!themeHydrated ? <LoadingState message="Đang tải…" /> : <Stack screenOptions={{ ...motion, headerStyle: { backgroundColor: colors.surface }, headerTintColor: colors.textPrimary,
        headerShadowVisible: false, headerTitleStyle: { fontSize: 16, fontWeight: "600" },
        contentStyle: { backgroundColor: colors.background } }}>
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="notifications" options={{ headerShown: false }} />
        <Stack.Screen name="search" options={{ title: "Tìm kiếm" }} />
        <Stack.Screen name="chat" options={{ headerShown: false, gestureEnabled: false }} />
        <Stack.Screen name="question" options={{ headerShown: false }} />
        <Stack.Screen name="social" options={{ headerShown: false }} />
        <Stack.Screen name="exam" options={{ title: "Đề thi" }} />
        <Stack.Screen name="game" options={{ headerShown: false }} />
        <Stack.Screen name="badges" options={{ headerShown: false }} />
        <Stack.Screen name="cosmetics" options={{ headerShown: false }} />
        <Stack.Screen name="settings" options={{ headerShown: false }} />
        <Stack.Screen name="help" options={{ title: "Trợ giúp" }} />
        <Stack.Screen name="profile" options={{ title: "Chỉnh sửa hồ sơ" }} />
      </Stack>}
      {signedIn && <QuickTour />}
      <UndoBar />
      <ToastHost />
    </View>
  </ThemeProvider></QueryClientProvider></SafeAreaProvider>;
}
