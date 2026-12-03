import { TargetReactions } from "@/features/social/TargetReactions";
import { CommentsButton } from "@/features/social/CommentsButton";
import { Image, Text, View } from "react-native";
import { AppCard } from "@/components/ui";
import { Icon } from "@/components/design";
import { useAppTheme } from "@/theme/useAppTheme";
import { formatDateTime } from "@/utils/date-time";
import type { SubmissionDetail, SubmissionSummary } from "./submissions.model";
import { submissionStatus, statusLabels } from "./submissions.model";
import { difficultyLabels } from "./proposal.model";

export function SubmissionStatus({ status }: { status?: string | null }) {
  const { colors: c } = useAppTheme();
  const parsed = submissionStatus.safeParse(status);
  const label = parsed.success ? statusLabels[parsed.data] : "Chưa xác định trạng thái";
  return <View style={{ flexDirection: "row", alignSelf: "flex-start", alignItems: "center", gap: 6, paddingHorizontal: 11, paddingVertical: 7, borderRadius: 20, backgroundColor: c.primarySoft }}>
    <Icon name={status === "RESOLVED" ? "check" : status === "REVIEWING" ? "search" : "exam"} size={13} color={c.primaryDark} /><Text style={{ color: c.primaryDark, fontWeight: "600", fontSize: 11 }}>{label}</Text>
  </View>;
}
export function SubmissionInfo({ item }: { item: SubmissionDetail | SubmissionSummary }) {
  const { colors: c, typography } = useAppTheme();
  return <View style={{ gap: 10 }}>
    <SubmissionStatus status={item.status} />
    <Text style={{ ...typography.subheading, fontSize: 19, lineHeight: 26, color: c.textPrimary }}>{item.title || "Chưa có tiêu đề"}</Text>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><Icon name="exam" size={15} color={c.textMuted} /><Text selectable style={{ color: c.textMuted, fontSize: 12 }}>{item.session_code ?? (item.session_id != null ? `Phiên #${item.session_id}` : "Chưa có mã phiên")}</Text></View>
    {(item.subject_name || item.subject_code) && <Text style={{ color: c.textPrimary, fontSize: 14, lineHeight: 21 }}>{[item.subject_code, item.subject_name].filter(Boolean).join(" · ")}</Text>}
    {(item.class_code || item.semester_name) && <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}><Icon name="people" size={15} color={c.textMuted} /><Text style={{ flex: 1, color: c.textMuted, fontSize: 12, lineHeight: 19 }}>{[item.class_code, item.semester_name].filter(Boolean).join(" · ")}</Text></View>}
    {!item.subject_name && !item.subject_code && item.subject_id != null && <Text style={{ color: c.textMuted }}>ID môn: {item.subject_id}</Text>}
    {!item.class_code && item.course_class_id != null && <Text style={{ color: c.textMuted }}>ID lớp: {item.course_class_id}</Text>}
    {!item.semester_name && item.semester_id != null && <Text style={{ color: c.textMuted }}>ID học kỳ: {item.semester_id}</Text>}
    {item.content != null && <Text style={{ color: c.textPrimary, lineHeight: 23 }}>{item.content}</Text>}
    {formatDateTime(item.created_at) && <Text style={{ color: c.textMuted, fontSize: 12 }}>Gửi lúc: {formatDateTime(item.created_at)}</Text>}
    {"question_counts" in item && item.question_counts != null && <Text style={{ color: c.textMuted }}>{item.question_counts} câu hỏi</Text>}
    {"approved_question_count" in item && item.approved_question_count != null && <Text style={{ color: c.textMuted }}>Được duyệt: {item.approved_question_count}</Text>}
  </View>;
}
function MediaImage({ uri }: { uri?: string | null }) {
  const { colors: c } = useAppTheme();
  return uri && /^https:\/\//i.test(uri) ? <View style={{ gap: 6 }}><Image accessibilityLabel="Ảnh đính kèm câu hỏi/phương án" source={{ uri }} resizeMode="contain" style={{ width: "100%", height: 180, backgroundColor: c.surfaceMuted }} /><Text numberOfLines={2} style={{ color: c.textMuted, fontSize: 11 }}>{uri}</Text></View> : null;
}
export function SubmissionQuestions({ item, startIndex = 0, showInteractions = true }: {
  item: SubmissionDetail; startIndex?: number; showInteractions?: boolean;
}) {
  const { colors: c, typography } = useAppTheme();
  return <>
    {item.reviewed_by_lecturer != null && <Text style={{ color: c.textPrimary }}>Giảng viên: {item.reviewed_by_lecturer}</Text>}
    {item.reviewed_at != null && <Text style={{ color: c.textMuted }}>Duyệt lúc: {item.reviewed_at}</Text>}
    {(item.questions ?? []).map((q, i) => <AppCard key={q.question_id ?? i} style={{ padding: 18, gap: 14 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 11 }}><View style={{ backgroundColor: c.primarySoft, width: 38, height: 42, borderRadius: 13, alignItems: "center", justifyContent: "center" }}><Text style={{ color: c.primaryDark, fontWeight: "700", fontSize: 16 }}>{String(i + startIndex + 1).padStart(2, "0")}</Text></View><Text style={{ ...typography.subheading, flex: 1, color: c.textPrimary }}>Câu {i + startIndex + 1}{q.status ? ` · ${q.status}` : ""}</Text></View>
      <Text selectable style={{ color: c.textPrimary, lineHeight: 24 }}>{q.content ?? "Chưa có nội dung"}</Text>
      {q.image_urls?.map((uri, j) => <MediaImage key={j} uri={uri} />)}
      {q.options?.map((o, j) => <View key={j} style={{ gap: 8, padding: 14, backgroundColor: o.is_correct === true ? c.primarySoft : c.surfaceMuted, borderRadius: 18, borderWidth: 1, borderColor: o.is_correct === true ? c.primary : c.divider }}>
        <Text style={{ color: c.textPrimary, lineHeight: 23 }}>{o.key ?? "?"}. {o.text ?? "Chưa có nội dung"}{o.is_correct === true ? " ✓ Đáp án đúng" : o.is_correct == null ? " (Chưa có thông tin đúng/sai)" : ""}</Text>
        <MediaImage uri={o.media_url} />
      </View>)}
      {q.topic_name && <Text style={{ color: c.textMuted }}>Chủ đề · {q.topic_name}</Text>}
      {q.difficulty != null && <Text style={{ color: c.textMuted }}>Độ khó · {difficultyLabels[q.difficulty]}</Text>}
      {q.explanation != null && <Text style={{ color: c.textPrimary, lineHeight: 24 }}>Giải thích: {q.explanation}</Text>}
      {showInteractions && <CommentsButton type="QUESTION" id={q.question_id} title="Bình luận câu hỏi" />}
      {showInteractions && q.question_id != null && <TargetReactions target={{ type: "QUESTION", id: q.question_id }} initial={{ my_reaction: q.my_reaction, total_count: q.react_count, reaction_counts: q.reaction_counts }} />}
      {q.source != null && <Text style={{ color: c.textMuted }}>Nguồn: {q.source === "LLM" ? "AI/LLM" : "Tự biên soạn"}</Text>}
      {q.confidence_score != null && <Text style={{ color: c.textMuted }}>Độ tự tin: {q.confidence_score}/4</Text>}
      {q.rejection_code != null && <Text style={{ color: c.danger }}>Mã từ chối: {q.rejection_code}</Text>}
      {q.rejection_reason != null && <Text style={{ color: c.danger, lineHeight: 23 }}>Phản hồi: {q.rejection_reason}</Text>}
    </AppCard>)}
    {!item.questions?.length && <Text style={{ color: c.textMuted }}>Không có dữ liệu câu hỏi trong phản hồi.</Text>}
  </>;
}
