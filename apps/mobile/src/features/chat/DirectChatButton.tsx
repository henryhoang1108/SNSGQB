import { router } from "expo-router";
import { useRef } from "react";
import { AppButton, Feedback } from "@/components/ui";
import { DEMO_MODE } from "@/demo";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { useChatMutation } from "./queries";
import { chatError } from "./service";
export function DirectChatButton({ owner, userId }: { owner: string; userId: number }) {
  const mutation = useChatMutation();
  const sending = useRef(false);
  const sameTarget = mutation.variables?.owner === owner && mutation.variables.action.kind === "direct" && mutation.variables.action.targetUserId === userId;
  const knownId = sameTarget && mutation.data?.kind === "direct" ? mutation.data.data.conversation_id : null;
  return <><AppButton title={knownId != null ? "Mở hội thoại" : "Nhắn tin"} disabled={DEMO_MODE || mutation.isPending || (mutation.isSuccess && sameTarget && knownId == null)} loading={mutation.isPending} onPress={() => {
    if (DEMO_MODE || sending.current || mutation.isPending || owner !== questionBankScope()) return;
    if (knownId != null) { router.push({ pathname: "/chat/room", params: { conversationId: String(knownId) } }); return; }
    sending.current = true;
    mutation.mutate({ owner, action: { kind: "direct", targetUserId: userId } }, { onSuccess: result => {
      if (owner === questionBankScope() && result.kind === "direct" && result.data.conversation_id != null) router.push({ pathname: "/chat/room", params: { conversationId: String(result.data.conversation_id) } });
    }, onSettled: () => { sending.current = false; } });
  }} />{mutation.error && mutation.variables?.owner === owner && <Feedback tone="error" message={chatError(mutation.error)} />}
    {mutation.isSuccess && sameTarget && <Feedback tone="info" message="Server đã trả hội thoại. Nếu thiếu ID, hãy kiểm tra danh sách tin nhắn trước khi tạo lại." />}</>;
}
