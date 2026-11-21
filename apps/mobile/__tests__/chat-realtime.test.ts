jest.mock("@/store/auth.store", () => ({ useAuthStore: { getState: () => ({ user: { userId: 1 } }) } }));
jest.mock("../src/features/chat/service", () => ({ assertChatOwner: jest.fn(), getMessages: jest.fn() }));
jest.mock("../src/features/chat/realtime.adapter", () => ({ chatRealtimeAdapter: { sendText: jest.fn(), sendMessage: jest.fn(), sendTyping: jest.fn(), sendRead: jest.fn() } }));
import { queryClient } from "@/api/query-client";
import { getMessages, assertChatOwner } from "../src/features/chat/service";
import { chatRealtimeAdapter as socket } from "../src/features/chat/realtime.adapter";
import { sendChatMessage, storedMessageAttempt, confirmMessageAttempt, UnconfirmedMessageError, outgoingMessageSchema } from "../src/features/chat/send";
import { createChatActivity } from "../src/features/chat/activity";
import { mergeMessages, type Message } from "../src/features/chat/model";
import { applyConversationDeletion, applyMessageDeletion, keepMessageRevocations, type MessagePages, type ConversationPages } from "../src/features/chat/message-cache";
const page = (messages: Message[] = []) => ({ conversation_id: 4, conversation_type: "GROUP" as const, messages, pagination: { has_next: false } });
const original = { message_id: 9, sender_id: 2, content: "Original", message_type: "TEXT" as const };
beforeEach(() => { jest.resetAllMocks(); queryClient.clear(); jest.mocked(getMessages).mockResolvedValue(page()); });
afterEach(() => { queryClient.clear(); jest.useRealTimers(); });

test.each(["IMAGE", "VIDEO", "GIF"] as const)("%s is only confirmed by a unique persisted record including media and reply", async message_type => {
  const urls = ["https://example.invalid/a", "https://example.invalid/b"];
  const persisted: Message = { message_id: 10, sender_id: 1, content: "", message_type, media_urls: urls, reply_to_message: { message_id: 9, content_preview: "Original" } };
  jest.mocked(getMessages).mockResolvedValueOnce(page([original])).mockResolvedValueOnce(page([persisted, original]));
  await expect(sendChatMessage("owner", 4, { content: "", message_type, media_urls: urls, reply_to_message_id: 9 })).resolves.toEqual(persisted);
  expect(socket.sendMessage).toHaveBeenCalledTimes(1);
  expect(socket.sendMessage).toHaveBeenCalledWith({ conversation_id: 4, content: "", message_type, media_urls: urls, reply_to_message_id: 9 });
  expect(storedMessageAttempt("owner", 4)).toBeNull();
});
test("reply verifies target on older REST pages without inventing an endpoint", async () => {
  jest.mocked(getMessages).mockResolvedValueOnce({ ...page([{ message_id: 11 }]), pagination: { has_next: true, after: 11 } })
    .mockResolvedValueOnce(page([original])).mockResolvedValueOnce(page([{ message_id: 12, sender_id: 1, message_type: "TEXT", content: "Reply", reply_to_message: { message_id: 9 } }]));
  await sendChatMessage("owner", 4, { content: "Reply", message_type: "TEXT", reply_to_message_id: 9 });
  expect(getMessages).toHaveBeenNthCalledWith(2, "owner", 4, 11, undefined);
});
test.each([{ messages: [] }, { messages: [{ ...original, revoked: true }] }])("missing or revoked reply is rejected before publish", async ({ messages }) => {
  jest.mocked(getMessages).mockResolvedValue(page(messages));
  await expect(sendChatMessage("owner", 4, { content: "Reply", message_type: "TEXT", reply_to_message_id: 9 })).rejects.toThrow();
  expect(socket.sendMessage).not.toHaveBeenCalled();
});
test("uncertain send survives navigation, cannot republish, and rechecks without sending", async () => {
  jest.useFakeTimers();
  const input = { content: "Video", message_type: "VIDEO" as const, media_urls: ["https://example.invalid/a.mp4"] };
  const sending = sendChatMessage("owner", 4, input); const check = expect(sending).rejects.toBeInstanceOf(UnconfirmedMessageError);
  await jest.runAllTimersAsync(); await check;
  const attempt = storedMessageAttempt("owner", 4)!; expect(attempt.messageType).toBe("VIDEO");
  await expect(sendChatMessage("owner", 4, input)).rejects.toBeInstanceOf(UnconfirmedMessageError); expect(socket.sendMessage).toHaveBeenCalledTimes(1);
  jest.mocked(getMessages).mockResolvedValue(page([{ message_id: 1, sender_id: 1, ...input }]));
  await expect(confirmMessageAttempt(attempt)).resolves.toMatchObject({ message_id: 1 });
  expect(storedMessageAttempt("owner", 4)).toBeNull(); expect(socket.sendMessage).toHaveBeenCalledTimes(1);
});
test("wrong attachments/reply and ambiguous identical messages are never success", async () => {
  const attempt = { owner: "owner", conversationId: 4, senderId: 1, content: "", afterId: 9, messageType: "IMAGE" as const, mediaUrls: ["https://example.invalid/a"], replyToMessageId: 9 };
  const matching = { message_id: 10, sender_id: 1, content: "", message_type: "IMAGE" as const, media_urls: attempt.mediaUrls, reply_to_message: { message_id: 9 } };
  for (const messages of [[{ ...matching, media_urls: ["https://example.invalid/other"] }], [{ ...matching, reply_to_message: null }], [matching, { ...matching, message_id: 11 }]]) {
    jest.mocked(getMessages).mockResolvedValue(page(messages)); expect(await confirmMessageAttempt(attempt)).toBeNull();
  }
});
test("preflight network, abort, disconnected socket and session failures never fake a delivery", async () => {
  jest.mocked(getMessages).mockRejectedValueOnce(new Error("Offline"));
  await expect(sendChatMessage("owner", 4, { content: "Hi", message_type: "TEXT" })).rejects.toThrow("Offline");
  const abort = new AbortController(); abort.abort();
  await expect(sendChatMessage("owner", 4, { content: "Hi", message_type: "TEXT" }, abort.signal)).rejects.toThrow();
  expect(socket.sendText).not.toHaveBeenCalled();
  jest.mocked(socket.sendText).mockImplementationOnce(() => { throw new Error("Disconnected"); });
  await expect(sendChatMessage("owner", 4, { content: "Hi", message_type: "TEXT" })).rejects.toThrow("Disconnected");
  expect(storedMessageAttempt("owner", 4)).toBeNull();
  jest.mocked(assertChatOwner).mockImplementation(() => { throw new Error("Session changed"); });
  await expect(sendChatMessage("owner", 4, { content: "Hi", message_type: "TEXT" })).rejects.toThrow("Session changed");
});
test("outgoing validation disallows insecure media, empty image and mixed TEXT media", () => {
  for (const input of [{ content: "", message_type: "IMAGE" }, { content: "", message_type: "FILE", media_urls: ["https://example.invalid/file"] },
    { content: "Text", message_type: "TEXT", media_urls: ["https://example.invalid/file"] }]) expect(outgoingMessageSchema.safeParse(input).success).toBe(false);
});
test("typing is throttled, stops on idle and does not queue while inactive", async () => {
  jest.useFakeTimers(); let active = true; const activity = createChatActivity("owner", 4, () => active);
  activity.typing(true); activity.typing(true); expect(socket.sendTyping).toHaveBeenCalledTimes(1);
  await jest.advanceTimersByTimeAsync(3000); activity.typing(true); expect(socket.sendTyping).toHaveBeenCalledTimes(2);
  await jest.advanceTimersByTimeAsync(4000); expect(socket.sendTyping).toHaveBeenLastCalledWith({ conversation_id: 4, typing: false });
  active = false; activity.typing(true); activity.read(10); expect(socket.sendRead).not.toHaveBeenCalled();
  activity.dispose(); await jest.runAllTimersAsync(); expect(socket.sendTyping).toHaveBeenCalledTimes(3);
});
test("read only advances valid cursors; reconnect allows resync; failures do not claim receipt", () => {
  const activity = createChatActivity("owner", 4, () => true);
  activity.read(9); activity.read(9); activity.read(8); activity.read(-1); expect(socket.sendRead).toHaveBeenCalledTimes(1);
  activity.resetConnection(); jest.mocked(socket.sendRead).mockImplementationOnce(() => { throw new Error("Offline"); });
  activity.read(9); expect(socket.sendRead).toHaveBeenCalledTimes(1);
  activity.read(10); activity.read(10); expect(socket.sendRead).toHaveBeenCalledTimes(3);
  activity.dispose(); activity.read(10); expect(socket.sendRead).toHaveBeenCalledTimes(3);
});
test("REST pages dedupe IDs, revocation wins, and quoted originals disappear", () => {
  const quote = { message_id: 10, reply_to_message: { message_id: 9, content_preview: "Private" } };
  const result = mergeMessages([page([original, quote]), page([{ ...original, revoked: true, media_urls: ["https://example.invalid/private"] }])]);
  expect(result).toHaveLength(2); expect(result[1]).toMatchObject({ revoked: true, content: null, media_urls: [] });
  expect(result[0]?.reply_to_message).toMatchObject({ unavailable: true, content_preview: null });
});
test("successful ME/EVERYONE deletion scrubs all pages and quotes immutably", () => {
  const data: MessagePages = { pages: [page([original]), page([{ message_id: 10, reply_to_message: { message_id: 9, content_preview: "Private" } }])], pageParams: [undefined, 9] };
  const deleted = applyMessageDeletion(data, 9, "ME")!; expect(deleted.pages[0]?.messages).toEqual([]);
  expect(deleted.pages[1]?.messages?.[0]?.reply_to_message).toMatchObject({ unavailable: true, content_preview: null });
  expect(data.pages[0]?.messages?.[0]?.content).toBe("Original");
  const revoked = applyMessageDeletion(data, 9, "EVERYONE")!;
  expect(revoked.pages[0]?.messages?.[0]).toMatchObject({ revoked: true, content: null, media_urls: [] });
});
test("revoke/hide also removes last-message content from normal and hidden list cache", () => {
  const data: ConversationPages = { pages: [{ items: [{ conversation_id: 4, last_message: { message_id: 9, content: "Private" } }, { conversation_id: 5, last_message: { message_id: 9, content: "Other room" } }] }], pageParams: [undefined] };
  expect(applyConversationDeletion(data, 4, 9, "EVERYONE")?.pages[0]?.items?.[0]?.last_message).toMatchObject({ revoked: true, content: null });
  expect(applyConversationDeletion(data, 4, 9, "ME")?.pages[0]?.items?.[0]?.last_message).toBeNull();
  expect(data.pages[0]?.items?.[0]?.last_message?.content).toBe("Private");
  expect(applyConversationDeletion(data, 4, 9, "ME")?.pages[0]?.items?.[1]?.last_message?.content).toBe("Other room");
});

test("access revoked during the REST preflight prevents publishing a video reply", async () => {
  let allowed = true;
  jest.mocked(getMessages).mockImplementationOnce(async () => {
    allowed = false;
    return page([original]);
  });
  await expect(sendChatMessage("owner", 4, { content: "", message_type: "VIDEO",
    media_urls: ["https://example.invalid/a.mp4"], reply_to_message_id: 9 }, undefined, () => allowed)).rejects.toThrow();
  expect(socket.sendMessage).not.toHaveBeenCalled();
  expect(storedMessageAttempt("owner", 4)).toBeNull();
});

test("a late REST snapshot cannot restore revoked content or its reply preview", () => {
  const current = { pages: [page([{ ...original, revoked: true }])], pageParams: [undefined] };
  const quote = { message_id: 10, reply_to_message: { message_id: 9, content_preview: "old preview" } };
  const incoming = { pages: [page([original, quote])], pageParams: [undefined] };
  const rows = mergeMessages(keepMessageRevocations(current, incoming).pages);
  expect(rows[0]?.reply_to_message).toMatchObject({ unavailable: true, content_preview: null });
  expect(rows[1]).toMatchObject({ revoked: true, content: null, media_urls: [] });
});
test("leaving the room sends typing false while the socket and permission are still valid", () => {
  let focused = true;
  const activity = createChatActivity("owner", 4, () => focused, () => true);
  activity.typing(true);
  focused = false;
  activity.dispose();
  expect(socket.sendTyping).toHaveBeenLastCalledWith({ conversation_id: 4, typing: false });
});
