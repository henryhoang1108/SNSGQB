import { Text, View } from "react-native";
import { ErrorState, LoadingState } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { catalogErrorMessage } from "./queries";
import { useSubjectTopics } from "./topics.queries";

const collator = new Intl.Collator("vi", { numeric: true, sensitivity: "base" });

export function SubjectTopics({ subjectId }: { subjectId: number }) {
  const { colors: c } = useAppTheme();
  const topics = useSubjectTopics(subjectId);
  // Names usually start with a chapter mark ("I: …", "II: …"): sort them so chapters read in order.
  const rows = [...(topics.data ?? [])].sort((a, b) => collator.compare(a.name ?? "", b.name ?? ""));
  return <View style={{ gap: 8 }}>
    <Text accessibilityRole="header" style={{ color: c.textMuted, fontSize: 12.5, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase" }}>
      Chủ đề{rows.length ? ` · ${rows.length}` : ""}
    </Text>
    {topics.isPending ? <LoadingState /> : topics.error
      ? <ErrorState message={catalogErrorMessage(topics.error)} onRetry={() => void topics.refetch()} />
      : rows.length ? <View>{rows.map((topic, index) =>
        <View key={topic.id ?? `missing-${index}`} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 11, borderBottomWidth: index === rows.length - 1 ? 0 : 1, borderBottomColor: c.divider }}>
          <Text style={{ width: 22, color: c.textMuted, fontSize: 13, fontWeight: "700", textAlign: "right" }}>{index + 1}</Text>
          <Text style={{ flex: 1, color: c.textPrimary, fontSize: 15 }}>{topic.name ?? "Chủ đề chưa có tên"}</Text>
        </View>)}</View>
      : <Text style={{ color: c.textMuted, fontSize: 14 }}>Môn này chưa có chủ đề đang dùng.</Text>}
  </View>;
}
