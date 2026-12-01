import { useState } from "react";
import { Alert, RefreshControl, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { AppButton, AppCard, AppTextInput, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { canDisplayCachedRead } from "@/api/cache-access";
import { useAppTheme } from "@/theme/useAppTheme";
import { CommentsButton } from "@/features/social/CommentsButton";
import { TargetReactions } from "@/features/social/TargetReactions";
import { routeId } from "@/features/questionbank/model";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { SubmissionQuestions, SubmissionStatus } from "@/features/questionbank/submissions.components";
import { errorMessage } from "@/utils/errors";
import { useReview, useReviewer, useReviewWrite } from "./queries";
import { canRetryCheck, questionWarnings, type ReviewAction } from "./model";
import { ReviewHistory, ReviewWarnings } from "./ReviewEvidence";
import { ReviewQuestionEditor } from "./ReviewQuestionEditor";

const reasons = { DUPLICATE: "Trùng lặp", INCORRECT_ANSWER: "Sai đáp án", AMBIGUOUS_OR_INCOMPLETE: "Chưa rõ hoặc còn thiếu",
  OUT_OF_SCOPE: "Ngoài phạm vi", LOW_QUALITY: "Chất lượng thấp", OTHER: "Khác", UNSPECIFIED: "Chưa phân loại" } as const;
const checkStatus = { PENDING: "Đang chờ", RETRY: "Đã lên lịch thử lại", COMPLETE: "Hoàn tất", NEEDS_REVIEW: "Cần giảng viên xem xét" };

export default function ReviewDetailScreen() {
  const id = routeId(useLocalSearchParams<{ sessionId?: string }>().sessionId);
  const { owner, allowed } = useReviewer();
  if (!owner || !allowed) return <ScreenContainer><Feedback tone="info" message="Chỉ giảng viên được xét duyệt." /></ScreenContainer>;
  if (id == null) return <ScreenContainer><EmptyState title="Mã phiên không hợp lệ" /></ScreenContainer>;
  return <ReviewSession key={`${owner}:${id}`} owner={owner} id={id} />;
}

function ReviewSession({ owner, id }: { owner: string; id: number }) {
  const query = useReview(id);
  const mutation = useReviewWrite();
  const { colors } = useAppTheme();
  const [editing, setEditing] = useState<number>();
  const [selection, setSelection] = useState<number[] | null>(null);
  const [reason, setReason] = useState("");
  const [code, setCode] = useState<keyof typeof reasons>("OTHER");
  const data = canDisplayCachedRead(query.error) && canDisplayCachedRead(mutation.error) ? query.data : undefined;
  const closed = data?.session_status === "RESOLVED";
  const locked = !data || closed || query.isFetching || !!query.error || mutation.isPending;
  function act(action: ReviewAction) {
    if (owner !== questionBankScope() || locked) return;
    mutation.mutate({ owner, sessionId: id, action }, { onSuccess: () => { setEditing(undefined); setSelection(null); } });
  }
  function reject(ids: number[]) {
    Alert.alert("Từ chối câu hỏi?", reason || `Ghi quyết định từ chối cho ${ids.length} câu đã chọn.`, [
      { text: "Hủy", style: "cancel" }, { text: "Từ chối", onPress: () => act({ kind: "reject", body: {
        question_ids: ids, rejection_code: code, ...(reason.trim() && { reason: reason.trim() }) } }) },
    ]);
  }
  async function refresh() {
    const result = await query.refetch();
    if (result.isSuccess) mutation.reset();
  }
  return <ScreenContainer refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => void refresh()} />}>
    {query.error && <ErrorState message={errorMessage(query.error)} onRetry={() => void refresh()} />}
    {mutation.error && <ErrorState message={errorMessage(mutation.error)} onRetry={() => void refresh()} />}
    {query.isPending && <LoadingState />}
    {data && <>
      <SubmissionStatus status={data.session_status} />
      {data.quality_warning && <Feedback tone="info" message={data.quality_warning} />}
      {closed && <Feedback tone="info" message="Phiên đã chốt kết quả xét duyệt." />}
      <CommentsButton type="SESSION" id={id} title="Bình luận phiên đề xuất" />
      <TargetReactions target={{ type: "SESSION", id }} initial={{ my_reaction: data.my_reaction, total_count: data.react_count, reaction_counts: data.reaction_counts }} />
      {!closed && data.items.length > 1 && <AppButton title={selection ? "Hủy chọn nhiều câu" : "Chọn nhiều câu"} compact
        variant="secondary" disabled={locked || editing != null} onPress={() => setSelection(selection ? null : [])} />}
      {!closed && data.items.some(q => q.duplicate_check_status && q.duplicate_check_status !== "COMPLETE") &&
        <AppButton title="Cập nhật kết quả dò trùng" variant="secondary" compact disabled={query.isFetching || mutation.isPending}
          onPress={() => void refresh()} />}
      {!data.items.length && <EmptyState title="Phiên chưa có câu hỏi" />}
      {data.items.map((q, index) => {
        const questionId = q.question_id;
        const warnings = questionWarnings(data.duplicate_warnings, q, index);
        const isEditing = !closed && questionId != null && editing === questionId;
        return <View key={questionId ?? index} style={{ gap: 10 }}>
          <SubmissionQuestions item={{ questions: [q] }} startIndex={index} />
          {q.correct_answer && <Text style={{ color: colors.textPrimary }}>Đáp án đúng · {q.correct_answer}</Text>}
          {q.quality_warning && <Feedback tone="info" message={q.quality_warning} />}
          {q.duplicate_check_status && <Text style={{ color: colors.textMuted }}>Dò trùng · {checkStatus[q.duplicate_check_status]}</Text>}
          {warnings.length > 0 && questionId != null && <ReviewWarnings warnings={warnings} sessionId={id} questionId={questionId} />}
          {q.edit_log && <ReviewHistory log={q.edit_log} />}
          {!closed && questionId != null && <>
            {canRetryCheck(q) && <AppButton title="Yêu cầu dò trùng lại" compact variant="secondary" disabled={locked || editing != null}
              onPress={() => act({ kind: "retry", questionId })} />}
            {isEditing ? <ReviewQuestionEditor question={q} subjectId={data.subject_id} index={index} disabled={locked}
              onCancel={() => setEditing(undefined)} onSave={changes => act({ kind: "edit", questionId, changes })} />
              : selection ? <AppButton title={`Chọn câu ${index + 1}`} compact selected={selection.includes(questionId)}
                variant="secondary" disabled={locked} onPress={() => setSelection(ids => ids?.includes(questionId)
                  ? ids.filter(n => n !== questionId) : [...ids ?? [], questionId])} />
              : <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                <AppButton title={`Sửa câu ${index + 1}`} compact icon="edit" variant="secondary" disabled={locked || editing != null} onPress={() => setEditing(questionId)} />
                <AppButton title={`Duyệt câu ${index + 1}`} compact icon="check" disabled={locked || editing != null}
                  onPress={() => act({ kind: "approve", questionIds: [questionId] })} />
                <AppButton title={`Từ chối câu ${index + 1}`} compact icon="close" variant="secondary" disabled={locked || editing != null}
                  onPress={() => reject([questionId])} />
              </View>}
          </>}
        </View>;
      })}
      {!closed && <AppCard>
        <Text style={{ color: colors.textPrimary, fontWeight: "600" }}>Phản hồi khi từ chối</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {(Object.keys(reasons) as (keyof typeof reasons)[]).map(value => <AppButton key={value} title={reasons[value]} compact
            variant="secondary" selected={code === value} disabled={locked} onPress={() => setCode(value)} />)}
        </View>
        <AppTextInput label="Phản hồi (tối đa 1000 ký tự)" multiline maxLength={1000} value={reason} editable={!locked} onChangeText={setReason} />
        {selection && <>
          <AppButton title={`Duyệt các câu đã chọn (${selection.length})`} disabled={locked || !selection.length}
            onPress={() => act({ kind: "approve", questionIds: selection })} />
          <AppButton title="Từ chối các câu đã chọn" variant="secondary" disabled={locked || !selection.length} onPress={() => reject(selection)} />
        </>}
        <AppButton icon="lock" title="Hoàn tất xét duyệt" disabled={locked || !data.items.length || editing != null}
          onPress={() => Alert.alert("Chốt phiên xét duyệt?", "Các câu còn chờ sẽ bị từ chối. Hệ thống khóa kết quả và ghi điểm cho các câu đã duyệt.", [
            { text: "Hủy", style: "cancel" }, { text: "Chốt phiên", onPress: () => act({ kind: "complete" }) },
          ])} />
      </AppCard>}
    </>}
  </ScreenContainer>;
}
