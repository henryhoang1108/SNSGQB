import { Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import { Brand, Icon } from "@/components/design";
import { AppButton } from "@/components/ui";
import { SegmentedControl } from "@/components/SegmentedControl";
import { useAppTheme } from "@/theme/useAppTheme";
import { softSurface } from "@/theme/surfaces";
import { NotificationEntry } from "@/features/discovery/NotificationsScreen";
export type FeedFilter = "ALL" | "QUESTION" | "POST";
export function FeedHeader({ filter, onFilter }: { filter: FeedFilter; onFilter: (value: FeedFilter) => void }) {
  const { colors: c, isDark } = useAppTheme(); const paper = softSurface(c, isDark);
  return <View style={{ gap: 18 }}>
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}><Brand /><View style={{ flexDirection: "row", gap: 4 }}><NotificationEntry compact />
      <AppButton compact iconOnly icon="calendar" title="Điểm danh hằng ngày" variant="ghost" onPress={() => router.push("/game")} />
      <AppButton compact iconOnly icon="play" title="Video bài giảng" variant="ghost" onPress={() => router.push("/social/videos")} />
      <AppButton compact iconOnly icon="settings" title="Giao diện và cài đặt" variant="ghost" onPress={() => router.push("/settings")} /></View>
    </View>
    <Pressable accessibilityRole="button" accessibilityLabel="Tìm trong SQB" onPress={() => router.push("/search")} style={({ pressed }) => ({ minHeight: 48, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 16, borderWidth: 0.5, borderColor: c.border, backgroundColor: pressed ? c.primarySoft : c.surfaceMuted, flexDirection: "row", alignItems: "center", gap: 10 })}><Icon name="search" size={20} color={c.textMuted} /><Text style={{ color: c.textMuted, fontSize: 14 }}>Tìm trong SQB</Text></Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel="Soạn bài viết" onPress={() => router.push("/social/compose")} style={({ pressed }) => ({ ...paper, minHeight: 68, borderRadius: 16, backgroundColor: c.surface, padding: 14, flexDirection: "row", alignItems: "center", gap: 12, overflow: "hidden", opacity: pressed ? 0.8 : 1 })}>
      <View accessible={false} accessibilityElementsHidden pointerEvents="none" style={{ position: "absolute", right: 24, top: 0, width: 95, height: 80, opacity: 0.12 }}><View style={{ position: "absolute", left: 43, top: -10, width: 1, height: 110, backgroundColor: c.primaryDark, transform: [{ rotate: "42deg" }] }} />{[0, 1, 2, 3, 4].map(i => <View key={i} style={{ position: "absolute", width: 24, height: 12, left: 14 + i * 10, top: 57 - i * 12, borderTopLeftRadius: 24, borderBottomRightRadius: 24, backgroundColor: c.primaryDark, transform: [{ rotate: i % 2 ? "-30deg" : "20deg" }] }} />)}</View>
      <View style={{ backgroundColor: c.primarySoft, width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" }}><Icon name="person" color={c.primaryDark} size={21} /></View>
      <Text style={{ flex: 1, color: c.textMuted, fontSize: 14 }}>Viết bài…</Text><View style={{ backgroundColor: c.hero, width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" }}><Icon name="edit" color={c.onHero} size={20} /></View>
    </Pressable>
    <View style={{ gap: 10 }}><Text accessibilityRole="header" style={{ fontSize: 23, lineHeight: 30, fontWeight: "700", letterSpacing: -0.5, color: c.textPrimary }}>Bảng tin</Text>
      <SegmentedControl label="Lọc bảng tin" value={filter} onChange={onFilter}
        options={[{ value: "ALL", label: "Tất cả" }, { value: "QUESTION", label: "Câu hỏi" }, { value: "POST", label: "Bài viết" }]} />
    </View>
  </View>;
}
