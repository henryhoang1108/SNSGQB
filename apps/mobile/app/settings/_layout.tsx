import { Stack } from "expo-router";
import { useAppTheme } from "@/theme/useAppTheme";
import { useStackMotionOptions } from "@/navigation/motion";

export default function SettingsLayout() {
  const { colors: c } = useAppTheme();
  const motion = useStackMotionOptions();
  return <Stack screenOptions={{ ...motion, headerStyle: { backgroundColor: c.surface }, headerTintColor: c.textPrimary, headerShadowVisible: false,
    headerTitleStyle: { fontSize: 16, fontWeight: "600" }, contentStyle: { backgroundColor: c.background } }}>
    <Stack.Screen name="index" options={{ title: "Cài đặt" }} />
    <Stack.Screen name="appearance" options={{ title: "Giao diện" }} />
    <Stack.Screen name="data-saver" options={{ title: "Tiết kiệm dữ liệu" }} />
    <Stack.Screen name="notifications" options={{ title: "Cài đặt thông báo" }} />
    <Stack.Screen name="devices" options={{ title: "Quản lý thiết bị" }} />
    <Stack.Screen name="sync" options={{ title: "Đang chờ đồng bộ" }} />
  </Stack>;
}
