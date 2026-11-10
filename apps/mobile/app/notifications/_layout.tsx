import { Stack } from "expo-router";
import { ProtectedLayout } from "@/components/Access";
import { useAppTheme } from "@/theme/useAppTheme";
export default function NotificationsLayout() {
  const { colors: c } = useAppTheme();
  return <ProtectedLayout feature="Thông báo"><Stack screenOptions={{ headerStyle: { backgroundColor: c.surface }, headerTintColor: c.textPrimary, contentStyle: { backgroundColor: c.background }, headerShadowVisible: false }}>
    <Stack.Screen name="index" options={{ title: "Thông báo" }} /><Stack.Screen name="detail" options={{ title: "Chi tiết thông báo" }} />
  </Stack></ProtectedLayout>;
}
