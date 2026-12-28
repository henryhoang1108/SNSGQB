import { useState } from "react";
import { Text, View } from "react-native";
import { AppButton, AppCard, AppTextInput, EmptyState, ErrorState, Feedback, LoadingState } from "@/components/ui";
import { canDisplayCachedRead } from "@/api/cache-access";
import { useAppTheme } from "@/theme/useAppTheme";
import { Icon } from "@/components/design";
import { SocialImage } from "@/features/social/components";
import { SubmissionQuestions } from "@/features/questionbank/submissions.components";
import { difficultyLabels } from "@/features/questionbank/proposal.model";
import { questionStatusLabels, rejectionLabels } from "@/features/questionbank/submissions.model";
import { errorMessage } from "@/utils/errors";
import { formatDateTime } from "@/utils/date-time";
import { useDuplicateMatches, useResolveBankConflict, useReviewer } from "./queries";
import type { DuplicateWarning, ReviewQuestion } from "./model";

const kinds = { EXACT: "Trùng hoàn toàn", ANSWER_CONFLICT: "Giống nội dung nhưng khác đáp án", SIMILAR: "Gần giống" };
const scopes = { SAME_SESSION: "một câu khác trong đề xuất này", QUESTION_BANK: "một câu đã có trong ngân hàng" };
/** One plain sentence per match: what kind of match, with which question, how close. No detector names or raw scores. */
export function warningTitle(w: DuplicateWarning) {
  const image = w.tier === "P_HASH" || w.tier === "IMAGE_EMBEDDING";
  const kind = w.kind === "SIMILAR" && image ? "Ảnh gần giống" : w.kind ? kinds[w.kind] : "Có thể bị trùng";
  return `${kind} với ${w.scope ? scopes[w.scope] : "một câu đã có"}`;
}
const percent = (w: DuplicateWarning) => w.similarity_score != null && w.similarity_score > 0 ? `${Math.round(Math.min(1, w.similarity_score) * 100)}%` : null;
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
    {warnings.map((w, i) => {
      const strong = w.kind === "EXACT" || w.kind === "ANSWER_CONFLICT"; const tint = strong ? colors.danger : colors.warning; const score = percent(w);
      return <View key={w.similar_question_id ?? i} style={{ gap: 6, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12, borderLeftWidth: 3, borderLeftColor: tint, backgroundColor: colors.surfaceMuted }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Icon name="warning" size={15} color={tint} />
          <Text style={{ flex: 1, color: colors.textPrimary, fontWeight: "600", fontSize: 14 }}>{warningTitle(w)}</Text>
          {score && <Text accessibilityLabel={`Giống ${score}`} style={{ color: tint, fontWeight: "700", fontSize: 13 }}>{score}</Text>}
        </View>
        {w.matched_snippet && <Text numberOfLines={3} style={{ color: colors.textSecondary, fontSize: 13.5, lineHeight: 19 }}>“{w.matched_snippet}”</Text>}
        {w.media_url && <SocialImage uri={w.media_url} />}
      </View>;
    })}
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
    state.explanation, state.difficulty && `Độ khó: ${difficultyLabels[state.difficulty]}`,
    state.status && (questionStatusLabels as Record<string, string>)[state.status],
    state.rejection_code && (rejectionLabels as Record<string, string>)[state.rejection_code], state.rejection_reason].filter(Boolean).join("\n") || "Chưa có dữ liệu";
}
export function ReviewHistory({ log }: { log: EditLog }) {
  const [open, setOpen] = useState(false);
  const { colors } = useAppTheme();
  return <AppCard>
    <AppButton title="Lần chỉnh sửa gần nhất" variant="ghost" compact selected={open} onPress={() => setOpen(!open)} />
    <Text style={{ color: colors.textMuted }}>{[log.actor_name || (log.actor_type === "SYSTEM" ? "Hệ thống" : log.actor_type === "LECTURER" ? "Giảng viên" : null), formatDateTime(log.created_at)].filter(Boolean).join(" · ")}</Text>
    {open && <>
      <Text style={{ color: colors.textPrimary }}>Trước khi sửa{"\n"}{snapshotText(log.before_state)}</Text>
      <Text style={{ color: colors.textPrimary }}>Sau khi sửa{"\n"}{snapshotText(log.after_state)}</Text>
      {log.hallucination_audit != null && <Text style={{ color: colors.textMuted }}>AI đã tự kiểm tra lại nội dung sửa.</Text>}
    </>}
  </AppCard>;
}
