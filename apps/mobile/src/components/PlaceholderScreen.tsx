import { Text, View } from "react-native";
import { router } from "expo-router";
import { useAppTheme } from "@/theme/useAppTheme";
import { AppButton, AppCard, ScreenContainer } from "./ui";
import { Brand, Eyebrow, Icon, StudyArtwork } from "./design";

export function PlaceholderScreen({ title, fullSafeArea = false }: { title: string; fullSafeArea?: boolean }) {
  const { colors: c, typography } = useAppTheme();
  return <ScreenContainer fullSafeArea={fullSafeArea}>
    <View style={{ paddingVertical: 5 }}><Brand small /></View>
    <View style={{ gap: 10 }}><Eyebrow>MỘT GÓC NHỎ ĐỂ TIẾN XA</Eyebrow>
      <Text accessibilityRole="header" style={{ ...typography.title, color: c.textPrimary }}>{title}</Text>
      <Text style={{ ...typography.body, color: c.textMuted }}>Kiến thức luôn bắt đầu từ một câu hỏi hay.</Text>
    </View>
    <View style={{ borderRadius: 28, backgroundColor: c.hero, padding: 26, gap: 25, alignItems: "flex-start" }}>
      <StudyArtwork />
      <Text style={{ color: c.onHero, fontSize: 28, lineHeight: 36, fontWeight: "600", letterSpacing: -0.7 }}>Học sâu hơn.{"\n"}Cùng nhau tốt hơn.</Text>
      <View style={{ borderRadius: 20, paddingHorizontal: 12, paddingVertical: 7, backgroundColor: c.heroShape }}>
        <Text style={{ color: c.heroMuted, fontSize: 10, letterSpacing: 1.1, fontWeight: "600" }}>ĐANG ĐƯỢC CHUẨN BỊ</Text>
      </View>
    </View>
    <AppCard style={{ flexDirection: "row", alignItems: "flex-start", gap: 14 }}>
      <View style={{ padding: 10, borderRadius: 12, backgroundColor: c.primarySoft }}><Icon name="sparkle" color={c.primaryDark} size={19} /></View>
      <View style={{ flex: 1, gap: 6 }}><Text style={{ fontSize: 15, fontWeight: "600", color: c.textPrimary }}>Một trải nghiệm đang thành hình</Text>
        <Text style={{ fontSize: 13, lineHeight: 21, color: c.textMuted }}>Chức năng này chưa được triển khai. Trong lúc chờ, cùng khám phá những chia sẻ trên trang chủ nhé.</Text>
      </View>
    </AppCard>
    <AppButton title="Khám phá trang chủ" variant="secondary" onPress={() => router.replace("/(tabs)")} />
  </ScreenContainer>;
}
