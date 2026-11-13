import { z } from "zod";
import { api, ApiError, request } from "@/api/client";
import { DEMO_MODE } from "@/demo";
import { useAuthStore } from "@/store/auth.store";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { assertNotBlocked } from "@/features/relationships/service";
import { conversationsSchema, messagesSchema, conversationDetailSchema, memberSchema, directSchema, groupSchema, addMembersSchema, groupUpdateSchema, addMembersResponse, leaveResponse, memberRole, deleteMessageSchema, deleteMessageResponse, pinSchema } from "./model";
export function assertChatOwner(owner: string | null) {
  if (!owner || owner !== questionBankScope()) throw new ApiError("SESSION_CHANGED", "Phiên đăng nhập đã thay đổi.", 0);
  if (DEMO_MODE) throw new Error("Tin nhắn cần Live Mode; không có dữ liệu mẫu.");
}
function validId(id: number) { if (!Number.isSafeInteger(id) || id <= 0) throw new Error("ID không hợp lệ."); }
function parse<T>(schema: z.ZodType<T>, raw: unknown): T { const value = schema.safeParse(raw); if (!value.success) throw new ApiError("INVALID_RESPONSE", "Phản hồi chat không hợp lệ.", 200); return value.data; }
export async function getConversations(owner: string, after?: number, signal?: AbortSignal) {
  assertChatOwner(owner); const raw = await api.get<unknown>("/conversations", { limit: 20, ...(after == null ? {} : { after }) }, { signal });
  assertChatOwner(owner); return parse(conversationsSchema, raw);
}
export async function getHiddenConversations(owner: string, after?: number, signal?: AbortSignal) {
  assertChatOwner(owner); const raw = await api.get<unknown>("/conversations/hidden", { limit: 20, ...(after == null ? {} : { after }) }, { signal });
  assertChatOwner(owner); return parse(conversationsSchema, raw);
}
// PIN stays outside TanStack mutation variables/cache and is never persisted or logged.
export async function manageChatPin(owner: string, action: "set" | "unlock", input: { pin: string; old_pin?: string }) {
  assertChatOwner(owner); const parsed = pinSchema.parse(input);
  await api.post<unknown>(action === "set" ? "/users/me/hidden-chat-pin" : "/conversations/hidden/unlock", action === "set" ? parsed : { pin: parsed.pin }, { skipRefresh: true });
  assertChatOwner(owner);
}
export async function getMessages(owner: string, id: number, after?: number, signal?: AbortSignal) {
  assertChatOwner(owner); validId(id);
  const raw = await api.get<unknown>(`/conversations/${id}/messages`, { limit: 20, ...(after == null ? {} : { after }) }, { signal }); assertChatOwner(owner);
  const result = parse(messagesSchema, raw); if (result.conversation_id != null && result.conversation_id !== id) throw new ApiError("INVALID_RESPONSE", "Lịch sử không khớp hội thoại.", 200);
  if (result.conversation_type === "DIRECT") {
    const members = await getMembers(owner, id, signal); assertChatOwner(owner);
    const others = members.filter(m => m.user_id != null && m.user_id !== useAuthStore.getState().user?.userId);
    if (others.length !== 1) throw new ApiError("INVALID_RESPONSE", "Chưa xác minh được thành viên chat 1–1.", 200);
    await assertNotBlocked(owner, others[0]!.user_id!, signal); assertChatOwner(owner);
  }
  return result;
}
export async function getMembers(owner: string, id: number, signal?: AbortSignal) {
  assertChatOwner(owner); validId(id); const raw = await api.get<unknown>(`/conversations/${id}/members`, undefined, { signal }); assertChatOwner(owner); return parse(z.array(memberSchema), raw);
}
export type ChatAction = { kind: "direct"; targetUserId: number } | { kind: "group"; name: string; memberIds: number[] }
  | { kind: "rename"; conversationId: number; name: string } | { kind: "add"; conversationId: number; userIds: number[] }
  | { kind: "remove"; conversationId: number; userId: number } | { kind: "leave"; conversationId: number };
export type ExtendedChatAction = ChatAction | { kind: "role"; conversationId: number; userId: number; role: z.infer<typeof memberRole> }
  | { kind: "hide" | "unhide"; conversationId: number } | { kind: "deleteMessage"; conversationId: number; messageId: number; scope: "ME" | "EVERYONE" };
const locks = new Set<string>();
export async function writeChat(owner: string, action: ExtendedChatAction) {
  assertChatOwner(owner);
  const key = `${owner}:${"conversationId" in action ? action.conversationId : "create"}`; if (locks.has(key)) throw new Error("Chat đang xử lý thao tác. Vui lòng chờ."); locks.add(key);
  let sent = false;
  try {
    let path: string; let body: unknown; let method: "POST" | "PUT" | "DELETE" | "PATCH" = "POST";
    const viewer = useAuthStore.getState().user?.userId;
    if (action.kind === "direct") { body = directSchema.parse({ target_user_id: action.targetUserId }); if (action.targetUserId === viewer) throw new Error("Không thể tạo chat với chính mình."); await assertNotBlocked(owner, action.targetUserId); assertChatOwner(owner); path = "/conversations/direct"; }
    else if (action.kind === "group") {
      if (action.memberIds.includes(viewer!)) throw new Error("Danh sách mời không bao gồm chính người tạo.");
      body = groupSchema.parse({ name: action.name, member_ids: action.memberIds }); path = "/conversations/group";
    } else {
      validId(action.conversationId); const id = action.conversationId;
      if (action.kind === "rename") { path = `/conversations/${id}`; method = "PUT"; body = groupUpdateSchema.parse({ name: action.name }); }
      else if (action.kind === "add") { path = `/conversations/${id}/members`; body = addMembersSchema.parse({ user_ids: [...new Set(action.userIds)] }); }
      else if (action.kind === "remove") { validId(action.userId); path = `/conversations/${id}/members/${action.userId}`; method = "DELETE"; }
      else if (action.kind === "role") { validId(action.userId); path = `/conversations/${id}/members/${action.userId}/role`; method = "PUT"; body = { role: memberRole.parse(action.role) }; }
      else if (action.kind === "hide" || action.kind === "unhide") { path = `/conversations/${id}/${action.kind}`; method = "PATCH"; }
      else if (action.kind === "deleteMessage") { validId(action.messageId); path = `/messages/${action.messageId}`; method = "DELETE"; body = deleteMessageSchema.parse({ scope: action.scope }); }
      else { path = `/conversations/${id}/leave`; }
    }
    sent = true; const raw = await request<unknown>(path, { method, body, skipRefresh: true }); assertChatOwner(owner);
    if (action.kind === "direct" || action.kind === "group" || action.kind === "rename") return { kind: action.kind, data: parse(conversationDetailSchema, raw) };
    if (action.kind === "add") return { kind: action.kind, data: parse(addMembersResponse, raw) };
    if (action.kind === "leave") return { kind: action.kind, data: parse(leaveResponse, raw) };
    if (action.kind === "deleteMessage") {
      const data = parse(deleteMessageResponse, raw);
      if (data.message_id != null && data.message_id !== action.messageId || data.scope != null && data.scope !== action.scope) throw new ApiError("UNCERTAIN", "Chưa xác nhận được tin đã xóa/thu hồi.", 0);
      return { kind: action.kind, data };
    }
    return { kind: action.kind };
  } catch (error) {
    if (sent && error instanceof ApiError && error.status >= 200 && error.status < 300) throw new ApiError("UNCERTAIN", "Kết quả thao tác chat chưa xác định do phản hồi không hợp lệ.", 0);
    throw error;
  } finally { locks.delete(key); }
}
export function chatError(error: unknown, context?: "direct") {
  if (error instanceof ApiError) {
    if (["TIMEOUT", "NETWORK", "UNCERTAIN"].includes(error.code)) return "Kết quả có thể chưa xác định do mạng/phản hồi gián đoạn. Không tự gửi lại; hãy tải lại để đối chiếu.";
    if (error.code === "BLOCKED") return "Bạn đã chặn tài khoản này. Bỏ chặn để nhắn tin.";
    if (error.code === "USER_IS_BLOCKED") return "Không thể nhắn tin do có quan hệ chặn giữa hai tài khoản.";
    if (error.code === "HIDDEN_CHAT_LOCKED") return "Hội thoại đang ở kho ẩn đã khóa. Mở khóa kho trò chuyện rồi thử lại.";
    if (error.code === "GROUP_MEMBER_REMOVED" || error.code === "GROUP_MEMBER_INACTIVE") return "Bạn không còn là thành viên đang hoạt động của nhóm này.";
    if (error.status === 401) return "Phiên backend chưa có hoặc đã hết hạn. Cần khôi phục phiên được cấp hợp lệ.";
    if (error.status === 403) {
      // A bare 403 does not identify a block, friendship requirement or membership state.
      // Numeric business codes are deployment-specific; retain the server's actual explanation.
      const message = error.message.trim();
      const generic = /^(?:http\s*)?403(?:\s+(?:forbidden|access denied))?$|^(?:forbidden|access[_ ]denied|success|error)$/i;
      if (message && !generic.test(message)) return context === "direct" ? `Không mở được hội thoại. ${message}` : message;
      return context === "direct" ? "Máy chủ chưa cho phép mở hội thoại với tài khoản này." : "Máy chủ từ chối quyền thực hiện thao tác này.";
    }
    if (error.status === 404) return "Không tìm thấy hội thoại/người dùng/thành viên.";
  }
  return error instanceof z.ZodError ? error.issues.map(i => i.message).join("\n") : error instanceof Error ? error.message : "Không thực hiện được thao tác chat.";
}
