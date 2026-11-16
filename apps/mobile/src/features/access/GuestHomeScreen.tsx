import { Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import { AppButton, Feedback, ScreenContainer } from "@/components/ui";
import { Brand, Icon } from "@/components/design";
import type { IconName } from "@/components/design";
import { useAppTheme } from "@/theme/useAppTheme";
import { useAuthStore } from "@/store/auth.store";
import { IllustrativeFeed } from "@/features/social/IllustrativeFeed";
import { softSurface } from "@/theme/surfaces";
function Shortcut({ title, label, icon, onPress, compact = false }: { title: string; label: string; icon: IconName; onPress: () => void; compact?: boolean }) {
  const { colors: c, isDark } = useAppTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress}
    style={({ pressed }) => ({ ...softSurface(c, isDark), minWidth: compact ? 48 : 52, minHeight: compact ? 48 : 58, padding: 12, flex: compact ? undefined : 1, borderRadius: compact ? 20 : 22, backgroundColor: c.surface, opacity: pressed ? 0.65 : 1, justifyContent: "center", alignItems: "center" })}>
    <Icon name={icon} color={c.primaryDark} size={compact ? 23 : 26} />
  </Pressable>;
}
export default function GuestHomeScreen() {
  const { colors: c, isDark } = useAppTheme(); const { restoring, restoreError, hydrate } = useAuthStore();
  return <ScreenContainer fullSafeArea><View style={{ gap: 16 }}>
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}><Brand small /><View style={{ flexDirection: "row", gap: 8 }}>
      <Shortcut compact title="Thông báo" label="Thông báo" icon="bell" onPress={() => router.push("/notifications")} />
      <Shortcut compact title="Giao diện & cài đặt" label="Cài đặt" icon="settings" onPress={() => router.push("/settings")} />
    </View></View>
    <Pressable accessibilityRole="button" accessibilityLabel="Tìm kiếm môn học, bài viết và người dùng" onPress={() => router.push("/search")} style={({ pressed }) => ({ ...softSurface(c, isDark), minHeight: 48, borderRadius: 26, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: c.surfaceMuted, flexDirection: "row", gap: 10, alignItems: "center", opacity: pressed ? 0.7 : 1 })}><Icon name="search" size={19} color={c.textMuted} /><Text style={{ color: c.textMuted, fontSize: 14, flex: 1 }}>Tìm trong SQB</Text></Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel="Soạn bài viết. Cần phiên truy cập hợp lệ" onPress={() => router.push("/social/compose")} style={({ pressed }) => ({ ...softSurface(c, isDark), flexDirection: "row", alignItems: "center", gap: 12, padding: 16, minHeight: 78, borderRadius: 26, backgroundColor: c.surface, opacity: pressed ? 0.7 : 1 })}>
      <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: c.primarySoft, justifyContent: "center", alignItems: "center" }}><Icon name="person" color={c.primaryDark} size={23} /></View>
      <Text style={{ color: c.textMuted, fontSize: 14, flex: 1 }}>Chia sẻ câu hỏi hoặc bài viết…</Text><View style={{ width: 42, height: 42, borderRadius: 16, backgroundColor: c.hero, alignItems: "center", justifyContent: "center" }}><Icon name="edit" color={c.onHero} size={22} /></View>
    </Pressable>
    <View style={{ flexDirection: "row", gap: 10 }}>
      <Shortcut title="Bảng tin cộng đồng" label="Cộng đồng" icon="people" onPress={() => router.push("/social/feed")} />
      <Shortcut title="Ngân hàng câu hỏi" label="Câu hỏi" icon="book" onPress={() => router.push("/(tabs)/questions")} />
      <Shortcut title="Tin nhắn" label="Tin nhắn" icon="chat" onPress={() => router.push("/chat")} />
      <Shortcut title="Tìm kiếm toàn hệ thống" label="Bạn bè" icon="search" onPress={() => router.push("/social/people")} />
    </View>
    <IllustrativeFeed />
    <View style={{ gap: 8, borderTopWidth: 1, borderColor: c.divider, paddingTop: 14 }}><Text style={{ color: c.textMuted, fontSize: 12, lineHeight: 19 }}>{restoring ? "Đang kết nối với phiên đã lưu…" : "Kết nối phiên hợp lệ để xem bảng tin và tương tác thật."}</Text><Feedback tone="error" message={restoreError} /><AppButton icon="refresh" compact title="Khôi phục phiên đã được cấp" variant="ghost" loading={restoring} disabled={restoring} onPress={() => { void hydrate().catch(() => {}); }} /></View>
  </View></ScreenContainer>;
}
