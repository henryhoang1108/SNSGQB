import { useRef, useState } from "react";
import { router } from "expo-router";
import { AppButton, AppTextInput, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { DEMO_MODE } from "@/demo";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { useChatMutation, useChatOwner } from "./queries";
import { UserPicker } from "./UserPicker";
import { groupSchema } from "./model";
import { chatError } from "./service";
export default function CreateGroupScreen() {
  const owner = useChatOwner(); return owner ? <CreateGroup key={owner} owner={owner} /> : <LoadingState />;
}
function CreateGroup({ owner }: { owner: string }) {
  const [name, setName] = useState(""); const [ids, setIds] = useState<number[]>([]); const [error, setError] = useState<string | null>(null); const mutation = useChatMutation();
  const sending = useRef(false);
  const disabled = mutation.isPending || mutation.isSuccess || DEMO_MODE;
  return <ScreenContainer><AppTextInput label="Tên nhóm (tối đa 100 ký tự)" value={name} editable={!disabled} onChangeText={setName} />
    <UserPicker selected={ids} onChange={setIds} disabled={disabled} maximum={99} />
    <Feedback tone="info" message="Chọn 2–99 người khác theo giới hạn request DTO. Backend kiểm tra tài khoản tồn tại và quan hệ chặn." />
    {DEMO_MODE && <Feedback tone="info" message="Tạo nhóm cần Live Mode. Không tạo nhóm mẫu." />}
    <Feedback tone="error" message={error || (mutation.error ? chatError(mutation.error) : null)} />
    {mutation.isSuccess && <Feedback tone="success" message="Backend đã trả nhóm. Nếu thiếu ID, hãy kiểm tra danh sách trước khi tạo lại." />}
    <AppButton title="Tạo nhóm" loading={mutation.isPending} disabled={disabled} onPress={() => {
      if (disabled || sending.current || owner !== questionBankScope()) return;
      const parsed = groupSchema.safeParse({ name, member_ids: ids }); if (!parsed.success) { setError(chatError(parsed.error)); return; } setError(null);
      sending.current = true;
      mutation.mutate({ owner, action: { kind: "group", name, memberIds: ids } }, { onSuccess: result => {
        if (owner === questionBankScope() && result.kind === "group" && result.data.conversation_id != null) router.replace({ pathname: "/chat/room", params: { conversationId: String(result.data.conversation_id) } });
      }, onSettled: () => { sending.current = false; } });
    }} />
  </ScreenContainer>;
}
