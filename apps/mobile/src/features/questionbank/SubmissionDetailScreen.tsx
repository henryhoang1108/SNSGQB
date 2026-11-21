import { canDisplayCachedRead } from "@/api/cache-access";
import { TargetReactions } from "@/features/social/TargetReactions";
import { CommentsButton } from "@/features/social/CommentsButton";
import { Alert } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { AppButton, AppCard, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { routeId } from "./model";
import { catalogErrorMessage } from "./queries";
import { questionBankScope } from "./selection.store";
import { useManageSubmission, useMySubmission } from "./submissions.queries";
import { mayManageSubmission } from "./submissions.model";
import { SubmissionInfo, SubmissionQuestions } from "./submissions.components";
import { submissionMutationError } from "./submissions.service";
import { useSubmissionEdit } from "./submissions.edit.store";
import { ProposalHeading } from "./ProposalHeading";

export default function SubmissionDetailScreen() {
  const params = useLocalSearchParams<{ sessionId?: string | string[] }>();
  const id = routeId(params.sessionId);
  const owner = questionBankScope();
  const query = useMySubmission(id);
  const mutation = useManageSubmission();
  const item = query.data;
  const remove = () => {
    if (!id || !owner || mutation.isPending || !mayManageSubmission(item)) return;
    Alert.alert("Xóa phiên đề xuất?", "Toàn bộ câu hỏi và ảnh liên quan sẽ bị xóa. Không thể hoàn tác.", [
      { text: "Hủy", style: "cancel" }, { text: "Xóa phiên", style: "destructive", onPress: () => {
        if (owner !== questionBankScope()) return;
        mutation.mutate({ owner, id }, { onSuccess: () => {
          if (owner !== questionBankScope()) return;
          const edit = useSubmissionEdit.getState(); if (edit.owner === owner && edit.id === id) edit.clear();
          router.replace("/question/submissions");
        } });
      } },
    ]);
  };
  return <ScreenContainer>
    {query.error && query.data && canDisplayCachedRead(query.error) && <Feedback tone="error" message={catalogErrorMessage(query.error)} />}
    <ProposalHeading title="Chi tiết đề xuất" description="Nội dung câu hỏi, đáp án và kết quả xét duyệt." icon="exam" />
    {id == null ? <EmptyState title="Mã phiên không hợp lệ" /> : query.isPending ? <LoadingState /> : query.error && (!query.data || !canDisplayCachedRead(query.error)) ? <ErrorState message={catalogErrorMessage(query.error)} onRetry={() => void query.refetch()} /> : item ? <>
      <AppCard><SubmissionInfo item={item} /></AppCard>
      <CommentsButton type="SESSION" id={id} title="Bình luận phiên đề xuất" />
      <TargetReactions key={id} target={{ type: "SESSION", id }} initial={{ my_reaction: item.my_reaction, total_count: item.react_count, reaction_counts: item.reaction_counts }} /><SubmissionQuestions item={item} />
      {item.status === "RESOLVED" && <>
        <Feedback tone="info" message="Phiên đã xử lý chưa bảo đảm mọi câu đủ điều kiện luyện tập. API sẽ kiểm tra quyền và trả danh sách câu hỏi được phép xem." />
        <AppButton title="Mở câu hỏi luyện tập" variant="secondary" onPress={() => router.push({ pathname: "/question/practice-session", params: { sessionId: String(id) } })} />
      </>}
      {mayManageSubmission(item) && <>
        <AppButton icon="edit" title="Chỉnh sửa phiên" variant="secondary" disabled={mutation.isPending || query.isFetching} onPress={() => router.push({ pathname: "/question/submission-edit", params: { sessionId: String(id) } })} />
        <AppButton icon="trash" title="Xóa phiên" variant="danger" disabled={mutation.isPending || query.isFetching} loading={mutation.isPending} onPress={remove} />
      </>}
    </> : <EmptyState title="Không có chi tiết phiên" />}
    <Feedback tone="error" message={mutation.error && mutation.variables?.owner === owner ? submissionMutationError(mutation.error) : null} />
    <AppButton title="Về danh sách đề xuất" variant="ghost" onPress={() => router.replace("/question/submissions")} />
  </ScreenContainer>;
}
