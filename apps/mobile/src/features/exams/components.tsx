import { Text, View } from "react-native";
import { AppCard } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { PracticeImage } from "@/features/practice/components";
import type { ExamDetail } from "./model";
export function ExamInfo({ exam }: { exam: Omit<ExamDetail, "questions"> }) {
  const { colors: c, typography } = useAppTheme();
  return <View style={{ gap: 10 }}><Text style={{ ...typography.heading, color: c.textPrimary }}>{exam.title ?? "Đề chưa có tiêu đề"}</Text>
    {exam.exam_id != null && <Text style={{ color: c.textMuted }}>ID: {exam.exam_id}</Text>}
    {exam.subject_name != null && <Text style={{ color: c.textPrimary }}>{exam.subject_name}</Text>}
    {exam.question_count != null && <Text style={{ color: c.textMuted }}>Số câu: {exam.question_count}</Text>}
    {exam.created_at != null && <Text style={{ color: c.textMuted }}>Tạo lúc: {exam.created_at}</Text>}
    {exam.statistic && Object.entries(exam.statistic).filter(([, value]) => value != null).map(([key, value]) => <Text key={key} style={{ color: c.textMuted }}>{key}: {value}</Text>)}
  </View>;
}
export function ExamQuestions({ exam }: { exam: ExamDetail }) {
  const { colors: c, typography } = useAppTheme();
  return <>{(exam.questions ?? []).map((q, index) => <AppCard key={`${q.question_id ?? "missing"}:${index}`}>
    <Text style={{ ...typography.subheading, color: c.textPrimary }}>Câu {q.order ?? index + 1}</Text>
    <Text selectable style={{ color: c.textPrimary, lineHeight: 25 }}>{q.content ?? "Chưa có nội dung"}</Text>
    {q.image_urls?.map((uri, i) => <PracticeImage key={i} uri={uri} />)}
    {q.options?.map((o, i) => <View key={i} style={{ padding: 12, gap: 8, borderRadius: 12, backgroundColor: o.is_correct === true ? c.primarySoft : c.surfaceMuted }}>
      <Text style={{ color: c.textPrimary, lineHeight: 24 }}>{o.key ?? "?"}. {o.text ?? ""}{o.is_correct === true ? " · Đáp án đúng (backend)" : ""}</Text><PracticeImage uri={o.media_url} />
    </View>)}
    {q.difficulty != null && <Text style={{ color: c.textMuted }}>Độ khó: {q.difficulty}</Text>}
    {q.topic != null && <Text style={{ color: c.textMuted }}>Chủ đề: {q.topic}</Text>}
  </AppCard>)}</>;
}
