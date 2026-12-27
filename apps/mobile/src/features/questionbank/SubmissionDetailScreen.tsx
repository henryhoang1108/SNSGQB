import { canDisplayCachedRead } from "@/api/cache-access";
import { TargetReactions } from "@/features/social/TargetReactions";
import { CommentsButton } from "@/features/social/CommentsButton";
import { Alert, Text, View } from "react-native";
import { Icon } from "@/components/design";
import { useAppTheme } from "@/theme/useAppTheme";
import { useStickyQuestions } from "@/components/StickyQuestionHeader";
import { router, useLocalSearchParams } from "expo-router";
import { AppButton, AppCard, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { routeId } from "./model";
import { catalogErrorMessage } from "./queries";
import { questionBankScope } from "./selection.store";
import { useManageSubmission, useMySubmission } from "./submissions.queries";
import { mayManageSubmission } from "./submissions.model";
import { FilterableSubmissionQuestions, SubmissionInfo } from "./submissions.components";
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
  const sticky = useStickyQuestions(item?.questions?.length ?? 0);
  const remove = () => {
    if (!id || !owner || mutation.isPending || !mayManageSubmission(item)) return;
    Alert.alert("Xóa đề xuất?", "Toàn bộ câu hỏi và ảnh liên quan sẽ bị xóa. Không thể hoàn tác.", [
      { text: "Hủy", style: "cancel" }, { text: "Xóa đề xuất", style: "destructive", onPress: () => {
        if (owner !== questionBankScope()) return;
        mutation.mutate({ owner, id }, { onSuccess: () => {
          if (owner !== questionBankScope()) return;
          const edit = useSubmissionEdit.getState(); if (edit.owner === owner && edit.id === id) edit.clear();
          router.replace("/question/submissions");
        } });
      } },
    ]);
  };
  const openEdit = (question?: number) => { if (id != null) router.push({ pathname: "/question/submission-edit", params: { sessionId: String(id), ...(question != null ? { question: String(question + 1) } : {}) } }); };
  return <ScreenContainer onScroll={sticky.onScroll} overlay={sticky.overlay}>
    {query.error && query.data && canDisplayCachedRead(query.error) && <Feedback tone="error" message={catalogErrorMessage(query.error)} />}
    <ProposalHeading title="Chi tiết đề xuất" description="Nội dung câu hỏi, đáp án và kết quả xét duyệt." icon="exam" />
    {id == null ? <EmptyState title="Mã đề xuất không hợp lệ" /> : query.isPending ? <LoadingState /> : query.error && (!query.data || !canDisplayCachedRead(query.error)) ? <ErrorState message={catalogErrorMessage(query.error)} onRetry={() => void query.refetch()} /> : item ? <>
      <AppCard><SubmissionInfo item={item} />
        <View style={{ flexDirection: "row", justifyContent: "flex-end", alignItems: "center", gap: 4, marginTop: -6, marginRight: -8, marginBottom: -8 }}>
          <TargetReactions key={id} target={{ type: "SESSION", id }} initial={{ my_reaction: item.my_reaction, total_count: item.react_count, reaction_counts: item.reaction_counts }} compact />
          <CommentsButton type="SESSION" id={id} title="Bình luận đề xuất" iconOnly count={item.comment_count} />
        </View>
      </AppCard>
      <EditNotice editable={mayManageSubmission(item)} status={item.status} onEdit={() => openEdit()} disabled={mutation.isPending || query.isFetching} />
      <FilterableSubmissionQuestions item={item} track={sticky.track} onEdit={mayManageSubmission(item) && !mutation.isPending ? index => openEdit(index) : undefined} />
      <AppButton title="Mở câu hỏi luyện tập" variant="secondary" onPress={() => router.push({ pathname: "/question/practice-session", params: { sessionId: String(id) } })} />
      {mayManageSubmission(item) && <>
        <AppButton icon="edit" title="Chỉnh sửa đề xuất" variant="secondary" disabled={mutation.isPending || query.isFetching} onPress={() => router.push({ pathname: "/question/submission-edit", params: { sessionId: String(id) } })} />
        <AppButton icon="trash" title="Xóa đề xuất" variant="danger" disabled={mutation.isPending || query.isFetching} loading={mutation.isPending} onPress={remove} />
      </>}
    </> : <EmptyState title="Không có chi tiết đề xuất" />}
    <Feedback tone="error" message={mutation.error && mutation.variables?.owner === owner ? submissionMutationError(mutation.error) : null} />
  </ScreenContainer>;
}

function EditNotice({ editable, status, onEdit, disabled }: { editable: boolean; status?: string | null; onEdit: () => void; disabled: boolean }) {
  const { colors: c } = useAppTheme();
  if (editable) return <View style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 18, backgroundColor: c.primarySoft, borderWidth: 1, borderColor: c.primary }}>
    <View style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: c.primaryDark, alignItems: "center", justifyContent: "center" }}><Icon name="edit" size={18} color={c.onHero} /></View>
    <View style={{ flex: 1, gap: 2 }}>
      <Text style={{ fontWeight: "700", color: c.textPrimary }}>Phát hiện sai sót?</Text>
      <Text style={{ fontSize: 12.5, color: c.textSecondary, lineHeight: 18 }}>Bạn sửa được câu hỏi, đáp án cho tới khi giảng viên bắt đầu duyệt.</Text>
    </View>
    <AppButton compact title="Sửa ngay" disabled={disabled} onPress={onEdit} />
  </View>;
  if (!status || status === "PENDING") return null;
  return <View style={{ flexDirection: "row", gap: 10, padding: 12, borderRadius: 14, backgroundColor: c.surfaceMuted }}>
    <Icon name="lock" size={16} color={c.textMuted} />
    <Text style={{ flex: 1, fontSize: 12.5, color: c.textSecondary, lineHeight: 18 }}>{status === "REVIEWING" ? "Giảng viên đã mở đề xuất để duyệt nên không sửa được nữa." : "Đề xuất đã có kết quả nên không sửa được nữa."}</Text>
  </View>;
}
