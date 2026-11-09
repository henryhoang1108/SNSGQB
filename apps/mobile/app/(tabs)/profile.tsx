import { Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";

import { useAuthStore } from "@/store/auth.store";
import { colors } from "@/theme/colors";
import { ExitApp } from "@/components/ExitApp";
import { DEMO_MODE } from "@/demo";

export default function ProfileScreen() {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);

  async function onLogout() {
    await logout();
    router.replace("/(auth)/login");
  }

  return (
    <View style={styles.container}>
      <Text style={styles.name}>{user?.fullName ?? "Chưa đăng nhập"}</Text>
      <Text style={styles.role}>{user?.role ?? ""}</Text>

      <Pressable style={styles.row} onPress={() => router.push("/settings")}>
        <Text style={styles.rowText}>Cài đặt thông báo</Text>
      </Pressable>
      <ExitApp />
      <Pressable style={styles.row} onPress={() => router.push("/game")}>
        <Text style={styles.rowText}>Minigame & xếp hạng</Text>
      </Pressable>

      {DEMO_MODE ? <Text style={styles.role}>Bạn đang xem thử bằng dữ liệu mẫu.</Text> : <Pressable style={styles.logout} onPress={onLogout}>
        <Text style={styles.logoutText}>Đăng xuất</Text>
      </Pressable>}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24, backgroundColor: colors.background },
  name: { fontSize: 20, fontWeight: "700", color: colors.textPrimary },
  role: { color: colors.textSecondary, marginBottom: 20 },
  row: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    padding: 16,
    marginBottom: 10,
  },
  rowText: { color: colors.textPrimary },
  logout: { marginTop: 24, padding: 16, borderRadius: 10, backgroundColor: colors.danger },
  logoutText: { color: colors.textOnPrimary, textAlign: "center", fontWeight: "600" },
});
