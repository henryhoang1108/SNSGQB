import { Stack } from "expo-router";
import { helpHeader } from "@/features/help/HelpButton";
import { ProtectedLayout } from "@/components/Access";
import { useAppTheme } from "@/theme/useAppTheme";
import { useStackMotionOptions } from "@/navigation/motion";
export default function ChatLayout() {
  const { colors: c } = useAppTheme();
  const motion = useStackMotionOptions();
  return <ProtectedLayout><Stack screenOptions={{ ...motion, headerStyle: { backgroundColor: c.surface }, headerTintColor: c.textPrimary, headerShadowVisible: false, contentStyle: { backgroundColor: c.background } }}>
    <Stack.Screen name="index" options={{ title: "Tin nhắn", headerShown: false }} /><Stack.Screen name="room" options={{ title: "Hội thoại" }} />
    <Stack.Screen name="create-group" options={{ title: "Tạo nhóm", ...helpHeader("chat") }} /><Stack.Screen name="group" options={{ title: "Quản lý nhóm" }} />
    <Stack.Screen name="invitations" options={{ title: "Lời mời nhóm" }} />
    <Stack.Screen name="hidden" options={{ title: "Kho trò chuyện ẩn", ...helpHeader("chat") }} />
    <Stack.Screen name="options" options={{ title: "Tùy chọn hội thoại" }} />
  </Stack></ProtectedLayout>;
}
