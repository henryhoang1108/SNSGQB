import { useEffect, useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { AppTextInput, EmptyState, ScreenContainer } from "@/components/ui";
import { Icon } from "@/components/design";
import { useAppTheme } from "@/theme/useAppTheme";
import { softSurface } from "@/theme/surfaces";
import { useAuthStore } from "@/store/auth.store";
import { helpTopics, searchHelp, type HelpTopicId } from "./content";

/** Frequently asked questions. "?" buttons open it on one topic: /help?topic=proposal. */
export default function HelpScreen() {
  const { colors: c, typography, isDark } = useAppTheme();
  const role = useAuthStore(s => s.user?.role);
  const { topic } = useLocalSearchParams<{ topic?: string }>();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<Record<string, boolean>>({});
  useEffect(() => { if (topic) setOpen({ [topic]: true }); }, [topic]);
  // Lecturers do not need the student-only topics first and the other way round; the rest stay visible to everyone.
  const forRole = useMemo(() => {
    const own = helpTopics.filter(t => !t.who || t.who === role);
    const other = helpTopics.filter(t => t.who && t.who !== role);
    return role ? [...own, ...other] : helpTopics;
  }, [role]);
  const topics = searchHelp(query, forRole);
  const searching = !!query.trim();
  return <ScreenContainer>
    <View style={{ gap: 6, paddingTop: 8 }}>
      <Text accessibilityRole="header" style={{ ...typography.title, color: c.textPrimary }}>Trợ giúp</Text>
      <Text style={{ color: c.textMuted, fontSize: 14, lineHeight: 20 }}>Câu hỏi thường gặp theo từng chức năng. Mẹo: lắc máy ở bất kỳ đâu để mở màn này.</Text>
    </View>
    <AppTextInput label="Tìm trong trợ giúp" placeholder="Ví dụ: hoàn tác, nhập file, kho ẩn…" value={query} onChangeText={setQuery} autoCorrect={false} />
    {!topics.length && <EmptyState title="Không tìm thấy câu trả lời" description="Thử từ khóa khác, ví dụ: đăng bài, PIN, nộp bài." />}
    {topics.map(t => {
      const expanded = searching || !!open[t.id];
      return <View key={t.id} style={{ ...softSurface(c, isDark), borderRadius: 20, backgroundColor: c.surface, borderWidth: 1, borderColor: c.divider, overflow: "hidden" }}>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded }} accessibilityLabel={t.title}
          onPress={() => setOpen(prev => ({ ...prev, [t.id]: !prev[t.id] }))}
          style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, opacity: pressed ? 0.75 : 1 })}>
          <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: c.primarySoft, alignItems: "center", justifyContent: "center" }}><Icon name={t.icon} size={18} color={c.primaryDark} /></View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: c.textPrimary, fontSize: 15, fontWeight: "700" }}>{t.title}</Text>
            <Text style={{ color: c.textMuted, fontSize: 12 }}>{t.who === "STUDENT" ? "Sinh viên · " : t.who === "LECTURER" ? "Giảng viên · " : ""}{t.items.length} câu hỏi</Text>
          </View>
          {!searching && <Icon name="chevronDown" size={16} color={c.textMuted} />}
        </Pressable>
        {expanded && <View style={{ paddingHorizontal: 14, paddingBottom: 14, gap: 12 }}>
          {t.items.map(item => <View key={item.q} style={{ gap: 4, paddingTop: 10, borderTopWidth: 0.5, borderTopColor: c.divider }}>
            <Text style={{ color: c.textPrimary, fontSize: 14, fontWeight: "700" }}>{item.q}</Text>
            <Text selectable style={{ color: c.textSecondary, fontSize: 14, lineHeight: 21 }}>{item.a}</Text>
          </View>)}
        </View>}
      </View>;
    })}
  </ScreenContainer>;
}
export type { HelpTopicId };
