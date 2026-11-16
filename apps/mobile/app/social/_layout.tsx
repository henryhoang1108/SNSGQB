import { Stack } from "expo-router";
import { ProtectedLayout } from "@/components/Access";
import { useAppTheme } from "@/theme/useAppTheme";
import { useStackMotionOptions } from "@/navigation/motion";
export default function SocialLayout() {
  const { colors: c } = useAppTheme();
  const motion = useStackMotionOptions();
  return <ProtectedLayout feature="Cộng đồng"><Stack screenOptions={{ ...motion, headerStyle: { backgroundColor: c.surface }, headerTintColor: c.textPrimary, contentStyle: { backgroundColor: c.background }, headerShadowVisible: false }}>
    <Stack.Screen name="feed" options={{ title: "Cộng đồng", headerShown: true }} />
    <Stack.Screen name="post" options={{ title: "Bài viết" }} />
    <Stack.Screen name="compose" options={{ title: "Soạn bài viết", gestureEnabled: false }} />
    <Stack.Screen name="comments" options={{ title: "Bình luận" }} />
    <Stack.Screen name="report" options={{ title: "Báo cáo bài viết" }} />
    <Stack.Screen name="people" options={{ title: "Tìm kiếm người dùng" }} />
    <Stack.Screen name="relationships" options={{ title: "Các mối quan hệ" }} />
    <Stack.Screen name="user" options={{ title: "Hồ sơ người dùng" }} />
    <Stack.Screen name="my-posts" options={{ title: "Bài viết của tôi" }} />
    <Stack.Screen name="user-posts" options={{ title: "Bài viết của người dùng" }} />
    <Stack.Screen name="videos" options={{ title: "Video bài giảng" }} />
  </Stack></ProtectedLayout>;
}
