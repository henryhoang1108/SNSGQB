import { z } from "zod";
import { useAuthStore } from "@/store/auth.store";
import { assertChatOwner, getMessages } from "./service";
import { chatRealtimeAdapter } from "./realtime.adapter";
import { isMediaMessage, messageCaption, sameMediaUrl, sendMessageType } from "./model";
import { queryClient } from "@/api/query-client";
const https = z.string().url().refine(value => value.startsWith("https://"), "Tệp phải được tải lên trước khi gửi.");
export const outgoingMessageSchema = z.object({ content: z.string().trim(), message_type: sendMessageType,
  media_urls: z.array(https).max(10).optional(), reply_to_message_id: z.number().int().positive().safe().optional() })
  .refine(value => value.message_type === "TEXT" ? !!value.content : !!value.media_urls?.length, "Nhập tin nhắn hoặc chọn tệp phù hợp.")
  .refine(value => value.message_type !== "TEXT" || !value.media_urls?.length, "Chọn loại tin phù hợp với tệp đính kèm.");
export type OutgoingMessage = z.infer<typeof outgoingMessageSchema>;
export type MessageAttempt = { owner: string; conversationId: number; senderId: number; content: string; afterId: number;
  messageType?: OutgoingMessage["message_type"]; mediaUrls?: string[]; replyToMessageId?: number };
export class UnconfirmedMessageError extends Error {
  constructor(public attempt: MessageAttempt) { super("Đã chuyển yêu cầu tới kết nối nhưng chưa xác nhận được tin trong lịch sử. Không gửi lại; hãy kiểm tra lại để tránh trùng."); }
}
const attemptKey = (owner: string, conversationId: number) => ["chat-pending-message", owner, conversationId] as const;
export function storedMessageAttempt(owner: string, conversationId: number) {
  return queryClient.getQueryData<MessageAttempt>(attemptKey(owner, conversationId)) ?? null;
}
export async function confirmTextAttempt(attempt: MessageAttempt, signal?: AbortSignal) {
  assertChatOwner(attempt.owner);
  const page = await getMessages(attempt.owner, attempt.conversationId, undefined, signal); assertChatOwner(attempt.owner);
  const matches = page.messages?.filter(m => m.message_id != null && m.message_id > attempt.afterId && m.sender_id === attempt.senderId
    && (isMediaMessage(m) && !attempt.content.trim() ? !messageCaption(m) : (m.content ?? "") === attempt.content)
    && m.message_type === (attempt.messageType ?? "TEXT") && !m.revoked
    && (m.reply_to_message?.message_id ?? undefined) === attempt.replyToMessageId
    && (m.media_urls ?? []).length === (attempt.mediaUrls ?? []).length && (m.media_urls ?? []).every((url, i) => sameMediaUrl(url, attempt.mediaUrls![i]!))) ?? [];
  // More than one identical new message cannot be uniquely correlated without a client ID/ACK.
  if (matches.length !== 1) return null;
  queryClient.removeQueries({ queryKey: attemptKey(attempt.owner, attempt.conversationId), exact: true });
  return matches[0]!;
}
const pending = new Set<string>();
/** True while a send for this room is still being handed over or confirmed. */
export function isSendPending(owner: string, conversationId: number) { return pending.has(`${owner}:${conversationId}`); }
/** Calls back when this room has a finished but unconfirmed send (e.g. one sent from the outbox). */
export function watchUnconfirmed(owner: string, conversationId: number, found: (attempt: MessageAttempt) => void) {
  return queryClient.getQueryCache().subscribe(() => {
    if (isSendPending(owner, conversationId)) return;
    const left = storedMessageAttempt(owner, conversationId); if (left) found(left);
  });
}
/** Re-announces an unconfirmed send so an open room can offer "Kiểm tra lại" instead of sending twice. */
export function announceUnconfirmed(attempt: MessageAttempt) { queryClient.setQueryData(attemptKey(attempt.owner, attempt.conversationId), { ...attempt }); }
// The server usually stores a message within a few hundred ms: check early and often, then back off.
const CONFIRM_WAITS = [250, 400, 600, 900, 1400, 1800, 2000] as const;
function pause(signal?: AbortSignal, ms = 2000) { return new Promise<void>((resolve, reject) => {
  if (signal?.aborted) { reject(new Error("Đã dừng xác nhận tin.")); return; }
  const abort = () => { clearTimeout(timer); signal?.removeEventListener("abort", abort); reject(new Error("Đã dừng xác nhận tin.")); };
  const timer = setTimeout(() => { signal?.removeEventListener("abort", abort); resolve(); }, ms); signal?.addEventListener("abort", abort);
}); }
export async function sendText(owner: string, conversationId: number, input: string, signal?: AbortSignal) {
  return sendChatMessage(owner, conversationId, { content: input, message_type: "TEXT" }, signal);
}
export const confirmMessageAttempt = confirmTextAttempt;
export async function sendChatMessage(owner: string, conversationId: number, input: OutgoingMessage, signal?: AbortSignal, canAccess?: () => boolean) {
  assertChatOwner(owner); const body = outgoingMessageSchema.parse(input); const content = body.content; z.number().int().positive().safe().parse(conversationId);
  const senderId = useAuthStore.getState().user!.userId; const key = `${owner}:${conversationId}`;
  if (pending.has(key)) throw new Error("Đang gửi tin. Vui lòng chờ."); pending.add(key);
  let attempt: MessageAttempt | null = null;
  try {
    const unresolved = storedMessageAttempt(owner, conversationId);
    if (unresolved) throw new UnconfirmedMessageError(unresolved);
    const before = await getMessages(owner, conversationId, undefined, signal); assertChatOwner(owner);
    if (before.messages == null) throw new Error("Chưa có lịch sử hợp lệ để đối chiếu tin gửi.");
    if (before.conversation_type == null) throw new Error("Chưa xác minh được loại hội thoại và quyền gửi.");
    if (signal?.aborted) throw new Error("Đã dừng gửi tin.");
    const afterId = Math.max(0, ...before.messages.map(m => m.message_id ?? 0));
    if (body.reply_to_message_id != null) {
      // A reply target may live on an older page. Verify membership and availability without marking a guessed ID as valid.
      let page = before; const seen = new Set<number>();
      while (!page.messages?.some(message => message.message_id === body.reply_to_message_id)) {
        const cursor = page.pagination?.has_next ? page.pagination.after : null;
        if (cursor == null || cursor <= 0 || seen.has(cursor)) throw new Error("Chưa xác minh được tin gốc. Hãy tải lại lịch sử.");
        seen.add(cursor); page = await getMessages(owner, conversationId, cursor, signal); assertChatOwner(owner);
        if (signal?.aborted) throw new Error("Đã dừng gửi tin.");
      }
      const original = page.messages!.find(message => message.message_id === body.reply_to_message_id);
      if (original?.revoked) throw new Error("Tin gốc đã được thu hồi. Hãy bỏ trả lời hoặc chọn tin khác.");
      if (original?.message_type === "SYSTEM") throw new Error("Hãy chọn tin nhắn của thành viên để trả lời.");
    }
    if (signal?.aborted) throw new Error("Đã dừng gửi tin.");
    if (canAccess && !canAccess()) throw new Error("Quyền truy cập hội thoại đã thay đổi.");
    if (body.message_type === "TEXT" && body.reply_to_message_id == null) chatRealtimeAdapter.sendText(conversationId, content);
    else chatRealtimeAdapter.sendMessage({ conversation_id: conversationId, ...body });
    attempt = { owner, conversationId, senderId, content, afterId, messageType: body.message_type,
      ...(body.media_urls?.length ? { mediaUrls: body.media_urls } : {}), ...(body.reply_to_message_id == null ? {} : { replyToMessageId: body.reply_to_message_id }) };
    // Retain uncertain sends across room navigation for this session; auth logout clears QueryClient.
    queryClient.setQueryDefaults(attemptKey(owner, conversationId), { gcTime: Infinity });
    queryClient.setQueryData(attemptKey(owner, conversationId), attempt);
    for (const wait of CONFIRM_WAITS) {
      await pause(signal, wait);
      if (canAccess && !canAccess()) throw new Error("Quyền truy cập hội thoại đã thay đổi.");
      const confirmed = await confirmTextAttempt(attempt, signal); if (confirmed) return confirmed;
    }
    throw new UnconfirmedMessageError(attempt);
  } catch (error) {
    assertChatOwner(owner);
    if (attempt) throw new UnconfirmedMessageError(attempt);
    throw error;
  } finally { pending.delete(key); }
}
