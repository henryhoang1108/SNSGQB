import { Text, View } from "react-native";
import { AppCard } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { PracticeImage } from "@/features/practice/components";
import { difficultyLabels } from "@/features/questionbank/proposal.model";
import { formatDateTime } from "@/utils/date-time";
import type { ExamDetail } from "./model";
const levels = { easy: "Dễ", medium: "Trung bình", hard: "Khó", unclassified: "Chưa phân loại" } as const;
export function ExamStatistic({ statistic }: { statistic: ExamDetail["statistic"] }) {
  const { colors } = useAppTheme();
  if (!statistic) return null;
  const values = (Object.keys(levels) as (keyof typeof levels)[]).flatMap(level => {
    const count = statistic[`${level}_count`];
    return count == null ? [] : [`${levels[level]}: ${count}`];
  });
  return <Text style={{ color: colors.textMuted }}>{values.join(" · ")}</Text>;
}
export function ExamMatrices({ exam }: { exam: ExamDetail }) {
  const { colors } = useAppTheme();
  const matrix = exam.difficulty_matrix;
  const rows = exam.topic_matrix?.rows ?? [];
  if (!matrix?.requested && !rows.length) return null;
  return <AppCard><Text style={{ color: colors.textPrimary, fontWeight: "600" }}>Ma trận đề thi</Text>
    {matrix?.requested && (Object.keys(levels) as (keyof typeof levels)[]).map(level => {
      const weight = matrix.requested?.[level];
      const actual = matrix.actual?.[`${level}_count`];
      return weight == null ? null : <Text key={level} style={{ color: colors.textPrimary }}>{levels[level]} · {Number((weight * 100).toFixed(2))}%{actual == null ? "" : ` · ${actual} câu`}</Text>;
    })}
    {rows.map((row, i) => <View key={row.topic_id ?? `untagged-${i}`}>
      <Text style={{ color: colors.textPrimary }}>{row.topic_name || "Chưa gắn chủ đề"}{row.requested_weight != null ? ` · ${Number((row.requested_weight * 100).toFixed(2))}%` : ""}
        {row.requested_count != null ? ` · Yêu cầu ${row.requested_count} câu` : ""}{row.actual_count != null ? ` · Đã chọn ${row.actual_count} câu` : ""}</Text>
      <ExamStatistic statistic={row.actual_by_difficulty} />
    </View>)}
  </AppCard>;
}
export function ExamInfo({ exam }: { exam: Omit<ExamDetail, "questions"> }) {
  const { colors: c, typography } = useAppTheme();
  const created = formatDateTime(exam.created_at);
  return <View style={{ gap: 10 }}><Text style={{ ...typography.heading, color: c.textPrimary }}>{exam.title ?? "Đề chưa có tiêu đề"}</Text>
    {exam.exam_id != null && <Text style={{ color: c.textMuted }}>ID: {exam.exam_id}</Text>}
    {exam.subject_name != null && <Text style={{ color: c.textPrimary }}>{exam.subject_name}</Text>}
    {exam.question_count != null && <Text style={{ color: c.textMuted }}>Số câu: {exam.question_count}</Text>}
    {created && <Text style={{ color: c.textMuted }}>Tạo lúc: {created}</Text>}
    <ExamStatistic statistic={exam.statistic ?? exam.difficulty_matrix?.actual} />
  </View>;
}
export function ExamQuestions({ exam }: { exam: ExamDetail }) {
  const { colors: c, typography } = useAppTheme();
  return <>{(exam.questions ?? []).map((q, index) => <AppCard key={`${q.question_id ?? "missing"}:${index}`}>
    <Text style={{ ...typography.subheading, color: c.textPrimary }}>Câu {q.order ?? index + 1}</Text>
    <Text selectable style={{ color: c.textPrimary, lineHeight: 25 }}>{q.content ?? "Chưa có nội dung"}</Text>
    {q.image_urls?.map((uri, i) => <PracticeImage key={i} uri={uri} />)}
    {q.options?.map((o, i) => <View key={i} style={{ padding: 12, gap: 8, borderRadius: 12, backgroundColor: o.is_correct === true ? c.primarySoft : c.surfaceMuted }}>
      <Text style={{ color: c.textPrimary, lineHeight: 24 }}>{o.key ?? "?"}. {o.text ?? ""}{o.is_correct === true ? " · Đáp án đúng" : ""}</Text><PracticeImage uri={o.media_url} />
    </View>)}
    {q.difficulty != null && <Text style={{ color: c.textMuted }}>Độ khó: {difficultyLabels[q.difficulty]}</Text>}
    {q.topic != null && <Text style={{ color: c.textMuted }}>Chủ đề: {q.topic}</Text>}
  </AppCard>)}</>;
}
