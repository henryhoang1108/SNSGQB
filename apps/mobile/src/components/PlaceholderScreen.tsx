import { Text, View } from "react-native";
import { router } from "expo-router";
import { useAppTheme } from "@/theme/useAppTheme";
import { AppButton, AppCard, ScreenContainer } from "./ui";
import { Brand, Icon } from "./design";

export function PlaceholderScreen({ title, fullSafeArea = false }: { title: string; fullSafeArea?: boolean }) {
  const { colors: c, typography } = useAppTheme();
  return <ScreenContainer fullSafeArea={fullSafeArea}>
    <View style={{ paddingVertical: 5 }}><Brand small /></View>
    <View style={{ gap: 10 }}>
      <Text accessibilityRole="header" style={{ ...typography.title, color: c.textPrimary }}>{title}</Text>
    </View>
    <View style={{ borderRadius: 28, backgroundColor: c.hero, padding: 26, gap: 25, alignItems: "flex-start" }}>
      <Icon name="book" color={c.onHero} size={36} />
      <View style={{ borderRadius: 20, paddingHorizontal: 12, paddingVertical: 7, backgroundColor: c.heroShape }}>
        <Text style={{ color: c.heroMuted, fontSize: 10, letterSpacing: 1.1, fontWeight: "600" }}>ĐANG ĐƯỢC CHUẨN BỊ</Text>
      </View>
    </View>
    <AppCard style={{ flexDirection: "row", alignItems: "flex-start", gap: 14 }}>
      <View style={{ padding: 10, borderRadius: 12, backgroundColor: c.primarySoft }}><Icon name="sparkle" color={c.primaryDark} size={19} /></View>
      <View style={{ flex: 1, gap: 6 }}><Text style={{ fontSize: 15, fontWeight: "600", color: c.textPrimary }}>Chưa triển khai</Text>
        <Text style={{ fontSize: 13, lineHeight: 21, color: c.textMuted }}>Chức năng này hiện chưa khả dụng.</Text>
      </View>
    </AppCard>
    <AppButton title="Khám phá trang chủ" variant="secondary" onPress={() => router.replace("/(tabs)")} />
  </ScreenContainer>;
}
