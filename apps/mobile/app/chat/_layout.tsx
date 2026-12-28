import { router, Stack } from "expo-router";
import { AppButton } from "@/components/ui";
import { helpHeader } from "@/features/help/HelpButton";
import { ProtectedLayout } from "@/components/Access";
import { useAppTheme } from "@/theme/useAppTheme";
import { useStackMotionOptions } from "@/navigation/motion";
export default function ChatLayout() {
  const { colors: c } = useAppTheme();
  const motion = useStackMotionOptions();
  return <ProtectedLayout><Stack screenOptions={{
    ...motion,
    headerStyle: { backgroundColor: c.surface },
    headerTintColor: c.textPrimary,
    headerShadowVisible: false,
    contentStyle: { backgroundColor: c.background },
    headerLeft: () => <AppButton compact iconOnly icon="back" title="Quay lại" variant="ghost" onPress={() => {
      if (router.canGoBack()) router.back();
      else router.replace("/(tabs)/messages");
    }} />,
  }}>
    <Stack.Screen name="index" options={{ title: "Tin nhắn", headerShown: false }} /><Stack.Screen name="room" options={{ title: "Hội thoại", gestureEnabled: false }} />
    <Stack.Screen name="create-group" options={{ title: "Tạo nhóm", ...helpHeader("chat") }} /><Stack.Screen name="group" options={{ title: "Quản lý thành viên" }} />
    <Stack.Screen name="members" options={{ title: "Thành viên" }} /><Stack.Screen name="search" options={{ title: "Tìm tin nhắn" }} /><Stack.Screen name="media" options={{ title: "File phương tiện và liên kết" }} />
    <Stack.Screen name="group-add" options={{ title: "Thêm thành viên" }} /><Stack.Screen name="group-info" options={{ title: "Tên và ảnh nhóm" }} />
    <Stack.Screen name="invitations" options={{ title: "Lời mời nhóm" }} />
    <Stack.Screen name="hidden" options={{ title: "Kho trò chuyện ẩn", ...helpHeader("chat") }} />
    <Stack.Screen name="options" options={{ title: "Tùy chọn hội thoại" }} />
  </Stack></ProtectedLayout>;
}
