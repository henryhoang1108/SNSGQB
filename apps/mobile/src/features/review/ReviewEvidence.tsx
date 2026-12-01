import { useState } from "react";
import { Text, View } from "react-native";
import { AppButton, AppCard, EmptyState, ErrorState, Feedback, LoadingState } from "@/components/ui";
import { canDisplayCachedRead } from "@/api/cache-access";
import { useAppTheme } from "@/theme/useAppTheme";
import { SocialImage } from "@/features/social/components";
import { SubmissionQuestions } from "@/features/questionbank/submissions.components";
import { difficultyLabels } from "@/features/questionbank/proposal.model";
import { errorMessage } from "@/utils/errors";
import { formatDateTime } from "@/utils/date-time";
import { useDuplicateMatches } from "./queries";
import type { DuplicateWarning, ReviewQuestion } from "./model";

const kinds = { EXACT: "Trùng hoàn toàn", ANSWER_CONFLICT: "Trùng nội dung, khác đáp án", SIMILAR: "Tương tự" };
const scopes = { SAME_SESSION: "Trong phiên", QUESTION_BANK: "Ngân hàng câu hỏi" };
export function ReviewWarnings({ warnings, sessionId, questionId }: {
  warnings: DuplicateWarning[]; sessionId: number; questionId: number;
}) {
  const [open, setOpen] = useState(false);
  const matches = useDuplicateMatches(sessionId, open ? questionId : null);
  const { colors } = useAppTheme();
  return <View style={{ gap: 8 }}>
    {warnings.map((w, i) => <View key={w.similar_question_id ?? i}>
      <Feedback tone="info" message={[w.kind ? kinds[w.kind] : "Có cảnh báo trùng",
        w.similar_question_id != null ? `Câu #${w.similar_question_id}` : null,
        w.scope && scopes[w.scope], w.tier, w.similarity_score != null ? `${Math.round(w.similarity_score * 100)}%` : null,
        w.hamming_distance != null ? `Khoảng cách Hamming ${w.hamming_distance}` : null, w.matched_snippet].filter(Boolean).join(" · ")} />
      {w.media_url && <SocialImage uri={w.media_url} />}
    </View>)}
    <AppButton title={open ? "Ẩn câu đối sánh" : "Xem câu đối sánh"} variant="secondary" compact onPress={() => setOpen(!open)} />
    {open && <>
      {matches.error && <ErrorState message={errorMessage(matches.error)} onRetry={() => void matches.refetch()} />}
      {matches.isPending && <LoadingState />}
      {canDisplayCachedRead(matches.error) && matches.data?.map((q, i) => <View key={q.question_id ?? i} style={{ gap: 6 }}>
        <Text style={{ color: colors.textPrimary, fontWeight: "600" }}>Câu đối sánh {q.question_id != null ? `#${q.question_id}` : i + 1}</Text>
        <SubmissionQuestions item={{ questions: [q] }} startIndex={i} showInteractions={false} />
      </View>)}
      {!matches.isPending && !matches.error && !matches.data?.length && <EmptyState title="Chưa có câu đối sánh đã lưu" />}
    </>}
  </View>;
}

type EditLog = NonNullable<ReviewQuestion["edit_log"]>;
function snapshotText(state: EditLog["before_state"]) {
  if (!state) return "Chưa có dữ liệu";
  const options = (state.options ?? []).map(o => [o.key, o.text, o.is_correct ? "✓" : null,
    o.media_url ?? (o.media_id ? `Ảnh #${o.media_id}` : null)].filter(Boolean).join(" · "));
  return [state.content, ...options,
    state.explanation, state.topic_id != null && `Chủ đề #${state.topic_id}`, state.difficulty && difficultyLabels[state.difficulty],
    state.status, state.rejection_code, state.rejection_reason].filter(Boolean).join("\n") || "Chưa có dữ liệu";
}
export function ReviewHistory({ log }: { log: EditLog }) {
  const [open, setOpen] = useState(false);
  const { colors } = useAppTheme();
  return <AppCard>
    <AppButton title="Lần chỉnh sửa gần nhất" variant="ghost" compact selected={open} onPress={() => setOpen(!open)} />
    <Text style={{ color: colors.textMuted }}>{[log.actor_name || log.actor_type, formatDateTime(log.created_at), log.status].filter(Boolean).join(" · ")}</Text>
    {open && <>
      <Text style={{ color: colors.textPrimary }}>Trước khi sửa{"\n"}{snapshotText(log.before_state)}</Text>
      <Text style={{ color: colors.textPrimary }}>Sau khi sửa{"\n"}{snapshotText(log.after_state)}</Text>
      {log.hallucination_audit != null && <Text style={{ color: colors.textMuted }}>Có bản ghi kiểm định AI</Text>}
    </>}
  </AppCard>;
}
