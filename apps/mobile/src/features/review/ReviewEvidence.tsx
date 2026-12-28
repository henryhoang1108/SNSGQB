import { useState } from "react";
import { Text, View } from "react-native";
import { AppButton, AppCard, AppTextInput, EmptyState, ErrorState, Feedback, LoadingState } from "@/components/ui";
import { canDisplayCachedRead } from "@/api/cache-access";
import { useAppTheme } from "@/theme/useAppTheme";
import { SocialImage } from "@/features/social/components";
import { SubmissionQuestions } from "@/features/questionbank/submissions.components";
import { difficultyLabels } from "@/features/questionbank/proposal.model";
import { errorMessage } from "@/utils/errors";
import { formatDateTime } from "@/utils/date-time";
import { useDuplicateMatches, useResolveBankConflict, useReviewer } from "./queries";
import type { DuplicateWarning, ReviewQuestion } from "./model";

const kinds = { EXACT: "Trùng hoàn toàn", ANSWER_CONFLICT: "Trùng nội dung, khác đáp án", SIMILAR: "Tương tự" };
const scopes = { SAME_SESSION: "Trong đề xuất", QUESTION_BANK: "Ngân hàng câu hỏi" };
export function ReviewWarnings({ warnings, sessionId, questionId }: {
  warnings: DuplicateWarning[]; sessionId: number; questionId: number;
}) {
  const [open, setOpen] = useState(false);
  const [conflictMatchId, setConflictMatchId] = useState<number | null>(null);
  const [reason, setReason] = useState("");
  const [conflictError, setConflictError] = useState<string | null>(null);
  const matches = useDuplicateMatches(sessionId, open ? questionId : null);
  const resolveConflict = useResolveBankConflict();
  const { owner } = useReviewer();
  const { colors } = useAppTheme();
  const submitConflict = (matchId: number, action: "WITHDRAW" | "REQUEST_REVIEW") => {
    if (!owner || resolveConflict.isPending) return;
    const trimmed = reason.trim();
    if (!trimmed) { setConflictError("Vui lòng nhập lý do xử lý mâu thuẫn."); return; }
    setConflictError(null);
    resolveConflict.mutate({ owner, sessionId, questionId, matchId, input: { action, reason: trimmed } }, {
      onSuccess: () => { setConflictMatchId(null); setReason(""); },
      onError: err => setConflictError(errorMessage(err, "Chưa xử lý được câu ngân hàng.")),
    });
  };
  return <View style={{ gap: 8 }}>
    {warnings.map((w, i) => <View key={w.similar_question_id ?? i}>
      <Feedback tone="info" message={[w.kind ? kinds[w.kind] : "Có cảnh báo trùng",
        w.similar_question_id != null ? "Câu hỏi tương tự" : null,
        w.scope && scopes[w.scope], w.tier, w.similarity_score != null ? `${Math.round(w.similarity_score * 100)}%` : null,
        w.hamming_distance != null ? `Khoảng cách Hamming ${w.hamming_distance}` : null, w.matched_snippet].filter(Boolean).join(" · ")} />
      {w.media_url && <SocialImage uri={w.media_url} />}
    </View>)}
    <AppButton title={open ? "Ẩn câu đối sánh" : "Xem câu đối sánh"} variant="secondary" compact onPress={() => setOpen(!open)} />
    {open && <>
      {matches.error && <ErrorState message={errorMessage(matches.error)} onRetry={() => void matches.refetch()} />}
      {matches.isPending && <LoadingState />}
      {canDisplayCachedRead(matches.error) && matches.data?.map((q, i) => <View key={q.question_id ?? i} style={{ gap: 6 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <Text style={{ color: colors.textPrimary, fontWeight: "600" }}>Câu đối sánh {q.question_id != null ? `#${q.question_id}` : i + 1}</Text>
          {q.question_id != null && <AppButton compact variant="ghost" title={conflictMatchId === q.question_id ? "Đóng" : "Xử lý mâu thuẫn"}
            onPress={() => { setConflictError(null); setConflictMatchId(prev => prev === q.question_id ? null : q.question_id!); }} />}
        </View>
        <SubmissionQuestions item={{ questions: [q] }} startIndex={i} showInteractions={false} />
        {q.question_id != null && conflictMatchId === q.question_id && <AppCard style={{ gap: 8 }}>
          <AppTextInput label="Lý do xử lý câu ngân hàng" value={reason} onChangeText={text => { setReason(text); setConflictError(null); }}
            placeholder="Ví dụ: Đáp án đúng chưa tính trường hợp khóa ghép..." multiline maxLength={500} editable={!resolveConflict.isPending} />
          <Feedback tone="error" message={conflictError} />
          <View style={{ flexDirection: "row", gap: 8 }}>
            <AppButton compact variant="secondary" title="Đề nghị xem xét" style={{ flex: 1 }} loading={resolveConflict.isPending} disabled={resolveConflict.isPending}
              onPress={() => submitConflict(q.question_id!, "REQUEST_REVIEW")} />
            <AppButton compact title="Thu hồi câu ngân hàng" style={{ flex: 1 }} loading={resolveConflict.isPending} disabled={resolveConflict.isPending}
              onPress={() => submitConflict(q.question_id!, "WITHDRAW")} />
          </View>
        </AppCard>}
      </View>)}
      {!matches.isPending && !matches.error && !matches.data?.length && <EmptyState title="Chưa có câu đối sánh đã lưu" />}
    </>}
  </View>;
}

type EditLog = NonNullable<ReviewQuestion["edit_log"]>;
function snapshotText(state: EditLog["before_state"]) {
  if (!state) return "Chưa có dữ liệu";
  const options = (state.options ?? []).map(o => [o.key, o.text, o.is_correct ? "✓" : null,
    o.media_url ?? (o.media_id ? "Ảnh đính kèm" : null)].filter(Boolean).join(" · "));
  return [state.content, ...options,
    state.explanation, state.topic_id != null && "Chủ đề", state.difficulty && difficultyLabels[state.difficulty],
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
