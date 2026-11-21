import { TargetReactions } from "@/features/social/TargetReactions";
import { CommentsButton } from "@/features/social/CommentsButton";
import { useState } from "react";
import { Alert, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { AppButton, AppCard, AppTextInput, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { routeId } from "@/features/questionbank/model";
import { SubmissionQuestions, SubmissionStatus } from "@/features/questionbank/submissions.components";
import { errorMessage } from "@/utils/errors";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { useReview, useReviewer, useReviewWrite } from "./queries";
import { rejectionCode, type ReviewAction } from "./model";
export default function ReviewDetailScreen() {
  const id = routeId(useLocalSearchParams<{ sessionId?: string }>().sessionId); const { owner, allowed } = useReviewer(); const query = useReview(id); const mutation = useReviewWrite(); const { colors: c } = useAppTheme();
  const [reason, setReason] = useState(""); const [code, setCode] = useState<"OTHER" | "DUPLICATE" | "INCORRECT_ANSWER" | "AMBIGUOUS_OR_INCOMPLETE" | "OUT_OF_SCOPE" | "LOW_QUALITY" | "UNSPECIFIED" | "AUTO_REJECTED_ON_COMPLETION">("OTHER");
  if (!allowed) return <ScreenContainer><Feedback tone="info" message="Chỉ giảng viên được xét duyệt." /></ScreenContainer>;
  const data = query.data; const locked = !data || data.session_status === "RESOLVED" || query.isFetching || !!query.error || mutation.isPending;
  const act = (action: ReviewAction) => { if (owner && owner === questionBankScope() && id != null && !locked) mutation.mutate({ owner, sessionId: id, action }); };
  return <ScreenContainer>{id == null ? <EmptyState title="Mã phiên không hợp lệ" /> : query.isPending ? <LoadingState /> : <>
    {query.error && <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />}
    {data && <><SubmissionStatus status={data.session_status} />
      <CommentsButton type="SESSION" id={id} title="Bình luận phiên đề xuất" />
      <TargetReactions key={id} target={{ type: "SESSION", id }} initial={{ my_reaction: data.my_reaction, total_count: data.react_count, reaction_counts: data.reaction_counts }} />
      {data.duplicate_warnings?.map((w, i) => <Feedback key={i} tone="info" message={`Cảnh báo trùng: ${w.question_index != null ? `câu ${w.question_index + 1}` : "chưa rõ câu"}${w.similar_question_id != null ? ` với câu #${w.similar_question_id}` : ""}${w.similarity_score != null ? ` · ${Math.round(w.similarity_score * 100)}%` : ""}${w.matched_snipet ? ` · ${w.matched_snipet}` : ""}. Cảnh báo không tự quyết định kết quả.`} />)}
      {data.items.map((q, i) => <View key={q.question_id ?? i} style={{ gap: 10 }}><SubmissionQuestions item={{ questions: [q] }} startIndex={i} /><View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}><AppButton compact icon="check" title={`Duyệt câu ${i + 1}`} disabled={locked || q.question_id == null} onPress={() => act({ kind: "approve", questionIds: [q.question_id!] })} /><AppButton compact icon="close" title={`Từ chối câu ${i + 1}`} variant="secondary" disabled={locked || q.question_id == null} onPress={() => Alert.alert("Từ chối câu hỏi?", reason || "Ghi quyết định từ chối cho câu này.", [{ text: "Hủy", style: "cancel" }, { text: "Từ chối", onPress: () => act({ kind: "reject", body: { question_ids: [q.question_id!], rejection_code: code, reason } }) }])} /></View></View>)}
      {data.session_status !== "RESOLVED" && <AppCard><Text style={{ color: c.textPrimary, fontWeight: "600" }}>Phản hồi khi từ chối</Text><View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{rejectionCode.options.filter(v => v !== "AUTO_REJECTED_ON_COMPLETION").map(v => <AppButton key={v} compact title={({ DUPLICATE: "Trùng lặp", INCORRECT_ANSWER: "Sai đáp án", AMBIGUOUS_OR_INCOMPLETE: "Chưa rõ/thiếu", OUT_OF_SCOPE: "Ngoài phạm vi", LOW_QUALITY: "Chất lượng thấp", OTHER: "Khác", UNSPECIFIED: "Chưa phân loại", AUTO_REJECTED_ON_COMPLETION: "Tự động" })[v]} selected={code === v} variant={code === v ? "primary" : "secondary"} disabled={locked} onPress={() => setCode(v)} />)}</View><AppTextInput label="Phản hồi (tối đa 1000 ký tự)" multiline maxLength={1000} value={reason} editable={!locked} onChangeText={setReason} />
        <AppButton icon="lock" title="Hoàn tất xét duyệt" disabled={locked || !data.items.length} loading={mutation.isPending} onPress={() => Alert.alert("Chốt phiên xét duyệt?", "Các câu còn chờ sẽ bị từ chối. Kết quả bị khóa sau khi chốt; điểm và thông báo do backend xử lý.", [{ text: "Hủy", style: "cancel" }, { text: "Chốt phiên", onPress: () => act({ kind: "complete" }) }])} /></AppCard>}
      {data.session_status === "RESOLVED" && <Feedback tone="info" message="Phiên đã chốt. Chỉ có thể xem kết quả." />}
    </>}
    <Feedback tone="error" message={mutation.error && mutation.variables?.owner === owner ? errorMessage(mutation.error) : null} />
  </>}</ScreenContainer>;
}
