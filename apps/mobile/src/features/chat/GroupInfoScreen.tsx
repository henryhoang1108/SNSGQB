import { useLocalSearchParams } from "expo-router";
import { EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { useAuthStore } from "@/store/auth.store";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { routeId } from "@/features/questionbank/model";
import { canManageGroup } from "./model";
import { useChatMutation, useChatOwner, useMembers } from "./queries";
import { GroupInfoEditor } from "./GroupInfoEditor";
import { chatError } from "./service";

export default function GroupInfoScreen() {
  const params = useLocalSearchParams<{ conversationId?: string | string[] }>(); const id = routeId(params.conversationId); const owner = useChatOwner();
  return owner && id != null ? <InfoBody key={`${owner}:${id}`} owner={owner} id={id} /> : <ScreenContainer><EmptyState title="Đường dẫn không hợp lệ. Hãy mở lại từ danh sách." /></ScreenContainer>;
}

/** Rename the group or change its picture; only the chief and elders may do this. */
function InfoBody({ owner, id }: { owner: string; id: number }) {
  const query = useMembers(id); const userId = useAuthStore(s => s.user?.userId);
  const mutation = useChatMutation();
  const role = query.data?.find(member => member.user_id === userId)?.role;
  if (query.isPending) return <ScreenContainer><LoadingState /></ScreenContainer>;
  if (query.error) return <ScreenContainer><ErrorState message={chatError(query.error)} onRetry={() => void query.refetch()} /></ScreenContainer>;
  if (!canManageGroup(role)) return <ScreenContainer><EmptyState title="Chỉ Tù trưởng và Già làng được đổi tên và ảnh nhóm" /></ScreenContainer>;
  return <ScreenContainer>
    <GroupInfoEditor owner={owner} pending={mutation.isPending} onSave={(updates, onSaved) => {
      if (owner === questionBankScope() && canManageGroup(role)) mutation.mutate({ owner, action: { kind: "rename", conversationId: id, ...updates } }, { onSuccess: onSaved });
    }} />
    <Feedback tone="error" message={mutation.error ? chatError(mutation.error) : null} />
    {mutation.isSuccess && <Feedback tone="success" message="Đã lưu tên và ảnh nhóm." />}
  </ScreenContainer>;
}
