import { router } from "expo-router";
import { useEffect, useRef } from "react";
import { AppButton, Feedback } from "@/components/ui";
import { DEMO_MODE } from "@/demo";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { useChatMutation } from "./queries";
import { chatError } from "./service";
export type DirectChatFeedback = { owner: string; userId: number; tone: "error" | "info"; message: string };
export function DirectChatButton({ owner, userId, compact = false, onFeedback }: { owner: string; userId: number; compact?: boolean; onFeedback?: (feedback: DirectChatFeedback | null) => void }) {
  const mutation = useChatMutation();
  const sending = useRef(false);
  const sameTarget = mutation.variables?.owner === owner && mutation.variables.action.kind === "direct" && mutation.variables.action.targetUserId === userId;
  const knownId = sameTarget && mutation.data?.kind === "direct" ? mutation.data.data.conversation_id : null;
  const error = sameTarget && mutation.error ? chatError(mutation.error, "direct") : null;
  const info = mutation.isSuccess && sameTarget && (!compact || knownId == null) ? compact ? "Chưa mở được hội thoại. Vui lòng kiểm tra danh sách tin nhắn." : "Server đã trả hội thoại. Nếu thiếu ID, hãy kiểm tra danh sách tin nhắn trước khi tạo lại." : null;
  const message = error ?? info; const tone = error ? "error" as const : "info" as const;
  useEffect(() => { onFeedback?.(message ? { owner, userId, tone, message } : null); }, [onFeedback, message, tone, owner, userId]);
  return <><AppButton compact={compact} icon={compact ? "chat" : undefined} title={knownId != null ? "Mở hội thoại" : "Nhắn tin"} disabled={DEMO_MODE || mutation.isPending || (mutation.isSuccess && sameTarget && knownId == null)} loading={mutation.isPending} onPress={() => {
    if (DEMO_MODE || sending.current || mutation.isPending || owner !== questionBankScope()) return;
    if (knownId != null) { router.push({ pathname: "/chat/room", params: { conversationId: String(knownId) } }); return; }
    onFeedback?.(null);
    sending.current = true;
    mutation.mutate({ owner, action: { kind: "direct", targetUserId: userId } }, { onSuccess: result => {
      if (owner === questionBankScope() && result.kind === "direct" && result.data.conversation_id != null) router.push({ pathname: "/chat/room", params: { conversationId: String(result.data.conversation_id) } });
    }, onSettled: () => { sending.current = false; } });
  }} />{!onFeedback && message && <Feedback tone={tone} message={message} />}</>;
}
