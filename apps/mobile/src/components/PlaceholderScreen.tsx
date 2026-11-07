import { StyleSheet, Text, View } from "react-native";

import { colors } from "@/theme/colors";

export function PlaceholderScreen({ title }: { title: string }) {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.description}>Chức năng đang được chuẩn bị.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24, backgroundColor: colors.background },
  title: { fontSize: 20, fontWeight: "700", color: colors.textPrimary, marginBottom: 8 },
  description: { color: colors.textSecondary, lineHeight: 22 },
});
