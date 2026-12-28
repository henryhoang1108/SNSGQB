jest.unmock("@/features/chat/outbox");
jest.mock("@/features/chat/send", () => {
  class UnconfirmedMessageError extends Error {}
  return { sendChatMessage: jest.fn(), UnconfirmedMessageError, storedMessageAttempt: jest.fn(() => null), confirmMessageAttempt: jest.fn(), announceUnconfirmed: jest.fn() };
});
jest.mock("@/features/chat/queries", () => ({ invalidateChat: jest.fn() }));
jest.mock("@/features/chat/service", () => ({ chatError: () => "Không gửi được tin nhắn." }));
jest.mock("@/features/questionbank/selection.store", () => ({ questionBankScope: () => "scope" }));
import { flushOutbox, queueMessage, removeQueued, useOutbox } from "@/features/chat/outbox";
import { sendChatMessage, UnconfirmedMessageError } from "@/features/chat/send";
import { useAuthStore } from "@/store/auth.store";
import { useNetworkStore } from "@/store/network.store";

beforeEach(() => {
  useOutbox.setState({ items: [] }); jest.mocked(sendChatMessage).mockReset();
  useAuthStore.setState({ user: { userId: 7 } } as never); useNetworkStore.setState({ online: true });
});

test("messages written offline wait in order and go out once the connection is back", async () => {
  queueMessage(4, "  xin chào  "); queueMessage(4, "bạn ơi", 12); queueMessage(4, "   ");
  expect(useOutbox.getState().items.map(item => item.content)).toEqual(["xin chào", "bạn ơi"]);
  jest.mocked(sendChatMessage).mockResolvedValue({} as never);
  await flushOutbox("scope");
  expect(jest.mocked(sendChatMessage).mock.calls.map(call => call[2])).toEqual([
    { content: "xin chào", message_type: "TEXT" }, { content: "bạn ơi", message_type: "TEXT", reply_to_message_id: 12 }]);
  expect(useOutbox.getState().items).toEqual([]);
});

test("nothing is sent while offline, and a failure stays visible instead of retrying forever", async () => {
  queueMessage(4, "một"); useNetworkStore.setState({ online: false });
  await flushOutbox("scope"); expect(sendChatMessage).not.toHaveBeenCalled();
  useNetworkStore.setState({ online: true }); jest.mocked(sendChatMessage).mockRejectedValue(new Error("boom"));
  await flushOutbox("scope");
  expect(sendChatMessage).toHaveBeenCalledTimes(1); expect(useOutbox.getState().items[0]!.error).toBe("Không gửi được tin nhắn.");
  removeQueued(useOutbox.getState().items[0]!.localId); expect(useOutbox.getState().items).toEqual([]);
});

test("a message already handed to the server is not queued again (no duplicates)", async () => {
  queueMessage(4, "một"); jest.mocked(sendChatMessage).mockRejectedValue(new UnconfirmedMessageError({} as never));
  await flushOutbox("scope");
  expect(sendChatMessage).toHaveBeenCalledTimes(1); expect(useOutbox.getState().items).toEqual([]);
});

test("another account's queued messages are never sent", async () => {
  queueMessage(4, "của người khác"); useAuthStore.setState({ user: { userId: 8 } } as never);
  await flushOutbox("scope"); expect(sendChatMessage).not.toHaveBeenCalled();
});

test("an earlier unconfirmed message keeps later ones waiting instead of dropping them", async () => {
  const send = jest.requireMock<any>("@/features/chat/send");
  send.storedMessageAttempt.mockReturnValue({ conversationId: 4 }); send.confirmMessageAttempt.mockResolvedValue(null);
  try {
    queueMessage(4, "sau");
    await flushOutbox("scope");
    expect(sendChatMessage).not.toHaveBeenCalled();
    expect(useOutbox.getState().items).toMatchObject([{ content: "sau", error: expect.stringContaining("Tin trước") }]);
  } finally { send.storedMessageAttempt.mockReturnValue(null); }
});
