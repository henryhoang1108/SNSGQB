import { Link, Stack } from "expo-router";
import { StyleSheet, Text, View } from "react-native";

import { useAppTheme } from "@/theme/useAppTheme";
import type { AppColors } from "@/theme/colors";

export default function NotFoundScreen() {
  const { colors } = useAppTheme();
  const styles = createStyles(colors);
  return (
    <View style={styles.container}>
      <Stack.Screen options={{ title: "Không tìm thấy trang" }} />
      <Text style={styles.text}>Trang này không tồn tại.</Text>
      <Link href="/" style={styles.link}>Về trang chính</Link>
    </View>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  container: { flex: 1, justifyContent: "center", alignItems: "center", padding: 24, backgroundColor: colors.background },
  text: { color: colors.textPrimary, marginBottom: 16 },
  link: { color: colors.primaryDark },
});
