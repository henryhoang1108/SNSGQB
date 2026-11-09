import { Stack } from "expo-router";
import { ProtectedLayout } from "@/components/Access";
import { useAppTheme } from "@/theme/useAppTheme";
export default function SocialLayout() {
  const { colors: c } = useAppTheme();
  return <ProtectedLayout><Stack screenOptions={{ headerStyle: { backgroundColor: c.surface }, headerTintColor: c.textPrimary, contentStyle: { backgroundColor: c.background }, headerShadowVisible: false }}>
    <Stack.Screen name="post" options={{ title: "Bài viết" }} />
    <Stack.Screen name="compose" options={{ title: "Soạn bài viết", gestureEnabled: false }} />
    <Stack.Screen name="comments" options={{ title: "Bình luận" }} />
  </Stack></ProtectedLayout>;
}
