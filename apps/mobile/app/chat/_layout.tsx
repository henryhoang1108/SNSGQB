import { Stack } from "expo-router";
import { ProtectedLayout } from "@/components/Access";
import { useAppTheme } from "@/theme/useAppTheme";
export default function ChatLayout() {
  const { colors: c } = useAppTheme();
  return <ProtectedLayout feature="Tin nhắn"><Stack screenOptions={{ headerStyle: { backgroundColor: c.surface }, headerTintColor: c.textPrimary, headerShadowVisible: false, contentStyle: { backgroundColor: c.background } }}>
    <Stack.Screen name="index" options={{ title: "Tin nhắn", headerShown: false }} /><Stack.Screen name="room" options={{ title: "Hội thoại" }} />
    <Stack.Screen name="create-group" options={{ title: "Tạo nhóm" }} /><Stack.Screen name="group" options={{ title: "Quản lý nhóm" }} />
    <Stack.Screen name="hidden" options={{ title: "Kho trò chuyện ẩn" }} />
  </Stack></ProtectedLayout>;
}
