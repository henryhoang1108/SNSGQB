import { useRef, useState } from "react";
import { router } from "expo-router";
import { Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { useChatMutation, useChatOwner } from "./queries";
import { UserPicker } from "./UserPicker";
import { GroupInfoEditor } from "./GroupInfoEditor";
import { groupSchema } from "./model";
import { chatError } from "./service";
export default function CreateGroupScreen() {
  const owner = useChatOwner(); return owner ? <CreateGroup key={owner} owner={owner} /> : <LoadingState />;
}
function CreateGroup({ owner }: { owner: string }) {
  const [ids, setIds] = useState<number[]>([]); const [error, setError] = useState<string | null>(null); const mutation = useChatMutation();
  const sending = useRef(false);
  const disabled = mutation.isPending || mutation.isSuccess;
  return <ScreenContainer><GroupInfoEditor owner={owner} creating pending={disabled} onSave={({ name = "", avatarUrl }) => {
      if (disabled || sending.current || owner !== questionBankScope()) return;
      const parsed = groupSchema.safeParse({ name, member_ids: ids, avatar_url: avatarUrl }); if (!parsed.success) { setError(chatError(parsed.error)); return; } setError(null);
      sending.current = true;
      mutation.mutate({ owner, action: { kind: "group", name, memberIds: ids, avatarUrl } }, { onSuccess: result => {
        if (owner === questionBankScope() && result.kind === "group" && result.data.conversation_id != null) router.replace({ pathname: "/chat/room", params: { conversationId: String(result.data.conversation_id) } });
      }, onSettled: () => { sending.current = false; } });
    }}>
      <UserPicker selected={ids} onChange={setIds} disabled={disabled} maximum={99} showSuggestions />
      <Feedback tone="info" message="Chọn từ 2 đến 99 người. Bạn bè được thêm trực tiếp. Người theo dõi hoặc bạn đang theo dõi sẽ nhận lời mời." />
    </GroupInfoEditor>
    <Feedback tone="error" message={error || (mutation.error ? chatError(mutation.error) : null)} />
    {mutation.isSuccess && <Feedback tone="success" message="Đã tạo nhóm. Bạn có thể mở nhóm từ danh sách hội thoại." />}
  </ScreenContainer>;
}
