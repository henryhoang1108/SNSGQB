import { Stack } from "expo-router";
import { ProtectedLayout } from "@/components/Access";
import { useAppTheme } from "@/theme/useAppTheme";
import { stackBackOptions } from "@/navigation/motion";
export default function NotificationsLayout() {
  const { colors: c } = useAppTheme();
  return <ProtectedLayout feature="Thông báo"><Stack screenOptions={{ ...stackBackOptions, headerStyle: { backgroundColor: c.surface }, headerTintColor: c.textPrimary, contentStyle: { backgroundColor: c.background }, headerShadowVisible: false }}>
    <Stack.Screen name="index" options={{ title: "Thông báo" }} /><Stack.Screen name="detail" options={{ title: "Chi tiết thông báo" }} />
  </Stack></ProtectedLayout>;
}
