import { Image, Text, View } from "react-native";
import { AppCard } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import type { SubmissionDetail, SubmissionSummary } from "./submissions.model";

export function SubmissionStatus({ status }: { status?: string | null }) {
  const { colors: c } = useAppTheme();
  const label = status === "PENDING" ? "Chờ duyệt" : status === "REVIEWING" ? "Đang duyệt" : status === "RESOLVED" ? "Đã xử lý" : "Chưa xác định trạng thái";
  return <Text style={{ alignSelf: "flex-start", padding: 8, borderRadius: 10, backgroundColor: status === "PENDING" ? c.primarySoft : c.surfaceMuted,
    color: status === "RESOLVED" ? c.success : c.textPrimary, fontWeight: "600" }}>{label}{status ? ` · ${status}` : ""}</Text>;
}
export function SubmissionInfo({ item }: { item: SubmissionDetail | SubmissionSummary }) {
  const { colors: c, typography } = useAppTheme();
  return <View style={{ gap: 10 }}>
    <Text style={{ ...typography.heading, color: c.textPrimary }}>{item.title || "Chưa có tiêu đề"}</Text>
    <SubmissionStatus status={item.status} />
    {item.session_id != null && <Text style={{ color: c.textMuted }}>ID phiên: {item.session_id}</Text>}
    {item.session_code != null && <Text selectable style={{ color: c.textMuted }}>{item.session_code}</Text>}
    {[item.subject_name, item.subject_code, item.class_code, item.semester_name].filter(Boolean).map((v, i) => <Text key={i} style={{ color: c.textPrimary }}>{v}</Text>)}
    {!item.subject_name && !item.subject_code && item.subject_id != null && <Text style={{ color: c.textMuted }}>ID môn: {item.subject_id}</Text>}
    {!item.class_code && item.course_class_id != null && <Text style={{ color: c.textMuted }}>ID lớp: {item.course_class_id}</Text>}
    {!item.semester_name && item.semester_id != null && <Text style={{ color: c.textMuted }}>ID học kỳ: {item.semester_id}</Text>}
    {item.content != null && <Text style={{ color: c.textPrimary, lineHeight: 23 }}>{item.content}</Text>}
    {item.created_at != null && <Text style={{ color: c.textMuted }}>Gửi lúc: {item.created_at}</Text>}
    {"question_counts" in item && item.question_counts != null && <Text style={{ color: c.textMuted }}>{item.question_counts} câu hỏi</Text>}
    {"approved_question_count" in item && item.approved_question_count != null && <Text style={{ color: c.textMuted }}>Được duyệt: {item.approved_question_count}</Text>}
  </View>;
}
function MediaImage({ uri }: { uri?: string | null }) {
  const { colors: c } = useAppTheme();
  return uri && /^https:\/\//i.test(uri) ? <View style={{ gap: 6 }}><Image accessibilityLabel="Ảnh đính kèm câu hỏi/phương án" source={{ uri }} resizeMode="contain" style={{ width: "100%", height: 180, backgroundColor: c.surfaceMuted }} /><Text numberOfLines={2} style={{ color: c.textMuted, fontSize: 11 }}>{uri}</Text></View> : null;
}
export function SubmissionQuestions({ item }: { item: SubmissionDetail }) {
  const { colors: c, typography } = useAppTheme();
  return <>
    {item.reviewed_by_lecturer != null && <Text style={{ color: c.textPrimary }}>Giảng viên: {item.reviewed_by_lecturer}</Text>}
    {item.reviewed_at != null && <Text style={{ color: c.textMuted }}>Duyệt lúc: {item.reviewed_at}</Text>}
    {(item.questions ?? []).map((q, i) => <AppCard key={q.question_id ?? i}>
      <Text style={{ ...typography.subheading, color: c.textPrimary }}>Câu {i + 1}{q.status ? ` · ${q.status}` : ""}</Text>
      <Text selectable style={{ color: c.textPrimary, lineHeight: 24 }}>{q.content ?? "Chưa có nội dung"}</Text>
      {q.image_urls?.map((uri, j) => <MediaImage key={j} uri={uri} />)}
      {q.options?.map((o, j) => <View key={j} style={{ gap: 8, padding: 12, backgroundColor: o.is_correct === true ? c.primarySoft : c.surfaceMuted, borderRadius: 12 }}>
        <Text style={{ color: c.textPrimary, lineHeight: 23 }}>{o.key ?? "?"}. {o.text ?? "Chưa có nội dung"}{o.is_correct === true ? " ✓ Đáp án đúng" : o.is_correct == null ? " (Chưa có thông tin đúng/sai)" : ""}</Text>
        <MediaImage uri={o.media_url} />
      </View>)}
      {q.explanation != null && <Text style={{ color: c.textPrimary, lineHeight: 24 }}>Giải thích: {q.explanation}</Text>}
      {q.source != null && <Text style={{ color: c.textMuted }}>Nguồn: {q.source === "LLM" ? "AI/LLM" : "Tự biên soạn"}</Text>}
      {q.confidence_score != null && <Text style={{ color: c.textMuted }}>Độ tự tin: {q.confidence_score}/4</Text>}
      {q.rejection_code != null && <Text style={{ color: c.danger }}>Mã từ chối: {q.rejection_code}</Text>}
      {q.rejection_reason != null && <Text style={{ color: c.danger, lineHeight: 23 }}>Phản hồi: {q.rejection_reason}</Text>}
    </AppCard>)}
    {!item.questions?.length && <Text style={{ color: c.textMuted }}>Không có dữ liệu câu hỏi trong phản hồi.</Text>}
  </>;
}
