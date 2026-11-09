import { Alert, BackHandler, Platform, Pressable, Text } from "react-native";
import { useAppTheme } from "@/theme/useAppTheme";
export function ExitApp() {
  const { colors } = useAppTheme();
  return <Pressable accessibilityRole="button" onPress={() => {
    if (Platform.OS === "android") BackHandler.exitApp();
    else Alert.alert("Đóng ứng dụng", "Vuốt lên để về màn hình chính, sau đó đóng SQB trong trình chuyển đổi ứng dụng.");
  }} style={{ padding: 16, alignItems: "center" }}><Text style={{ color: colors.textMuted }}>Đóng ứng dụng</Text></Pressable>;
}
