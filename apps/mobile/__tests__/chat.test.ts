jest.mock("@/demo", () => ({ DEMO_MODE: false }));
jest.mock("@/api/client", () => {
  class ApiError extends Error { code: string; status: number;
    constructor(code: string, message: string, status: number) { super(message); this.code = code; this.status = status; } }
  return { ApiError, api: { get: jest.fn(), post: jest.fn() }, request: jest.fn() };
});
jest.mock("@/store/auth.store", () => {
  const { create } = jest.requireActual<typeof import("zustand")>("zustand");
  return { getAuthSessionVersion: jest.fn(() => 1), useAuthStore: create(() => ({ user: null, hydrated: true })) };
});
jest.mock("@/store/network.store", () => {
  const { create } = jest.requireActual<typeof import("zustand")>("zustand");
  return { OfflineError: class OfflineError extends Error {}, useNetworkStore: create(() => ({ online: true })) };
});
jest.mock("../src/features/chat/realtime.adapter", () => ({ chatRealtimeAdapter: { canSend: false } }));
jest.mock("../src/features/relationships/service", () => ({ assertNotBlocked: jest.fn(async () => {}) }));
import { api, ApiError, request } from "@/api/client";
import { queryClient } from "@/api/query-client";
import { getAuthSessionVersion, useAuthStore } from "@/store/auth.store";
import { questionBankScope } from "../src/features/questionbank/selection.store";
import { canManageGroup, canRemoveMember, conversationDetailSchema, conversationsSchema, groupSchema, mergeMessages, messagesSchema, messageSchema } from "../src/features/chat/model";
import { chatError, getConversations, getHiddenConversations, getMessages, getMembers, manageChatPin, writeChat, type ExtendedChatAction } from "../src/features/chat/service";
import { chatKeys, invalidateChat } from "../src/features/chat/queries";
import { chatPollInterval } from "../src/features/chat/connection.store";
import { createChatResync } from "../src/features/chat/lifecycle";
const mode = jest.requireMock<{ DEMO_MODE: boolean }>("@/demo");
const user = { userId: 1, fullName: "Test", username: "test", role: "STUDENT" as const };
beforeEach(() => { jest.clearAllMocks(); mode.DEMO_MODE = false; jest.mocked(getAuthSessionVersion).mockReturnValue(1); useAuthStore.setState({ user }); queryClient.clear(); jest.mocked(api.get).mockResolvedValue({}); jest.mocked(request).mockResolvedValue({}); jest.mocked(api.post).mockResolvedValue(null); });
afterAll(() => queryClient.clear());
test("conversation list DTO retains backend unread/last message and nullable metadata", async () => {
  const data = { items: [{ conversation_id: 4, type: "DIRECT", display_name: null, unread_count: 0, last_message: { message_id: 9, content: "Text", message_type: "TEXT" } }], pagination: { after: 1728200000000, has_next: true } };
  jest.mocked(api.get).mockResolvedValue(data); await expect(getConversations(questionBankScope()!, 1728100000000)).resolves.toEqual(data);
  expect(api.get).toHaveBeenCalledWith("/conversations", { limit: 20, after: 1728100000000 }, { signal: undefined });
  expect(conversationsSchema.parse({ items: [] }).items).toEqual([]);
});
test("messages use messages[] and ID cursor; no fake read receipt fields", async () => {
  const raw = { conversation_id: 4, conversation_type: "DIRECT", messages: [{ message_id: 9, content: "Text", sender_id: 2, read: true, read_by: [1] }], pagination: { after: 9, has_next: true } };
  jest.mocked(api.get).mockImplementation(async path => path.endsWith("/members") ? [{ user_id: 1 }, { user_id: 2 }] : raw); const result = await getMessages(questionBankScope()!, 4, 10);
  expect(api.get).toHaveBeenCalledWith("/conversations/4/messages", { limit: 20, after: 10 }, { signal: undefined });
  expect(result.messages?.[0]).not.toHaveProperty("read"); expect(result.messages?.[0]).not.toHaveProperty("read_by");
  await expect(getMessages(questionBankScope()!, 8)).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
});
test("history merge dedupes exact IDs across REST resync/pages and preserves revocation from newest page", () => {
  const pages = [messagesSchema.parse({ messages: [{ message_id: 4, content: "New" }, { message_id: 3, revoked: true }] }), messagesSchema.parse({ messages: [{ message_id: 3, content: "Old" }, { message_id: 2 }, { content: "No ID" }] })];
  const merged = mergeMessages(pages); expect(merged.map(m => m.message_id)).toEqual([4, 3, 2]); expect(merged[1]?.revoked).toBe(true); expect(pages[1]?.messages).toHaveLength(3);
});
test("FILE follows the live publish contract; unknown message types and malformed history still fail", () => {
  expect(messageSchema.safeParse({ message_type: "FILE" }).success).toBe(true); expect(messageSchema.safeParse({ message_type: "UNKNOWN" }).success).toBe(false); expect(messagesSchema.safeParse({ messages: "bad" }).success).toBe(false);
  expect(messagesSchema.parse({ messages: null }).messages).toBeNull(); expect(conversationDetailSchema.parse({ members: null }).members).toBeNull();
});
test("direct chat uses reuse endpoint and actual conversation ID", async () => {
  jest.mocked(request).mockResolvedValue({ conversation_id: 4, type: "DIRECT" });
  await expect(writeChat(questionBankScope()!, { kind: "direct", targetUserId: 2 })).resolves.toMatchObject({ data: { conversation_id: 4 } });
  expect(request).toHaveBeenCalledWith("/conversations/direct", { method: "POST", body: { target_user_id: 2 }, skipRefresh: true });
});

test.each(["403", "1009", "3003"])("unclassified 403 code %s does not invent a block, removed membership or friendship requirement", code => {
  const message = chatError(new ApiError(code, "Forbidden", 403), "direct");
  expect(message).toBe("Máy chủ chưa cho phép mở hội thoại với tài khoản này.");
  expect(message).not.toMatch(/chặn|thành viên|kết bạn/);
});

test("direct chat retains the actual backend explanation rather than replacing it with unrelated group errors", () => {
  const message = chatError(new ApiError("1009", "Tài khoản hiện chưa được phép thực hiện thao tác này.", 403), "direct");
  expect(message).toBe("Không mở được hội thoại. Tài khoản hiện chưa được phép thực hiện thao tác này.");
  expect(chatError(new ApiError("1009", "Không có quyền thực thi", 403))).toBe("Không có quyền thực thi");
});

test("only explicit block codes identify a blocking relationship, without guessing which user blocked the other", () => {
  expect(chatError(new ApiError("USER_IS_BLOCKED", "Forbidden", 403), "direct")).toBe("Không thể nhắn tin do có quan hệ chặn giữa hai tài khoản.");
  expect(chatError(new ApiError("BLOCKED", "Local confirmed block", 403), "direct")).toBe("Bạn đã chặn tài khoản này. Bỏ chặn để nhắn tin.");
});

test("hidden-chat and group membership codes are distinguished from generic access denial", () => {
  expect(chatError(new ApiError("HIDDEN_CHAT_LOCKED", "Forbidden", 403), "direct")).toContain("Mở khóa kho trò chuyện");
  for (const code of ["GROUP_MEMBER_REMOVED", "GROUP_MEMBER_INACTIVE"]) expect(chatError(new ApiError(code, "Forbidden", 403))).toBe("Bạn không còn là thành viên đang hoạt động của nhóm này.");
  expect(chatError(new ApiError("ACTION_NOT_ALLOWED", "HTTP 403", 403))).toBe("Máy chủ từ chối quyền thực hiện thao tác này.");
});
test("cannot create direct chat with self; groups use 2–99 other IDs per request DTO", async () => {
  await expect(writeChat(questionBankScope()!, { kind: "direct", targetUserId: 1 })).rejects.toThrow("chính mình");
  await expect(writeChat(questionBankScope()!, { kind: "group", name: "Group", memberIds: [1, 2] })).rejects.toThrow("người tạo");
  expect(groupSchema.safeParse({ name: "G", member_ids: [2] }).success).toBe(false); expect(groupSchema.safeParse({ name: "G", member_ids: [2, 2] }).success).toBe(false);
  expect(groupSchema.safeParse({ name: "G", member_ids: Array.from({ length: 100 }, (_, i) => i + 2) }).success).toBe(false);
  expect(groupSchema.safeParse({ name: "G", member_ids: [2, 3] }).success).toBe(true); expect(request).not.toHaveBeenCalled();
});
test.each([
  [{ kind: "group", name: "Group", memberIds: [2, 3] }, "/conversations/group", "POST", { name: "Group", member_ids: [2, 3] }],
  [{ kind: "rename", conversationId: 4, name: "New" }, "/conversations/4", "PUT", { name: "New" }],
  [{ kind: "add", conversationId: 4, userIds: [2, 3] }, "/conversations/4/members", "POST", { user_ids: [2, 3] }],
  [{ kind: "remove", conversationId: 4, userId: 2 }, "/conversations/4/members/2", "DELETE", undefined],
  [{ kind: "role", conversationId: 4, userId: 2, role: "VILLAGE_ELDER" }, "/conversations/4/members/2/role", "PUT", { role: "VILLAGE_ELDER" }],
  [{ kind: "leave", conversationId: 4 }, "/conversations/4/leave", "POST", undefined],
  [{ kind: "hide", conversationId: 4 }, "/conversations/4/hide", "PATCH", undefined],
  [{ kind: "unhide", conversationId: 4 }, "/conversations/4/unhide", "PATCH", undefined],
  [{ kind: "deleteMessage", conversationId: 4, messageId: 9, scope: "ME" }, "/messages/9", "DELETE", { scope: "ME" }],
  [{ kind: "deleteMessage", conversationId: 4, messageId: 9, scope: "EVERYONE" }, "/messages/9", "DELETE", { scope: "EVERYONE" }],
] as const)("REST %s maps exact documented request without replay", async (action, path, method, body) => {
  await writeChat(questionBankScope()!, action as ExtendedChatAction); expect(request).toHaveBeenCalledWith(path, { method, body, skipRefresh: true });
});
test("member roles drive only documented hierarchy controls", () => {
  expect(canManageGroup("CHIEF")).toBe(true); expect(canManageGroup("VILLAGE_ELDER")).toBe(true); expect(canManageGroup("VILLAGER")).toBe(false); expect(canManageGroup(undefined)).toBe(false);
  expect(canRemoveMember({ user_id: 1, role: "CHIEF" }, { user_id: 2, role: "VILLAGE_ELDER" })).toBe(true);
  expect(canRemoveMember({ user_id: 1, role: "VILLAGE_ELDER" }, { user_id: 2, role: "VILLAGER" })).toBe(true);
  expect(canRemoveMember({ user_id: 1, role: "VILLAGE_ELDER" }, { user_id: 2, role: "VILLAGE_ELDER" })).toBe(false);
  expect(canRemoveMember({ user_id: 1, role: "CHIEF" }, { user_id: 1, role: "CHIEF" })).toBe(false);
});
test("group add preserves partial failures; members GET uses real endpoint", async () => {
  jest.mocked(request).mockResolvedValue({ added_members: [{ user_id: 2 }], failed_members: [{ user_id: 3, reason: "USER_IS_BLOCKED" }] });
  await expect(writeChat(questionBankScope()!, { kind: "add", conversationId: 4, userIds: [2, 3] })).resolves.toMatchObject({ data: { added_members: [{ user_id: 2 }], failed_members: [{ user_id: 3 }] } });
  jest.mocked(api.get).mockResolvedValue([{ user_id: 1, role: "CHIEF" }]); await expect(getMembers(questionBankScope()!, 4)).resolves.toMatchObject([{ role: "CHIEF" }]);
  expect(api.get).toHaveBeenLastCalledWith("/conversations/4/members", undefined, { signal: undefined });
});
test("hidden list and PIN APIs are explicit, no fake unlock", async () => {
  jest.mocked(api.get).mockResolvedValue({ items: [], pagination: { has_next: false } }); await getHiddenConversations(questionBankScope()!);
  expect(api.get).toHaveBeenCalledWith("/conversations/hidden", { limit: 20 }, { signal: undefined });
  await expect(manageChatPin(questionBankScope()!, "unlock", { pin: "" })).rejects.toThrow(); expect(api.post).not.toHaveBeenCalled();
  jest.mocked(api.post).mockRejectedValue(new ApiError("INVALID_PIN", "Invalid PIN", 400));
  await expect(manageChatPin(questionBankScope()!, "unlock", { pin: "000000" })).rejects.toMatchObject({ status: 400 });
});
test("PIN requests use exact DTO outside mutation cache and never persist credentials", async () => {
  await manageChatPin(questionBankScope()!, "set", { pin: "000000", old_pin: "111111" });
  expect(api.post).toHaveBeenCalledWith("/users/me/hidden-chat-pin", { pin: "000000", old_pin: "111111" }, { skipRefresh: true });
  await manageChatPin(questionBankScope()!, "unlock", { pin: "000000", old_pin: "111111" });
  expect(api.post).toHaveBeenLastCalledWith("/conversations/hidden/unlock", { pin: "000000" }, { skipRefresh: true });
  expect(queryClient.getMutationCache().getAll()).toHaveLength(0);
});
test("polling is bounded and off when hidden, backgrounded, offline or connected", () => {
  expect(chatPollInterval(true, true, true, false)).toBe(15_000);
  for (const args of [[false, true, true, false], [true, false, true, false], [true, true, false, false], [true, true, true, true]] as const) expect(chatPollInterval(args[0], args[1], args[2], args[3])).toBe(false);
});
test.each([400, 401, 403, 404, 409, 500])("REST error %s propagates without retry/fake send", async status => {
  jest.mocked(request).mockRejectedValue(new ApiError("ERROR", "Backend", status));
  await expect(writeChat(questionBankScope()!, { kind: "direct", targetUserId: 2 })).rejects.toMatchObject({ status }); expect(request).toHaveBeenCalledTimes(1);
});
test.each(["TIMEOUT", "NETWORK"])("%s never retries write", async code => {
  jest.mocked(request).mockRejectedValue(new ApiError(code, "Interrupted", 0));
  await expect(writeChat(questionBankScope()!, { kind: "direct", targetUserId: 2 })).rejects.toMatchObject({ code }); expect(request).toHaveBeenCalledTimes(1);
});
test("duplicate direct/group create blocked synchronously", async () => {
  let finish!: (v: unknown) => void; jest.mocked(request).mockImplementation(() => new Promise(resolve => { finish = resolve; })); const owner = questionBankScope()!;
  const pending = writeChat(owner, { kind: "direct", targetUserId: 2 }); await expect(writeChat(owner, { kind: "group", name: "G", memberIds: [2, 3] })).rejects.toThrow("đang xử lý");
  finish({ conversation_id: 4 }); await pending; expect(request).toHaveBeenCalledTimes(1);
});
test("cache invalidation is owner-scoped and leaving purges room history/members", async () => {
  const owner = questionBankScope()!; const keys = [chatKeys.conversations(owner), chatKeys.messages(owner, 4), chatKeys.members(owner, 4)];
  keys.forEach(key => queryClient.setQueryData(key, {})); queryClient.setQueryData(chatKeys.conversations("other"), {});
  await invalidateChat(owner, 4); keys.forEach(key => expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true));
  expect(queryClient.getQueryState(chatKeys.conversations("other"))?.isInvalidated).toBe(false);
  await invalidateChat(owner, 4, true); expect(queryClient.getQueryData(chatKeys.messages(owner, 4))).toBeUndefined();
});
test("opaque realtime hints only resync REST, are coalesced and never become a message/ACK", async () => {
  jest.useFakeTimers();
  try {
    const owner = questionBankScope()!; queryClient.setQueryData(chatKeys.conversations(owner), {}); const sync = createChatResync(owner, 250);
    const spy = jest.spyOn(queryClient, "invalidateQueries"); sync.schedule(); sync.schedule(); sync.schedule(); expect(spy).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(250); expect(spy).toHaveBeenCalledTimes(1); expect(spy).toHaveBeenCalledWith({ queryKey: chatKeys.root(owner) }, { cancelRefetch: false });
    sync.schedule(); sync.dispose(); await jest.advanceTimersByTimeAsync(250); expect(spy).toHaveBeenCalledTimes(1); spy.mockRestore();
  } finally { jest.useRealTimers(); }
});
test("resync queued before logout cannot invalidate new account cache", async () => {
  jest.useFakeTimers();
  try { const owner = questionBankScope()!; const sync = createChatResync(owner); sync.schedule(); useAuthStore.setState({ user: { ...user, userId: 2 } });
    const key = chatKeys.conversations(questionBankScope()); queryClient.setQueryData(key, {}); await jest.advanceTimersByTimeAsync(250); expect(queryClient.getQueryState(key)?.isInvalidated).toBe(false); sync.dispose();
  } finally { jest.useRealTimers(); }
});
test("realtime bursts are rate-limited; background cancels scheduled resync and reconnect resumes", async () => {
  jest.useFakeTimers(); const spy = jest.spyOn(queryClient, "invalidateQueries");
  try {
    const sync = createChatResync(questionBankScope()!); sync.now(); await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
    sync.schedule(); await jest.advanceTimersByTimeAsync(250); expect(spy).toHaveBeenCalledTimes(1);
    sync.pause(); await jest.advanceTimersByTimeAsync(1500); expect(spy).toHaveBeenCalledTimes(1);
    sync.resume(); sync.now(); await Promise.resolve(); await Promise.resolve(); expect(spy).toHaveBeenCalledTimes(2); sync.dispose();
  } finally { spy.mockRestore(); jest.useRealTimers(); }
});
test("a mismatched revoke ACK is not treated as confirmation", async () => {
  jest.mocked(request).mockResolvedValueOnce({ message_id: 10, scope: "EVERYONE" });
  await expect(writeChat(questionBankScope()!, { kind: "deleteMessage", conversationId: 4, messageId: 9, scope: "EVERYONE" })).rejects.toMatchObject({ code: "UNCERTAIN" });
});
test.each(["list", "history", "write"])("late %s after account switch is discarded", async kind => {
  let finish!: (v: unknown) => void; const owner = questionBankScope()!; let pending: Promise<unknown>;
  if (kind === "write") { jest.mocked(request).mockImplementation(() => new Promise(resolve => { finish = resolve; })); pending = writeChat(owner, { kind: "direct", targetUserId: 2 }); }
  else { jest.mocked(api.get).mockImplementation(() => new Promise(resolve => { finish = resolve; })); pending = kind === "list" ? getConversations(owner) : getMessages(owner, 4); }
  if (kind === "write") await Promise.resolve();
  useAuthStore.setState({ user: { ...user, userId: 3 } }); finish(kind === "write" ? { conversation_id: 4 } : kind === "history" ? { messages: [] } : { items: [] }); await expect(pending).rejects.toMatchObject({ code: "SESSION_CHANGED" });
});
test("auth version changes query keys and old callbacks never invalidate new owner", async () => {
  const owner = questionBankScope()!; const old = chatKeys.messages(owner, 4); jest.mocked(getAuthSessionVersion).mockReturnValue(2);
  expect(chatKeys.messages(questionBankScope(), 4)).not.toEqual(old); const key = chatKeys.conversations(questionBankScope()); queryClient.setQueryData(key, {}); await invalidateChat(owner, 4); expect(queryClient.getQueryState(key)?.isInvalidated).toBe(false);
});
test("Demo refuses all chat data/actions; Live errors never fallback", async () => {
  jest.mocked(api.get).mockRejectedValue(new ApiError("NETWORK", "Offline", 0)); await expect(getConversations(questionBankScope()!)).rejects.toMatchObject({ code: "NETWORK" });
  jest.clearAllMocks(); mode.DEMO_MODE = true; const owner = questionBankScope()!;
  await expect(getConversations(owner)).rejects.toThrow("Live Mode"); await expect(getMessages(owner, 4)).rejects.toThrow("Live Mode"); await expect(writeChat(owner, { kind: "direct", targetUserId: 2 })).rejects.toThrow("Live Mode");
  expect(api.get).not.toHaveBeenCalled(); expect(request).not.toHaveBeenCalled();
});
