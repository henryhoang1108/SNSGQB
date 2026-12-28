jest.mock("react", () => {
  const cells: any[] = []; let cursor = 0;
  function cell(initial: any) { const index = cursor++; if (!(index in cells)) cells[index] = typeof initial === "function" ? initial() : initial; return index; }
  return { begin: () => { cursor = 0; }, reset: () => { cursor = 0; cells.length = 0; }, useEffect: jest.fn(),
    useRef: (initial: any) => cells[cell({ current: initial })],
    useState: (initial: any) => { const index = cell(initial); return [cells[index], (value: any) => { cells[index] = typeof value === "function" ? value(cells[index]) : value; }]; } };
});
jest.mock("@/store/auth.store", () => ({ useAuthStore: { subscribe: jest.fn(() => jest.fn()) } }));
jest.mock("@/api/query-client", () => ({ queryClient: { setQueryData: jest.fn() } }));
jest.mock("../src/features/questionbank/selection.store", () => ({ questionBankScope: jest.fn(() => "owner") }));
jest.mock("../src/features/chat/queries", () => ({ invalidateChat: jest.fn() }));
jest.mock("../src/features/chat/service", () => ({ chatError: (error: Error) => error.message }));
jest.mock("../src/features/chat/attachments", () => ({ MAX_CHAT_ATTACHMENTS: 10, pickChatAttachments: jest.fn() }));
jest.mock("../src/features/chat/send", () => ({ storedMessageAttempt: jest.fn(() => null), sendChatMessage: jest.fn(), confirmMessageAttempt: jest.fn(),
  UnconfirmedMessageError: class extends Error { attempt: unknown; constructor(value: unknown) { super("Unconfirmed"); this.attempt = value; } } }));
import { useEffect } from "react";
import { useAuthStore } from "@/store/auth.store";
import { questionBankScope } from "../src/features/questionbank/selection.store";
import { useRoomComposer } from "../src/features/chat/useRoomComposer";
import { pickChatAttachments } from "../src/features/chat/attachments";
import { sendChatMessage, confirmMessageAttempt, storedMessageAttempt, UnconfirmedMessageError } from "../src/features/chat/send";
import { invalidateChat } from "../src/features/chat/queries";
const hooks = jest.requireMock<{ begin: () => void; reset: () => void }>("react");
const image = { kind: "IMAGE" as const, url: "https://example.invalid/a.jpg", name: "a.jpg", size: 5 };
const attempt = { owner: "owner", conversationId: 4, senderId: 1, content: "Draft", afterId: 9, messageType: "IMAGE" as const, mediaUrls: [image.url], replyToMessageId: 8 };
function render(active = true) { hooks.begin(); return useRoomComposer("owner", 4, active); }
beforeEach(() => { hooks.reset(); jest.resetAllMocks(); jest.mocked(questionBankScope).mockReturnValue("owner"); jest.mocked(pickChatAttachments).mockResolvedValue([]); });
test("media upload locks send, appends verified batch, preserves draft/reply and supports removal", async () => {
  render().change("Draft"); render().reply(8);
  let finish!: (value: any) => void; jest.mocked(pickChatAttachments).mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  const picking = render().attach("IMAGE"); expect(render().uploading).toBe(true); await render().send(); expect(sendChatMessage).not.toHaveBeenCalled();
  finish([image]); await picking; expect(render()).toMatchObject({ draft: "Draft", replyId: 8, attachments: [image], busy: false });
  await render().attach("VIDEO"); expect(pickChatAttachments).toHaveBeenCalledTimes(1); expect(render().error).toContain("riêng");
  render().remove(0); expect(render().attachments).toEqual([]);
});
test("image/reply sends once, clears only after persisted confirmation and invalidates correct room", async () => {
  jest.mocked(pickChatAttachments).mockResolvedValue([image]); await render().attach("IMAGE"); render().change("Caption"); render().reply(8);
  let finish!: (value: any) => void; jest.mocked(sendChatMessage).mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  const sending = render().send(); await render().send(); expect(sendChatMessage).toHaveBeenCalledTimes(1); expect(render().attachments).toEqual([image]);
  expect(sendChatMessage).toHaveBeenCalledWith("owner", 4, { content: "Caption", message_type: "IMAGE", media_urls: [image.url], reply_to_message_id: 8 }, expect.any(AbortSignal), expect.any(Function));
  finish({ message_id: 10 }); await sending; expect(render()).toMatchObject({ draft: "", attachments: [], replyId: null, confirmed: true }); expect(invalidateChat).toHaveBeenCalledWith("owner", 4);
});
test("uncertain send restores across room mount, cannot resend, and checks using only REST", async () => {
  jest.mocked(storedMessageAttempt).mockReturnValue(attempt);
  expect(render()).toMatchObject({ draft: "Draft", uncertain: true, replyId: 8, attachments: [expect.objectContaining({ url: image.url })] });
  render().change("Different"); render().remove(0); await render().send(); expect(sendChatMessage).not.toHaveBeenCalled(); expect(render().draft).toBe("Draft");
  jest.mocked(confirmMessageAttempt).mockResolvedValue({ message_id: 10 }); await render().check(); expect(render()).toMatchObject({ uncertain: false, attachments: [], draft: "" }); expect(sendChatMessage).not.toHaveBeenCalled();
});
test("errors preserve content/media; background aborts; late account response cannot update UI/cache", async () => {
  render().change("Draft"); jest.mocked(sendChatMessage).mockRejectedValueOnce(new UnconfirmedMessageError(attempt));
  await render().send(); expect(render()).toMatchObject({ draft: "Draft", uncertain: true });
  hooks.reset(); jest.mocked(storedMessageAttempt).mockReturnValue(null); jest.clearAllMocks();
  let finish!: (value: any) => void; jest.mocked(pickChatAttachments).mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  const picking = render().attach("IMAGE"); const signal = jest.mocked(pickChatAttachments).mock.calls[0]![4]!;
  render(false); const effects = jest.mocked(useEffect).mock.calls; effects.at(-2)![0](); expect(signal.aborted).toBe(true);
  jest.mocked(questionBankScope).mockReturnValue("other"); finish([image]); await picking;
  expect(render().attachments).toEqual([]); expect(invalidateChat).not.toHaveBeenCalled();
});
test("logout subscriber aborts upload without accepting late private data", async () => {
  let finish!: (value: any) => void; jest.mocked(pickChatAttachments).mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  const picking = render().attach("IMAGE"); jest.mocked(useEffect).mock.calls[1]![0]();
  jest.mocked(questionBankScope).mockReturnValue("other"); jest.mocked(useAuthStore.subscribe).mock.calls[0]![0]({} as any, {} as any);
  expect(jest.mocked(pickChatAttachments).mock.calls[0]![4]!.aborted).toBe(true); finish([image]); await picking; expect(render().attachments).toEqual([]);
});

test("failed GIF upload prevents sending the draft until the user discards the failed attachment", async () => {
  render().change("Draft");
  jest.mocked(pickChatAttachments).mockRejectedValueOnce(new Error("Upload failed"));
  await render().attach("GIF");
  expect(render()).toMatchObject({ draft: "Draft", uploadFailed: true, error: "Upload failed", confirmed: false });
  await render().send();
  expect(sendChatMessage).not.toHaveBeenCalled();
  render().discardFailedUpload();
  await render().send();
  expect(sendChatMessage).toHaveBeenCalledTimes(1);
});

test("gallery attach narrows to existing image/video kind and rejects when a GIF is already attached", async () => {
  jest.mocked(pickChatAttachments).mockResolvedValueOnce([image]);
  await render().attach("MEDIA");
  expect(pickChatAttachments).toHaveBeenLastCalledWith("owner", 4, "MEDIA", 10, expect.any(AbortSignal), expect.any(Object));
  jest.mocked(pickChatAttachments).mockResolvedValueOnce([{ ...image, name: "b.jpg", url: "https://example.invalid/b.jpg" }]);
  await render().attach("MEDIA");
  expect(pickChatAttachments).toHaveBeenLastCalledWith("owner", 4, "IMAGE", 9, expect.any(AbortSignal), expect.any(Object));
  render().remove(0); render().remove(0);
  jest.mocked(pickChatAttachments).mockResolvedValueOnce([{ kind: "GIF", url: "https://example.invalid/g.gif", name: "g.gif", size: 5 }]);
  await render().attach("GIF");
  await render().attach("MEDIA");
  expect(render().error).toContain("riêng");
});
