import { TargetReactions } from "@/features/social/TargetReactions";
import { CommentsButton } from "@/features/social/CommentsButton";
import { useState } from "react";
import { Pressable, Text, View, type ViewProps } from "react-native";
import { ExpandableText } from "@/components/ExpandableText";
import { ZoomImage } from "@/components/ZoomImage";
import { AppButton, AppCard } from "@/components/ui";
import type { StickyQuestion } from "@/components/StickyQuestionHeader";
import QuestionInsights from "@/features/practice/QuestionInsights";
import { Icon } from "@/components/design";
import { useAppTheme } from "@/theme/useAppTheme";
import { formatDateTime } from "@/utils/date-time";
import type { SubmissionDetail, SubmissionSummary } from "./submissions.model";
import { questionStatusCounts, questionStatusLabels, rejectionLabels, submissionStatus, statusLabels, type QuestionStatus } from "./submissions.model";
import { difficultyLabels } from "./proposal.model";

export function SubmissionStatus({ status }: { status?: string | null }) {
  const { colors: c } = useAppTheme();
  const parsed = submissionStatus.safeParse(status);
  const label = parsed.success ? statusLabels[parsed.data] : "Chưa xác định trạng thái";
  const [bg, fg] = status === "RESOLVED" ? [c.primarySoft, c.success] : status === "REVIEWING" ? [c.surfaceMuted, c.info] : [c.accentSoft, c.warning];
  return <View style={{ flexDirection: "row", alignSelf: "flex-start", alignItems: "center", gap: 5, paddingHorizontal: 10, height: 24, borderRadius: 12, backgroundColor: bg }}>
    <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: fg }} /><Text style={{ color: fg, fontWeight: "700", fontSize: 11 }}>{label}</Text>
  </View>;
}
export function SubmissionInfo({ item }: { item: SubmissionDetail | SubmissionSummary }) {
  const { colors: c, typography } = useAppTheme();
  return <View style={{ gap: 10 }}>
    <SubmissionStatus status={item.status} />
    <Text style={{ ...typography.subheading, fontSize: 19, lineHeight: 26, color: c.textPrimary }}>{item.title || "Chưa có tiêu đề"}</Text>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><Icon name="exam" size={15} color={c.textMuted} /><Text selectable style={{ color: c.textMuted, fontSize: 12 }}>{item.session_code ?? (item.session_id != null ? "Phiên đề xuất" : "Chưa có mã phiên")}</Text></View>
    {(item.subject_name || item.subject_code) && <Text style={{ color: c.textPrimary, fontSize: 14, lineHeight: 21 }}>{[item.subject_code, item.subject_name].filter(Boolean).join(" · ")}</Text>}
    {(item.class_code || item.semester_name) && <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}><Icon name="people" size={15} color={c.textMuted} /><Text style={{ flex: 1, color: c.textMuted, fontSize: 12, lineHeight: 19 }}>{[item.class_code, item.semester_name].filter(Boolean).join(" · ")}</Text></View>}
    {item.content != null && <Text style={{ color: c.textPrimary, lineHeight: 23 }}>{item.content}</Text>}
    {formatDateTime(item.created_at) && <Text style={{ color: c.textMuted, fontSize: 12 }}>Gửi lúc: {formatDateTime(item.created_at)}</Text>}
    {"question_counts" in item && item.question_counts != null && <Text style={{ color: c.textMuted, fontSize: 12 }}>
      {item.question_counts} câu hỏi{"approved_question_count" in item && item.approved_question_count != null ? ` · ${item.approved_question_count} câu được duyệt` : ""}</Text>}
  </View>;
}
export function QuestionStatusBadge({ status }: { status?: QuestionStatus | null }) {
  const { colors: c } = useAppTheme();
  if (!status) return null;
  const color = status === "APPROVED" ? c.success : status === "REJECTED" ? c.danger : c.warning;
  return <View style={{ flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 14, borderWidth: 1, borderColor: color }}>
    <Icon name={status === "APPROVED" ? "check" : status === "REJECTED" ? "close" : "exam"} size={12} color={color} />
    <Text style={{ color, fontSize: 11, fontWeight: "600" }}>{questionStatusLabels[status]}</Text>
  </View>;
}
/** Review progress per question, as reported by the backend, with an optional status filter. */
export function ReviewProgress({ questions, filter, onFilter }: {
  questions: { status?: QuestionStatus | null }[]; filter?: QuestionStatus; onFilter?: (value?: QuestionStatus) => void;
}) {
  const { colors: c } = useAppTheme();
  const counts = questionStatusCounts(questions);
  if (!counts.total) return null;
  const done = counts.APPROVED + counts.REJECTED;
  return <AppCard style={{ gap: 10 }}>
    <Text style={{ color: c.textPrimary, fontWeight: "600" }}>Tiến độ duyệt · {done}/{counts.total} câu</Text>
    <View style={{ height: 6, borderRadius: 3, backgroundColor: c.surfaceMuted, flexDirection: "row", overflow: "hidden" }}>
      <View style={{ flex: counts.APPROVED, backgroundColor: c.success }} />
      <View style={{ flex: counts.REJECTED, backgroundColor: c.danger }} />
      <View style={{ flex: counts.PENDING + (counts.total - done - counts.PENDING), backgroundColor: c.surfaceMuted }} />
    </View>
    <Text style={{ color: c.textMuted, fontSize: 12 }}>{(["PENDING", "APPROVED", "REJECTED"] as const).map(k => `${questionStatusLabels[k]}: ${counts[k]}`).join(" · ")}</Text>
    {onFilter && <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      <AppButton compact title={`Tất cả (${counts.total})`} variant="secondary" selected={filter == null} onPress={() => onFilter(undefined)} />
      {(["PENDING", "APPROVED", "REJECTED"] as const).map(k => <AppButton key={k} compact title={`${questionStatusLabels[k]} (${counts[k]})`}
        variant="secondary" selected={filter === k} onPress={() => onFilter(k)} />)}
    </View>}
  </AppCard>;
}
function MetaChips({ values }: { values: (string | null | undefined)[] }) {
  const { colors: c } = useAppTheme();
  const shown = values.filter((v): v is string => !!v);
  if (!shown.length) return null;
  return <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
    {shown.map(v => <View key={v} style={{ paddingHorizontal: 9, paddingVertical: 4, borderRadius: 10, backgroundColor: c.surfaceMuted }}>
      <Text style={{ color: c.textSecondary, fontSize: 12 }}>{v}</Text></View>)}
  </View>;
}
function QuestionStatistics({ questionId }: { questionId: number }) {
  const [open, setOpen] = useState(false);
  return <>
    <AppButton compact icon="medal" title={open ? "Ẩn thống kê đánh giá" : "Xem thống kê đánh giá"} variant="ghost" onPress={() => setOpen(!open)} />
    {open && <QuestionInsights questionId={questionId} />}
  </>;
}
/** Progress summary plus questions, filterable by review status. */
export function FilterableSubmissionQuestions({ item, track, onEdit }: { item: SubmissionDetail; track?: Parameters<typeof SubmissionQuestions>[0]["track"]; onEdit?: (index: number) => void }) {
  const [filter, setFilter] = useState<QuestionStatus>();
  const { colors: c } = useAppTheme();
  const empty = filter != null && !(item.questions ?? []).some(q => q.status === filter);
  return <>
    <ReviewProgress questions={item.questions ?? []} filter={filter} onFilter={setFilter} />
    {empty && filter && <Text style={{ color: c.textMuted }}>Không có câu {questionStatusLabels[filter].toLowerCase()}.</Text>}
    <SubmissionQuestions item={item} statusFilter={filter} track={track} onEdit={onEdit} />
  </>;
}
export function SubmissionQuestions({ item, startIndex = 0, showInteractions = true, statusFilter, track, onEdit }: {
  item: SubmissionDetail; startIndex?: number; showInteractions?: boolean; statusFilter?: QuestionStatus; onEdit?: (index: number) => void;
  track?: (index: number, item: StickyQuestion) => { onLayout: NonNullable<ViewProps["onLayout"]> };
}) {
  const { colors: c, typography } = useAppTheme();
  return <>
    {(item.reviewed_by_lecturer != null || formatDateTime(item.reviewed_at)) && <Text style={{ color: c.textMuted }}>
      {[item.reviewed_by_lecturer && `Giảng viên duyệt: ${item.reviewed_by_lecturer}`, formatDateTime(item.reviewed_at)].filter(Boolean).join(" · ")}</Text>}
    {(item.questions ?? []).map((q, i) => statusFilter && q.status !== statusFilter ? null : <AppCard key={q.question_id ?? i} style={{ padding: 18, gap: 14 }}
      {...track?.(i + startIndex, { number: i + startIndex + 1, detail: q.status ? questionStatusLabels[q.status] : undefined, content: q.content })}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 11 }}><View style={{ backgroundColor: c.primarySoft, width: 38, height: 42, borderRadius: 13, alignItems: "center", justifyContent: "center" }}><Text style={{ color: c.primaryDark, fontWeight: "700", fontSize: 16 }}>{String(i + startIndex + 1).padStart(2, "0")}</Text></View><Text style={{ ...typography.subheading, flex: 1, color: c.textPrimary }}>Câu {i + startIndex + 1}</Text><QuestionStatusBadge status={q.status} />{onEdit && <Pressable accessibilityRole="button" accessibilityLabel={`Sửa câu ${i + startIndex + 1}`} hitSlop={6} onPress={() => onEdit(i + startIndex)}
        style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 12, height: 32, borderRadius: 16, backgroundColor: c.primarySoft, opacity: pressed ? 0.7 : 1 })}>
        <Icon name="edit" size={13} color={c.primaryDark} /><Text style={{ color: c.primaryDark, fontSize: 12, fontWeight: "700" }}>Sửa</Text></Pressable>}</View>
      <MetaChips values={[q.topic_name, q.difficulty != null ? difficultyLabels[q.difficulty] : null,
        q.source != null ? (q.source === "LLM" ? "Có dùng AI" : "Tự biên soạn") : null,
        q.confidence_score != null ? `Tự tin ${q.confidence_score}/4` : null]} />
      <ExpandableText text={q.content ?? "Chưa có nội dung"} lines={6} style={{ color: c.textPrimary, fontSize: 16, lineHeight: 25 }} />
      {!!q.image_urls?.length && <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {q.image_urls.map((uri, j) => <View key={j} style={{ flexGrow: 1, flexBasis: q.image_urls!.length > 1 ? "45%" : "100%" }}><ZoomImage uri={uri} height={q.image_urls!.length > 1 ? 120 : 170} label={`Ảnh câu ${i + startIndex + 1}`} /></View>)}
      </View>}
      <View style={{ gap: 8 }}>{q.options?.map((o, j) => <View key={j} style={{ gap: 8, paddingVertical: 12, paddingHorizontal: 14, backgroundColor: o.is_correct === true ? c.primarySoft : c.surfaceMuted, borderRadius: 14, borderWidth: 1, borderColor: o.is_correct === true ? c.primaryDark : "transparent" }}>
        <View style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
          <Text style={{ color: o.is_correct === true ? c.primaryDark : c.textMuted, fontWeight: "700", lineHeight: 23 }}>{o.key ?? "?"}</Text>
          <Text style={{ flex: 1, color: c.textPrimary, lineHeight: 23 }}>{o.text || "Chưa có nội dung"}</Text>
          {o.is_correct === true && <Icon name="check" size={16} color={c.primaryDark} />}
        </View>
        <ZoomImage uri={o.media_url} height={120} label={`Ảnh phương án ${o.key ?? j + 1}`} />
      </View>)}</View>
      {!!q.explanation && <View style={{ gap: 4, padding: 12, borderRadius: 12, backgroundColor: c.surfaceMuted }}>
        <Text style={{ color: c.textMuted, fontSize: 12, fontWeight: "600" }}>Giải thích</Text>
        <Text style={{ color: c.textPrimary, lineHeight: 23 }}>{q.explanation}</Text>
      </View>}
      {(q.rejection_code != null || !!q.rejection_reason) && <View style={{ gap: 4, padding: 12, borderRadius: 12, backgroundColor: c.dangerSurface }}>
        <Text style={{ color: c.danger, fontSize: 12, fontWeight: "600" }}>{q.rejection_code != null ? `Lý do từ chối: ${rejectionLabels[q.rejection_code]}` : "Phản hồi của giảng viên"}</Text>
        {!!q.rejection_reason && <Text style={{ color: c.textPrimary, lineHeight: 23 }}>{q.rejection_reason}</Text>}
      </View>}
      {showInteractions && <View style={{ gap: 8, paddingTop: 4, borderTopWidth: 1, borderTopColor: c.divider }}>
        {/* Like and comment as two small icons side by side, like a post footer. */}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginLeft: -8 }}>
          {q.question_id != null && <TargetReactions target={{ type: "QUESTION", id: q.question_id }} initial={{ my_reaction: q.my_reaction, total_count: q.react_count, reaction_counts: q.reaction_counts }} compact />}
          <CommentsButton type="QUESTION" id={q.question_id} title="Bình luận câu hỏi" iconOnly count={q.comment_count} />
        </View>
        {q.question_id != null && q.status !== "PENDING" && q.status !== "REJECTED" && <QuestionStatistics questionId={q.question_id} />}
      </View>}
    </AppCard>)}
    {!item.questions?.length && <Text style={{ color: c.textMuted }}>Phiên chưa có câu hỏi.</Text>}
  </>;
}
