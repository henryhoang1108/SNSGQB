import { useEffect } from "react";
import { AppState, Text, View } from "react-native";
import { Stack } from "expo-router";
import { QueryClientProvider } from "@tanstack/react-query";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { useAuthStore, syncDeviceFid } from "@/store/auth.store";
import { observeNetwork, useNetworkStore } from "@/store/network.store";
import { queryClient } from "@/api/query-client";
import { chatSocket } from "@/realtime/stomp";
import { colors } from "@/theme/colors";
import { DEMO_MODE } from "@/demo";

export default function RootLayout() {
  const hydrate = useAuthStore(s => s.hydrate);
  const userId = useAuthStore(s => s.user?.userId);
  const online = useNetworkStore(s => s.online);
  useEffect(() => observeNetwork(), []);
  useEffect(() => { void hydrate(); }, [hydrate]);
  useEffect(() => {
    if (DEMO_MODE || !userId || online === false) { chatSocket.disconnect(); return; }
    chatSocket.connect();
    void syncDeviceFid().catch(() => {});
    const listener = AppState.addEventListener("change", state => {
      if (state === "active") { chatSocket.connect(); void syncDeviceFid().catch(() => {}); }
      else chatSocket.disconnect();
    });
    return () => { listener.remove(); chatSocket.disconnect(); };
  }, [userId, online]);
  return <SafeAreaProvider><QueryClientProvider client={queryClient}>
    <StatusBar style="dark" />
    <View style={{ flex: 1 }}>
      {online === false && <SafeAreaView edges={["top"]} style={{ backgroundColor: colors.danger }}>
        <Text accessibilityRole="alert" accessibilityLiveRegion="assertive" style={{ color: colors.textOnPrimary, padding: 10, textAlign: "center" }}>Không có kết nối mạng</Text>
      </SafeAreaView>}
      <Stack screenOptions={{ headerStyle: { backgroundColor: colors.surface }, headerTintColor: colors.textPrimary,
        contentStyle: { backgroundColor: colors.background } }}>
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="chat" options={{ title: "Tin nhắn" }} />
        <Stack.Screen name="question" options={{ title: "Câu hỏi" }} />
        <Stack.Screen name="exam" options={{ title: "Đề thi" }} />
        <Stack.Screen name="game" options={{ title: "Minigame" }} />
        <Stack.Screen name="settings" options={{ title: "Cài đặt" }} />
      </Stack>
    </View>
  </QueryClientProvider></SafeAreaProvider>;
}
