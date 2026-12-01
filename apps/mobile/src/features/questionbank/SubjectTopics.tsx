import { Text } from "react-native";
import { AppCard, ErrorState, LoadingState } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { catalogErrorMessage } from "./queries";
import { useSubjectTopics } from "./topics.queries";

export function SubjectTopics({ subjectId }: { subjectId: number }) {
  const { colors, typography } = useAppTheme();
  const topics = useSubjectTopics(subjectId);
  return <AppCard>
    <Text accessibilityRole="header" style={{ ...typography.subheading, color: colors.textPrimary }}>Chủ đề môn học</Text>
    {topics.isPending ? <LoadingState /> : topics.error
      ? <ErrorState message={catalogErrorMessage(topics.error)} onRetry={() => void topics.refetch()} />
      : topics.data?.length ? topics.data.map((topic, index) =>
        <Text key={topic.id ?? `missing-${index}`} style={{ ...typography.body, color: colors.textPrimary }}>{topic.name ?? "Chủ đề chưa có tên"}</Text>)
      : <Text style={{ ...typography.body, color: colors.textMuted }}>Môn này chưa có chủ đề đang dùng.</Text>}
  </AppCard>;
}
