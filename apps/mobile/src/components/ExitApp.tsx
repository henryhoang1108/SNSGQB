import { Alert, BackHandler, Platform, Pressable, Text } from "react-native";
import { colors } from "@/theme/colors";
export function ExitApp() {
  return <Pressable accessibilityRole="button" onPress={() => {
    if (Platform.OS === "android") BackHandler.exitApp();
    else Alert.alert("Đóng ứng dụng", "Vuốt lên để về màn hình chính, sau đó đóng SQB trong trình chuyển đổi ứng dụng.");
  }} style={{ padding: 16, alignItems: "center" }}><Text style={{ color: colors.textSecondary }}>Đóng ứng dụng</Text></Pressable>;
}
