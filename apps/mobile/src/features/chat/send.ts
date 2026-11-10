import { z } from "zod";
import { useAuthStore } from "@/store/auth.store";
import { assertChatOwner, getMessages } from "./service";
import { chatRealtimeAdapter } from "./realtime.adapter";
export type MessageAttempt = { owner: string; conversationId: number; senderId: number; content: string; afterId: number };
export class UnconfirmedMessageError extends Error {
  constructor(public attempt: MessageAttempt) { super("Đã chuyển yêu cầu tới kết nối nhưng chưa xác nhận được tin trong lịch sử. Không gửi lại; hãy kiểm tra lại để tránh trùng."); }
}
export async function confirmTextAttempt(attempt: MessageAttempt, signal?: AbortSignal) {
  assertChatOwner(attempt.owner);
  const page = await getMessages(attempt.owner, attempt.conversationId, undefined, signal); assertChatOwner(attempt.owner);
  const matches = page.messages?.filter(m => m.message_id != null && m.message_id > attempt.afterId && m.sender_id === attempt.senderId && m.content === attempt.content && m.message_type === "TEXT" && !m.revoked) ?? [];
  // More than one identical new message cannot be uniquely correlated without a client ID/ACK.
  return matches.length === 1 ? matches[0]! : null;
}
const pending = new Set<string>();
function pause(signal?: AbortSignal) { return new Promise<void>((resolve, reject) => {
  if (signal?.aborted) { reject(new Error("Đã dừng xác nhận tin.")); return; }
  const abort = () => { clearTimeout(timer); signal?.removeEventListener("abort", abort); reject(new Error("Đã dừng xác nhận tin.")); };
  const timer = setTimeout(() => { signal?.removeEventListener("abort", abort); resolve(); }, 2000); signal?.addEventListener("abort", abort);
}); }
export async function sendText(owner: string, conversationId: number, input: string, signal?: AbortSignal) {
  assertChatOwner(owner); const content = z.string().trim().min(1, "Nhập nội dung tin nhắn.").parse(input); z.number().int().positive().safe().parse(conversationId);
  const senderId = useAuthStore.getState().user!.userId; const key = `${owner}:${conversationId}`;
  if (pending.has(key)) throw new Error("Đang gửi tin. Vui lòng chờ."); pending.add(key);
  let attempt: MessageAttempt | null = null;
  try {
    const before = await getMessages(owner, conversationId, undefined, signal); assertChatOwner(owner);
    if (before.messages == null) throw new Error("Chưa có lịch sử hợp lệ để đối chiếu tin gửi.");
    if (before.conversation_type == null) throw new Error("Chưa xác minh được loại hội thoại và quyền gửi.");
    if (signal?.aborted) throw new Error("Đã dừng gửi tin.");
    const afterId = Math.max(0, ...before.messages.map(m => m.message_id ?? 0));
    chatRealtimeAdapter.sendText(conversationId, content);
    attempt = { owner, conversationId, senderId, content, afterId };
    for (let i = 0; i < 4; i++) {
      if (i) await pause(signal);
      const confirmed = await confirmTextAttempt(attempt, signal); if (confirmed) return confirmed;
    }
    throw new UnconfirmedMessageError(attempt);
  } catch (error) {
    assertChatOwner(owner);
    if (attempt) throw new UnconfirmedMessageError(attempt);
    throw error;
  } finally { pending.delete(key); }
}
