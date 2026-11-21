import { z } from "zod";
import { api, ApiError, request } from "@/api/client";
import { useAuthStore } from "@/store/auth.store";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { assertNotBlocked } from "@/features/relationships/service";
import { conversationsSchema, messagesSchema, conversationDetailSchema, memberSchema, directSchema, groupSchema, addMembersSchema, groupUpdateSchema, addMembersResponse, leaveResponse, memberRole, deleteMessageSchema, deleteMessageResponse, groupCandidatesSchema, groupInvitationsSchema, acceptedGroupInvitationSchema, leaveGroupSchema } from "./model";
import { assertHiddenVaultGrant, guardHiddenConversation, hiddenVaultError, isKnownHiddenConversation, markConversationUnhidden, markHiddenConversations, observeHiddenLocked, useHiddenVault } from "./hidden-vault";
export function assertChatOwner(owner: string | null) {
  if (!owner || owner !== questionBankScope()) throw new ApiError("SESSION_CHANGED", "Phiên đăng nhập đã thay đổi.", 0);
}
function validId(id: number) { if (!Number.isSafeInteger(id) || id <= 0) throw new Error("ID không hợp lệ."); }
function parse<Schema extends z.ZodTypeAny>(schema: Schema, raw: unknown): z.output<Schema> { const value = schema.safeParse(raw); if (!value.success) throw new ApiError("INVALID_RESPONSE", "Phản hồi chat không hợp lệ.", 200); return value.data; }
export async function getConversations(owner: string, after?: number, signal?: AbortSignal) {
  assertChatOwner(owner); const raw = await api.get<unknown>("/conversations", { limit: 20, ...(after == null ? {} : { after }) }, { signal });
  assertChatOwner(owner);
  if (signal?.aborted) throw new Error("Đã hủy tải danh sách hội thoại.");
  const page = parse(conversationsSchema, raw);
  const hidden = page.items?.flatMap(item => item.hidden_at != null && item.conversation_id != null ? [item.conversation_id] : []) ?? [];
  markHiddenConversations(owner, hidden);
  if (!page.items) return page;
  return { ...page, items: page.items.filter(item => item.hidden_at == null &&
    (item.conversation_id == null || !isKnownHiddenConversation(owner, item.conversation_id))) };
}

export async function verifyVisibleConversation(owner: string, id: number, signal?: AbortSignal) {
  assertChatOwner(owner); validId(id);
  if (isKnownHiddenConversation(owner, id)) throw hiddenVaultError();
  let after: number | undefined;
  const used = new Set<number>();
  for (let index = 0; index < 100; index++) {
    const page = await getConversations(owner, after, signal);
    if (signal?.aborted) throw new Error("Đã hủy kiểm tra hội thoại.");
    if (isKnownHiddenConversation(owner, id)) throw hiddenVaultError();
    if (page.items?.some(item => item.conversation_id === id)) return true;
    const next = page.pagination?.has_next === true ? page.pagination.after : undefined;
    if (next == null || next <= 0 || used.has(next)) break;
    used.add(next);
    after = next;
  }
  throw new ApiError("CONVERSATION_ACCESS_UNKNOWN", "Chưa xác minh được hội thoại trong danh sách thường. Nếu đã ẩn, hãy mở qua kho hội thoại ẩn.", 403);
}
export async function getHiddenConversations(owner: string, after?: number, signal?: AbortSignal) {
  assertChatOwner(owner); const raw = await api.get<unknown>("/conversations/hidden", { limit: 20, ...(after == null ? {} : { after }) }, { signal, skipRefresh: true });
  assertChatOwner(owner); return parse(conversationsSchema, raw);
}
export async function getVaultConversations(owner: string, epoch: number, after?: number, signal?: AbortSignal) {
  assertHiddenVaultGrant(owner, epoch);
  const page = await getHiddenConversations(owner, after, signal).catch(error => {
    if (useHiddenVault.getState().epoch === epoch) observeHiddenLocked(owner, error);
    throw error;
  });
  assertHiddenVaultGrant(owner, epoch);
  markHiddenConversations(owner, page.items?.flatMap(item => item.conversation_id == null ? [] : [item.conversation_id]) ?? [], true);
  return page;
}
export { manageChatPin } from "./hidden-vault.api";
export async function getMessages(owner: string, id: number, after?: number, signal?: AbortSignal) {
  assertChatOwner(owner); validId(id);
  const checkAccess = guardHiddenConversation(owner, id);
  const options = isKnownHiddenConversation(owner, id) ? { signal, skipRefresh: true } : { signal };
  const raw = await api.get<unknown>(`/conversations/${id}/messages`, { limit: 20, ...(after == null ? {} : { after }) }, options).catch(error => { checkAccess(); observeHiddenLocked(owner, error, id); throw error; });
  assertChatOwner(owner); checkAccess();
  const result = parse(messagesSchema, raw); if (result.conversation_id != null && result.conversation_id !== id) throw new ApiError("INVALID_RESPONSE", "Lịch sử không khớp hội thoại.", 200);
  if (result.conversation_type === "DIRECT") {
    const members = await getMembers(owner, id, signal); assertChatOwner(owner);
    const others = members.filter(m => m.user_id != null && m.user_id !== useAuthStore.getState().user?.userId);
    if (others.length !== 1) throw new ApiError("INVALID_RESPONSE", "Chưa xác minh được thành viên chat 1–1.", 200);
    await assertNotBlocked(owner, others[0]!.user_id!, signal); assertChatOwner(owner); checkAccess();
  }
  return result;
}
export async function getMembers(owner: string, id: number, signal?: AbortSignal) {
  assertChatOwner(owner); validId(id); const checkAccess = guardHiddenConversation(owner, id);
  const raw = await api.get<unknown>(`/conversations/${id}/members`, undefined, { signal }).catch(error => { checkAccess(); observeHiddenLocked(owner, error, id); throw error; });
  assertChatOwner(owner); checkAccess(); return parse(z.array(memberSchema), raw);
}
export async function getGroupCandidates(owner: string, search: string, conversationId?: number, after = 0, signal?: AbortSignal) {
  assertChatOwner(owner);
  if (conversationId != null) validId(conversationId);
  const data = await api.get<unknown>("/conversations/group/candidates", {
    ...(conversationId == null ? {} : { conversation_id: conversationId }),
    after, search: search.trim(), limit: 20,
  }, { signal });
  assertChatOwner(owner);
  return parse(groupCandidatesSchema, data);
}
export async function getGroupInvitations(owner: string, signal?: AbortSignal) {
  assertChatOwner(owner);
  const data = await api.get<unknown>("/conversations/group/invitations", undefined, { signal });
  assertChatOwner(owner);
  return parse(groupInvitationsSchema, data);
}
export type ChatAction = { kind: "direct"; targetUserId: number } | { kind: "group"; name: string; memberIds: number[] }
  | { kind: "rename"; conversationId: number; name?: string; avatarUrl?: string } | { kind: "add"; conversationId: number; userIds: number[] }
  | { kind: "remove"; conversationId: number; userId: number } | { kind: "leave"; conversationId: number; newChiefId?: number };
export type ExtendedChatAction = ChatAction | { kind: "acceptInvitation" | "declineInvitation"; invitationId: number } | { kind: "role"; conversationId: number; userId: number; role: z.infer<typeof memberRole> }
  | { kind: "hide" | "unhide"; conversationId: number } | { kind: "deleteMessage"; conversationId: number; messageId: number; scope: "ME" | "EVERYONE" };
const locks = new Set<string>();
export async function writeChat(owner: string, action: ExtendedChatAction) {
  assertChatOwner(owner);
  const key = `${owner}:${"conversationId" in action ? action.conversationId : "invitationId" in action ? `invitation:${action.invitationId}` : "create"}`; if (locks.has(key)) throw new Error("Chat đang xử lý thao tác. Vui lòng chờ."); locks.add(key);
  let sent = false;
  try {
    let path: string; let body: unknown; let method: "POST" | "PUT" | "DELETE" | "PATCH" = "POST";
    const viewer = useAuthStore.getState().user?.userId;
    let checkAccess: (() => void) | undefined;
    if ("conversationId" in action) {
      if (action.kind === "unhide" && isKnownHiddenConversation(owner, action.conversationId)) {
        const epoch = useHiddenVault.getState().epoch;
        checkAccess = () => {
          assertHiddenVaultGrant(owner, epoch);
          if (!useHiddenVault.getState().visibleHidden[action.conversationId]) throw hiddenVaultError();
        };
        checkAccess();
      } else checkAccess = guardHiddenConversation(owner, action.conversationId);
    }
    if (action.kind === "direct") { body = directSchema.parse({ target_user_id: action.targetUserId }); if (action.targetUserId === viewer) throw new Error("Không thể tạo chat với chính mình."); await assertNotBlocked(owner, action.targetUserId); assertChatOwner(owner); path = "/conversations/direct"; }
    else if (action.kind === "group") {
      if (action.memberIds.includes(viewer!)) throw new Error("Danh sách mời không bao gồm chính người tạo.");
      body = groupSchema.parse({ name: action.name, member_ids: action.memberIds }); path = "/conversations/group";
    } else if ("invitationId" in action) {
      validId(action.invitationId);
      path = `/conversations/group/invitations/${action.invitationId}`;
      if (action.kind === "acceptInvitation") path += "/accept";
      else method = "DELETE";
    } else {
      validId(action.conversationId); const id = action.conversationId;
      if (action.kind === "rename") { path = `/conversations/${id}`; method = "PUT"; body = groupUpdateSchema.parse({ ...(action.name === undefined ? {} : { name: action.name }), ...(action.avatarUrl === undefined ? {} : { avatar_url: action.avatarUrl }) }); }
      else if (action.kind === "add") { path = `/conversations/${id}/members`; body = addMembersSchema.parse({ user_ids: [...new Set(action.userIds)] }); }
      else if (action.kind === "remove") { validId(action.userId); path = `/conversations/${id}/members/${action.userId}`; method = "DELETE"; }
      else if (action.kind === "role") { validId(action.userId); path = `/conversations/${id}/members/${action.userId}/role`; method = "PUT"; body = { role: memberRole.parse(action.role) }; }
      else if (action.kind === "hide" || action.kind === "unhide") { path = `/conversations/${id}/${action.kind}`; method = "PATCH"; }
      else if (action.kind === "deleteMessage") { validId(action.messageId); path = `/messages/${action.messageId}`; method = "DELETE"; body = deleteMessageSchema.parse({ scope: action.scope }); }
      else if (action.kind === "leave") {
        path = `/conversations/${id}/leave`;
        if (action.newChiefId != null) {
          if (action.newChiefId === viewer) throw new Error("Hãy chọn một thành viên khác để kế nhiệm.");
          body = leaveGroupSchema.parse({ new_chief_id: action.newChiefId });
        }
      } else { throw new Error("Thao tác hội thoại không hợp lệ."); }
    }
    sent = true; const raw = await request<unknown>(path, { method, body, skipRefresh: true }).catch(error => {
      checkAccess?.();
      if ("conversationId" in action) observeHiddenLocked(owner, error, action.conversationId);
      throw error;
    }); assertChatOwner(owner);
    if (action.kind !== "unhide") checkAccess?.();
    if (action.kind === "hide") markHiddenConversations(owner, [action.conversationId]);
    if (action.kind === "unhide") markConversationUnhidden(owner, action.conversationId);
    if (action.kind === "direct" || action.kind === "group" || action.kind === "rename") return { kind: action.kind, data: parse(conversationDetailSchema, raw) };
    if (action.kind === "acceptInvitation") return { kind: action.kind, data: parse(acceptedGroupInvitationSchema, raw) };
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
