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
jest.mock("../src/features/relationships/service", () => ({ assertNotBlocked: jest.fn(async () => {}), hasBlockedUsers: jest.fn(async () => false) }));
import { api, ApiError, request } from "@/api/client";
import { queryClient } from "@/api/query-client";
import { nextPageCursor } from "@/api/pagination";
import { getAuthSessionVersion, useAuthStore } from "@/store/auth.store";
import { questionBankScope } from "../src/features/questionbank/selection.store";
import { canManageGroup, canRemoveMember, conversationDetailSchema, conversationsSchema, groupSchema, mergeMessages, messagesSchema, messageSchema } from "../src/features/chat/model";
import { chatError, getChatPresence, getConversations, getHiddenConversations, getGroupCandidates, getGroupInvitations, getMessages, getMembers, manageChatPin, verifyVisibleConversation, writeChat, type ExtendedChatAction } from "../src/features/chat/service";
import { useHiddenVault } from "../src/features/chat/hidden-vault";
import { chatKeys, invalidateChat, scrubDeniedConversation } from "../src/features/chat/queries";
import { chatPollInterval } from "../src/features/chat/connection.store";
import { createChatResync } from "../src/features/chat/lifecycle";
import { countUnreadMessages, rankGroupCandidates, unreadLabel, visibleInbox } from "../src/features/chat/inbox";
const user = { userId: 1, fullName: "Test", username: "test", role: "STUDENT" as const };
beforeEach(() => { jest.clearAllMocks(); useHiddenVault.setState({ owner: null, knownHidden: {}, visibleHidden: {} }); jest.mocked(getAuthSessionVersion).mockReturnValue(1); useAuthStore.setState({ user }); queryClient.clear(); jest.mocked(api.get).mockResolvedValue({}); jest.mocked(request).mockResolvedValue({}); jest.mocked(api.post).mockResolvedValue(null); });
afterAll(() => queryClient.clear());
test("conversation list DTO retains backend unread/last message and nullable metadata", async () => {
  const data = { items: [{ conversation_id: 4, type: "DIRECT", display_name: null, unread_count: 0, last_message: { message_id: 9, content: "Text", message_type: "TEXT" } }], pagination: { after: 1728200000000, has_next: true } };
  jest.mocked(api.get).mockResolvedValue(data); await expect(getConversations(questionBankScope()!, 1728100000000)).resolves.toEqual(data);
  expect(api.get).toHaveBeenCalledWith("/conversations", { limit: 20, after: 1728100000000 }, { signal: undefined });
  expect(conversationsSchema.parse({ items: [] }).items).toEqual([]);
});
test("the unread total combines visible pages without counting duplicates, hidden chats or unauthorized cache", () => {
  const data = { pages: [
    { items: [{ conversation_id: 1, unread_count: 3 }, { conversation_id: 2, unread_count: 200 }] },
    { items: [{ conversation_id: 1, unread_count: 3 }, { conversation_id: 3, unread_count: 2 }, { conversation_id: 4, unread_count: 50, hidden_at: "hidden" }, { conversation_id: 5, unread_count: 0 }] },
  ] };
  expect(countUnreadMessages(visibleInbox(data, null, { 2: true }))).toBe(5);
  expect(unreadLabel(countUnreadMessages(visibleInbox(data, null)))).toBe("99+");
  expect(countUnreadMessages(visibleInbox(data, new ApiError("AUTH_REQUIRED", "Error", 401)))).toBe(0);
});

test("suggestions prefer a verified peer even without an avatar and leave ambiguous profiles in candidate order", () => {
  const candidates = [
    { user_id: 1, full_name: "An", avatar_url: "same" },
    { user_id: 2, full_name: "An", avatar_url: "same" },
    { user_id: 3, full_name: "Bình" },
  ];
  const rows = [
    { conversation_id: 10, type: "DIRECT" as const, display_name: "An", display_avatar_url: "same", last_message: { created_at: "2026-12-02T15:00:00Z" } },
    { conversation_id: 11, type: "DIRECT" as const, display_name: "Bình", last_message: { created_at: "2026-12-02T14:00:00Z" } },
  ];
  expect(rankGroupCandidates(candidates, rows, id => id === 11 ? 3 : undefined).map(row => row.user_id)).toEqual([3, 1, 2]);
});
test("messages use messages[] and ID cursor; no fake read receipt fields", async () => {
  const raw = { conversation_id: 4, conversation_type: "DIRECT", messages: [{ message_id: 9, content: "Text", sender_id: 2, read: true, read_by: [1] }], pagination: { after: 9, has_next: true } };
  jest.mocked(api.get).mockImplementation(async path => path.endsWith("/members") ? [{ user_id: 1 }, { user_id: 2 }] : raw); const result = await getMessages(questionBankScope()!, 4, 10);
  expect(api.get).toHaveBeenCalledWith("/conversations/4/messages", { limit: 20, after: 10 }, { signal: undefined });
  expect(result.messages?.[0]).not.toHaveProperty("read"); expect(result.messages?.[0]).not.toHaveProperty("read_by");
  await expect(getMessages(questionBankScope()!, 8)).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
});
test("ordinary, hidden and deep-linked conversations use opaque cursors verbatim, with numeric fallback", async () => {
  const owner = questionBankScope()!;
  const cursor = "2026-11-19T00:00:00+07:00|42";
  const legacy = { has_next: true, after: 12345 };
  const first = { items: [], next_cursor: cursor, pagination: legacy };
  const last = { items: [{ conversation_id: 7 }], next_cursor: null, pagination: legacy };
  jest.mocked(api.get).mockResolvedValueOnce(first).mockResolvedValueOnce(last);
  await expect(verifyVisibleConversation(owner, 7)).resolves.toBe(true);
  expect(api.get).toHaveBeenLastCalledWith("/conversations", { cursor, limit: 20 }, { signal: undefined });
  jest.mocked(api.get).mockResolvedValueOnce(last);
  await getHiddenConversations(owner, cursor);
  expect(api.get).toHaveBeenLastCalledWith("/conversations/hidden", { cursor, limit: 20 }, { signal: undefined, skipRefresh: true });
  expect(nextPageCursor(first)).toBe(cursor);
  expect(nextPageCursor(first, undefined, [cursor])).toBeUndefined();
  expect(nextPageCursor(last)).toBeUndefined();
  expect(nextPageCursor({ pagination: legacy })).toBe(12345);
});
test("presence is batched by ID and omits hidden, unrequested and missing peers", async () => {
  const owner = questionBankScope()!;
  useHiddenVault.setState({ owner, knownHidden: { 9: true } });
  jest.mocked(api.get).mockResolvedValueOnce([{ conversation_id: 4, active: false, observed_at: 12345 }, { conversation_id: 99, active: true }]);
  await expect(getChatPresence(owner, [4, 4, 5, 9])).resolves.toEqual([{ conversation_id: 4, active: false, observed_at: 12345 }]);
  expect(api.get).toHaveBeenCalledWith("/conversations/presence", { conversation_ids: "4,5" }, { signal: undefined });
  await expect(getChatPresence(owner, [9])).resolves.toEqual([]);
  for (const ids of [[], [0], Array.from({ length: 101 }, (_, index) => index + 1)]) await expect(getChatPresence(owner, ids)).rejects.toThrow();
  expect(api.get).toHaveBeenCalledTimes(1);
});
test("SYSTEM entries in the inbox and history retain their place, group metadata and the viewer's read marker", async () => {
  const system = { message_id: 8, message_type: "SYSTEM", content: "An joined the group" };
  const history = { conversation_id: 4, conversation_type: "GROUP", group_name: "Study", group_avatar_url: null, hidden_at: null,
    last_read_message_id: 8, messages: [{ message_id: 10, message_type: "TEXT", content: "Hello" }, { ...system, sender_id: null }] };
  jest.mocked(api.get).mockResolvedValueOnce({ items: [{ conversation_id: 4, last_message: system }] }).mockResolvedValueOnce(history);
  await expect(getConversations(questionBankScope()!)).resolves.toMatchObject({ items: [{ last_message: system }] });
  const result = await getMessages(questionBankScope()!, 4);
  expect(result).toEqual(history);
  expect(mergeMessages([result]).map(row => row.message_id)).toEqual([10, 8]);
});
test("a new direct chat can read empty history without using the group-members endpoint", async () => {
  jest.mocked(api.get).mockResolvedValueOnce({ conversation_id: 4, conversation_type: "DIRECT", messages: [] });
  await expect(getMessages(questionBankScope()!, 4)).resolves.toMatchObject({ messages: [] });
  expect(api.get).toHaveBeenCalledTimes(1);
});
test("history merge dedupes exact IDs across REST resync/pages and preserves revocation from newest page", () => {
  const pages = [messagesSchema.parse({ messages: [{ message_id: 4, content: "New" }, { message_id: 3, revoked: true }] }), messagesSchema.parse({ messages: [{ message_id: 3, content: "Old" }, { message_id: 2 }, { content: "No ID" }] })];
  const merged = mergeMessages(pages); expect(merged.map(m => m.message_id)).toEqual([4, 3, 2]); expect(merged[1]?.revoked).toBe(true); expect(pages[1]?.messages).toHaveLength(3);
});
test("legacy FILE remains readable; unknown message types and malformed history still fail", () => {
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
  expect(api.get).toHaveBeenCalledWith("/conversations/hidden", { limit: 20 }, { signal: undefined, skipRefresh: true });
  await expect(manageChatPin(questionBankScope()!, "unlock", { pin: "" })).rejects.toThrow(); expect(api.post).not.toHaveBeenCalled();
  jest.mocked(api.post).mockRejectedValue(new ApiError("INVALID_PIN", "Invalid PIN", 400));
  await expect(manageChatPin(questionBankScope()!, "unlock", { pin: "000000" })).rejects.toMatchObject({ status: 400 });
});
test("PIN requests use exact DTO outside mutation cache and never persist credentials", async () => {
  await manageChatPin(questionBankScope()!, "set", { pin: "000000", old_pin: "111111" });
  expect(api.post).toHaveBeenCalledWith("/users/me/hidden-chat-pin", { pin: "000000", old_pin: "111111" }, { skipRefresh: true });
  jest.mocked(api.post).mockResolvedValueOnce({ expires_at: "2099-01-01T01:00:00Z" });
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
  const list = { pages: [{ items: [{ conversation_id: 4 }, { conversation_id: 5 }] }], pageParams: [undefined] };
  queryClient.setQueryData(keys[0]!, list);
  queryClient.setQueryData(keys[1]!, { pages: [{ messages: [] }], pageParams: [undefined] });
  queryClient.setQueryData(keys[2]!, []);
  queryClient.setQueryData(chatKeys.conversations("other"), list);
  await invalidateChat(owner, 4); keys.forEach(key => expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true));
  expect(queryClient.getQueryState(chatKeys.conversations("other"))?.isInvalidated).toBe(false);
  await invalidateChat(owner, 4, "left");
  expect(queryClient.getQueryData(chatKeys.messages(owner, 4))).toBeUndefined();
  expect(queryClient.getQueryData(chatKeys.members(owner, 4))).toBeUndefined();
  expect(queryClient.getQueryData(chatKeys.conversations(owner))).toMatchObject({ pages: [{ items: [{ conversation_id: 5 }] }] });
  expect(queryClient.getQueryData(chatKeys.conversations("other"))).toEqual(list);
});
test("opaque realtime hints only resync REST, are coalesced and never become a message/ACK", async () => {
  jest.useFakeTimers();
  try {
    const owner = questionBankScope()!; queryClient.setQueryData(chatKeys.conversations(owner), {}); const sync = createChatResync(owner, 250);
    const spy = jest.spyOn(queryClient, "invalidateQueries"); sync.schedule(); sync.schedule(); sync.schedule(); expect(spy).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(250); expect(spy).toHaveBeenCalledTimes(1); expect(spy).toHaveBeenCalledWith({ queryKey: chatKeys.root(owner) });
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
    sync.resume(); sync.now(); await jest.advanceTimersByTimeAsync(0); expect(spy).toHaveBeenCalledTimes(2); sync.dispose();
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
test("network errors never create chat data and an invalidated session cannot continue", async () => {
  const owner = questionBankScope()!;
  jest.mocked(api.get).mockRejectedValue(new ApiError("NETWORK", "Offline", 0));
  await expect(getConversations(owner)).rejects.toMatchObject({ code: "NETWORK" });
  jest.clearAllMocks(); useAuthStore.setState({ user: null });
  await expect(getConversations(owner)).rejects.toMatchObject({ code: "SESSION_CHANGED" });
  await expect(getMessages(owner, 4)).rejects.toMatchObject({ code: "SESSION_CHANGED" });
  await expect(writeChat(owner, { kind: "direct", targetUserId: 2 })).rejects.toMatchObject({ code: "SESSION_CHANGED" });
  expect(api.get).not.toHaveBeenCalled(); expect(request).not.toHaveBeenCalled();
});

test("group candidates query uses the group ID only when adding and preserves backend relationship flags", async () => {
  const owner = questionBankScope()!;
  const candidate = { user_id: 42, full_name: "An", avatar_url: null, friend: false, following: true, follower: false };
  jest.mocked(api.get).mockResolvedValueOnce({ items: [candidate], pagination: { after: 42, has_next: true } }).mockResolvedValueOnce([candidate]);
  await expect(getGroupCandidates(owner, " An ")).resolves.toMatchObject({ items: [candidate], pagination: { after: 42 } });
  expect(api.get).toHaveBeenLastCalledWith("/conversations/group/candidates", { after: 0, search: "An", limit: 20 }, { signal: undefined });
  await expect(getGroupCandidates(owner, "", 7, 42)).resolves.toMatchObject({ items: [candidate] });
  expect(api.get).toHaveBeenLastCalledWith("/conversations/group/candidates", { conversation_id: 7, after: 42, search: "", limit: 20 }, { signal: undefined });
});

test("group invitations use invitation IDs for writes and only the returned conversation ID for navigation", async () => {
  const owner = questionBankScope()!;
  const item = { invitation_id: 17, group_name: "Study group", inviter_name: "An", expires_at: "2099-01-01T00:00:00Z" };
  jest.mocked(api.get).mockResolvedValueOnce({ items: [item], pagination: { after: 17, has_next: true } }).mockResolvedValueOnce([]);
  await expect(getGroupInvitations(owner)).resolves.toEqual({ items: [item], pagination: { after: 17, has_next: true } });
  await expect(getGroupInvitations(owner, 17)).resolves.toMatchObject({ items: [] });
  expect(api.get).toHaveBeenLastCalledWith("/conversations/group/invitations", { after: 17, limit: 20 }, { signal: undefined });
  jest.mocked(request).mockResolvedValueOnce(42).mockResolvedValueOnce(null).mockResolvedValueOnce({ invitation_id: 17 }).mockResolvedValueOnce({ conversation_id: 42 });
  await expect(writeChat(owner, { kind: "acceptInvitation", invitationId: 17 })).resolves.toMatchObject({ data: { conversation_id: 42 } });
  expect(request).toHaveBeenLastCalledWith("/conversations/group/invitations/17/accept", { method: "POST", body: undefined, skipRefresh: true });
  await writeChat(owner, { kind: "declineInvitation", invitationId: 19 });
  expect(request).toHaveBeenLastCalledWith("/conversations/group/invitations/19", { method: "DELETE", body: undefined, skipRefresh: true });
  await expect(writeChat(owner, { kind: "acceptInvitation", invitationId: 17 })).rejects.toMatchObject({ code: "UNCERTAIN" });
  await expect(writeChat(owner, { kind: "acceptInvitation", invitationId: 17 })).resolves.toMatchObject({ data: { conversation_id: 42 } });
});

test("group avatar can be saved by itself and leaving as chief sends the selected successor", async () => {
  const owner = questionBankScope()!;
  const avatarUrl = "https://cdn.example.invalid/group.png";
  await writeChat(owner, { kind: "rename", conversationId: 4, avatarUrl });
  expect(request).toHaveBeenLastCalledWith("/conversations/4", { method: "PUT", body: { avatar_url: avatarUrl }, skipRefresh: true });
  await writeChat(owner, { kind: "leave", conversationId: 4, newChiefId: 7 });
  expect(request).toHaveBeenLastCalledWith("/conversations/4/leave", { method: "POST", body: { new_chief_id: 7 }, skipRefresh: true });
  await expect(writeChat(owner, { kind: "leave", conversationId: 4, newChiefId: 1 })).rejects.toThrow("kế nhiệm");
});

test("adding members keeps direct, invitation and failure results without guessing per-recipient outcomes", async () => {
  const data = { added_members: [{ user_id: 2 }], invited_member_count: 1, failed_members: [{ user_id: 4, reason: "Already invited" }] };
  jest.mocked(request).mockResolvedValueOnce(data);
  await expect(writeChat(questionBankScope()!, { kind: "add", conversationId: 4, userIds: [2, 3, 4] })).resolves.toEqual({ kind: "add", data });
});

test("REST denial scrubs the room, candidate/member data, previews and pending content for the current session only", () => {
  const owner = questionBankScope()!;
  const room = chatKeys.messages(owner, 4);
  const vault = chatKeys.vaultRoom(owner, 4, 1);
  const pending = ["chat-pending-message", owner, 4];
  const related = [room, vault, pending, chatKeys.members(owner, 4), chatKeys.candidates(owner, 4, ""), chatKeys.roomAccess(owner, 4)];
  for (const key of related) queryClient.setQueryData(key, { private: true });
  const list = { pages: [{ items: [{ conversation_id: 4 }, { conversation_id: 5 }] }], pageParams: [undefined] };
  queryClient.setQueryData(chatKeys.conversations(owner), list);
  queryClient.setQueryData([...chatKeys.hidden(owner), 1], list);
  queryClient.setQueryData(chatKeys.messages("different", 4), { untouched: true });
  const signal = new AbortController();
  const deny = new ApiError("FORBIDDEN", "Access denied", 403);
  scrubDeniedConversation(owner, 4, room, new ApiError("HIDDEN_CHAT_LOCKED", "Locked", 403), signal.signal);
  expect(queryClient.getQueryData(room)).toEqual({ private: true });
  scrubDeniedConversation(owner, 4, room, deny, signal.signal);
  for (const key of related) expect(queryClient.getQueryData(key)).toBeUndefined();
  expect(queryClient.getQueryState(chatKeys.roomAccess(owner, 4))?.error).toBe(deny);
  for (const key of [chatKeys.conversations(owner), [...chatKeys.hidden(owner), 1]]) {
    expect(queryClient.getQueryData(key)).toMatchObject({ pages: [{ items: [{ conversation_id: 5 }] }] });
  }
  expect(queryClient.getQueryData(chatKeys.messages("different", 4))).toEqual({ untouched: true });
});

test("accepting a new invitation clears previous membership denials only for the joined group", async () => {
  const owner = questionBankScope()!;
  const deny = new ApiError("GROUP_MEMBER_REMOVED", "Removed", 403);
  for (const id of [4, 5]) {
    const members = chatKeys.members(owner, id);
    queryClient.setQueryData(members, [{ user_id: 1 }]);
    scrubDeniedConversation(owner, id, members, deny, new AbortController().signal);
  }
  await invalidateChat(owner, 4, "joined");
  expect(queryClient.getQueryState(chatKeys.members(owner, 4))?.error).toBeNull();
  expect(queryClient.getQueryData(chatKeys.members(owner, 4))).toBeUndefined();
  expect(queryClient.getQueryState(chatKeys.members(owner, 5))?.error).toBe(deny);
});

test("reconnect cancels active pre-reconnect REST snapshots before refetching", async () => {
  const owner = questionBankScope()!;
  const cancel = jest.spyOn(queryClient, "cancelQueries");
  const invalidate = jest.spyOn(queryClient, "invalidateQueries");
  const sync = createChatResync(owner);
  try {
    sync.now();
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(cancel).toHaveBeenCalledWith({ queryKey: chatKeys.root(owner), type: "active" });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: chatKeys.root(owner) });
    expect(cancel.mock.invocationCallOrder[0]).toBeLessThan(invalidate.mock.invocationCallOrder[0]!);
  } finally { sync.dispose(); cancel.mockRestore(); invalidate.mockRestore(); }
});
