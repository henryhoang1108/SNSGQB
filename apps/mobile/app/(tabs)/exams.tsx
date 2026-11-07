import { StyleSheet, Text, View } from "react-native";

import { colors } from "@/theme/colors";
import { LecturerOnly } from "@/components/Access";

export default function ExamsScreen() {
  return (
    <LecturerOnly><View style={styles.container}>
      <Text style={styles.title}>Đề thi</Text>
      <Text style={styles.muted}>
        Chức năng đang được chuẩn bị.
      </Text>
    </View></LecturerOnly>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24, backgroundColor: colors.background },
  title: { fontSize: 20, fontWeight: "700", color: colors.textPrimary, marginBottom: 8 },
  muted: { color: colors.textSecondary, lineHeight: 22 },
});
