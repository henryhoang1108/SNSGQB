import { Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import { Brand, Icon } from "@/components/design";
import type { IconName } from "@/components/design";
import { useAppTheme } from "@/theme/useAppTheme";
import { softSurface } from "@/theme/surfaces";
import { NotificationEntry } from "@/features/discovery/NotificationsScreen";
export type FeedFilter = "ALL" | "QUESTION" | "POST";
export function FeedHeader({ filter, onFilter }: { filter: FeedFilter; onFilter: (value: FeedFilter) => void }) {
  const { colors: c, isDark } = useAppTheme(); const paper = softSurface(c, isDark);
  const shortcut = (icon: IconName, label: string, path: "/social/people" | "/(tabs)/questions" | "/chat" | "/search", selected = false) =>
    <Pressable key={path} accessibilityRole="button" accessibilityLabel={label} onPress={() => router.push(path)} style={({ pressed }) => ({ ...paper, flex: 1, minWidth: 48, height: 58, borderRadius: 20, backgroundColor: selected ? c.primarySoft : c.surface, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.7 : 1 })}><Icon name={icon} color={c.primaryDark} size={27} /></Pressable>;
  return <View style={{ gap: 16 }}>
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}><Brand /><View style={{ flexDirection: "row", gap: 12 }}><NotificationEntry compact />
      <Pressable accessibilityRole="button" accessibilityLabel="Giao diện và cài đặt" onPress={() => router.push("/settings")} style={{ ...paper, width: 44, height: 44, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: c.surface }}><Icon name="settings" size={24} color={c.primaryDark} /></Pressable></View>
    </View>
    <Pressable accessibilityRole="button" accessibilityLabel="Tìm trong SQB" onPress={() => router.push("/search")} style={{ ...paper, minHeight: 44, paddingHorizontal: 17, paddingVertical: 10, borderRadius: 26, backgroundColor: c.surfaceMuted, flexDirection: "row", alignItems: "center", gap: 12 }}><Icon name="search" size={22} color={c.primaryDark} /><Text style={{ color: c.textMuted, fontSize: 14 }}>Tìm trong SQB</Text></Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel="Chia sẻ câu hỏi hoặc bài viết" onPress={() => router.push("/social/compose")} style={{ ...paper, minHeight: 64, borderRadius: 22, backgroundColor: c.surface, padding: 12, flexDirection: "row", alignItems: "center", gap: 12, overflow: "hidden" }}>
      <View accessible={false} accessibilityElementsHidden pointerEvents="none" style={{ position: "absolute", right: 24, top: 0, width: 95, height: 80, opacity: 0.23 }}><View style={{ position: "absolute", left: 43, top: -10, width: 1, height: 110, backgroundColor: c.primaryDark, transform: [{ rotate: "42deg" }] }} />{[0, 1, 2, 3, 4].map(i => <View key={i} style={{ position: "absolute", width: 24, height: 12, left: 14 + i * 10, top: 57 - i * 12, borderTopLeftRadius: 24, borderBottomRightRadius: 24, backgroundColor: c.primaryDark, transform: [{ rotate: i % 2 ? "-30deg" : "20deg" }] }} />)}</View>
      <View style={{ backgroundColor: c.primarySoft, width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" }}><Icon name="person" color={c.primaryDark} size={26} /></View>
      <View style={{ width: 1, height: 36, backgroundColor: c.divider }} /><Text style={{ flex: 1, color: c.textMuted, fontSize: 14 }}>Chia sẻ câu hỏi hoặc bài viết…</Text><View style={{ backgroundColor: c.hero, width: 40, height: 40, borderRadius: 14, alignItems: "center", justifyContent: "center" }}><Icon name="edit" color={c.onHero} size={22} /></View>
    </Pressable>
    <View style={{ flexDirection: "row", gap: 12 }}>{shortcut("people", "Bạn bè và cộng đồng", "/social/people", true)}{shortcut("book", "Ngân hàng câu hỏi", "/(tabs)/questions")}{shortcut("chat", "Tin nhắn", "/chat")}{shortcut("search", "Tìm kiếm", "/search")}</View>
    <View style={{ gap: 8, marginTop: 0 }}><Text accessibilityRole="header" style={{ fontSize: 24, lineHeight: 30, fontWeight: "800", letterSpacing: -0.6, color: c.textPrimary }}>Bảng tin</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{([{ value: "ALL", label: "Tất cả" }, { value: "QUESTION", label: "Câu hỏi" }, { value: "POST", label: "Bài viết" }] as const).map(item => <Pressable key={item.value} accessibilityRole="button" accessibilityState={{ selected: filter === item.value }} onPress={() => onFilter(item.value)} style={{ minHeight: 44, paddingHorizontal: 15, justifyContent: "center", borderRadius: 24, backgroundColor: filter === item.value ? c.hero : c.surfaceMuted }}><Text style={{ fontSize: 13, color: filter === item.value ? c.onHero : c.textPrimary }}>{item.label}</Text></Pressable>)}
      <View accessibilityLabel="Thảo luận: backend chưa hỗ trợ phân loại riêng" style={{ minHeight: 44, paddingHorizontal: 12, justifyContent: "center", borderRadius: 24, backgroundColor: c.surfaceMuted, opacity: 0.55 }}><Text style={{ fontSize: 13, color: c.textMuted }}>Thảo luận</Text></View></View>
    </View>
  </View>;
}
