jest.unmock("@/offline/sync-queue");
jest.mock("@/features/social/service", () => ({ getPost: jest.fn(), writeSocial: jest.fn(), getComments: jest.fn(), getPostCollection: jest.fn(), socialError: () => "Không thực hiện được yêu cầu." }));
jest.mock("@/features/social/queries", () => ({ recordReaction: jest.fn(), recordSocialSuccess: jest.fn(), invalidateSocial: jest.fn() }));
jest.mock("@/features/profile/service", () => ({ updateMyProfile: jest.fn() }));
jest.mock("@/features/profile/hooks", () => ({ acceptProfile: jest.fn(), profileKey: () => ["profile"] }));
jest.mock("@/features/questionbank/selection.store", () => ({ questionBankScope: () => "scope" }));
import { ApiError } from "@/api/client";
import { enqueue, flushSyncQueue, useSyncQueue } from "@/offline/sync-queue";
import { getComments, getPost, getPostCollection, writeSocial } from "@/features/social/service";
import { updateMyProfile } from "@/features/profile/service";
import { useAuthStore } from "@/store/auth.store";
import { useNetworkStore } from "@/store/network.store";

const me = { user_id: 7 };
const post = { type: "POST" as const, id: 5 };
beforeEach(() => {
  useSyncQueue.setState({ items: [], running: false });
  for (const fn of [getPost, writeSocial, getComments, getPostCollection, updateMyProfile]) jest.mocked(fn).mockReset();
  useAuthStore.setState({ user: { userId: 7 } } as never); useNetworkStore.setState({ online: true });
});
const items = () => useSyncQueue.getState().items;

describe("reactions (the server toggles, so only the wanted final state is sent)", () => {
  test("only the last choice per post is kept", () => {
    enqueue({ kind: "reaction", target: post, desired: "LIKE" }); enqueue({ kind: "reaction", target: post, desired: "LOVE" });
    expect(items()).toHaveLength(1); expect(items()[0]).toMatchObject({ desired: "LOVE" });
  });
  test("nothing is sent when the server already has the wanted state", async () => {
    jest.mocked(getPost).mockResolvedValue({ my_reaction: "LIKE" } as never);
    enqueue({ kind: "reaction", target: post, desired: "LIKE" }); await flushSyncQueue("scope");
    expect(writeSocial).not.toHaveBeenCalled(); expect(items()).toEqual([]);
  });
  test("removing a reaction sends the current one once (toggle off)", async () => {
    jest.mocked(getPost).mockResolvedValue({ my_reaction: "LOVE" } as never);
    jest.mocked(writeSocial).mockResolvedValue({ kind: "reaction", data: { my_reaction: null } } as never);
    enqueue({ kind: "reaction", target: post, desired: null }); await flushSyncQueue("scope");
    expect(jest.mocked(writeSocial).mock.calls.map(c => c[1])).toEqual([{ kind: "reaction", target: post, reaction: "LOVE" }]);
    expect(items()).toEqual([]);
  });
});

describe("comments and posts are never sent twice", () => {
  test("a lost reply is checked on the server before sending again", async () => {
    jest.mocked(getComments).mockResolvedValueOnce({ items: [] } as never);
    jest.mocked(writeSocial).mockRejectedValueOnce(new ApiError("NETWORK", "lost", 0));
    enqueue({ kind: "comment", target: post, content: "Chào cả lớp" }); await flushSyncQueue("scope");
    expect(items()[0]).toMatchObject({ attempted: true, knownIds: [] });
    // The first request did reach the server.
    jest.mocked(getComments).mockResolvedValueOnce({ items: [{ comment_id: 40, content: "Chào cả lớp", author: me }] } as never);
    await flushSyncQueue("scope");
    expect(writeSocial).toHaveBeenCalledTimes(1); expect(items()).toEqual([]);
  });
  test("an older identical comment does not count as sent; it is sent once", async () => {
    jest.mocked(getComments).mockResolvedValue({ items: [{ comment_id: 9, content: "ok", author: me }] } as never);
    jest.mocked(writeSocial).mockRejectedValueOnce(new ApiError("TIMEOUT", "slow", 0)).mockResolvedValueOnce({ kind: "comment", data: {} } as never);
    enqueue({ kind: "comment", target: post, content: "ok" });
    await flushSyncQueue("scope"); await flushSyncQueue("scope");
    expect(writeSocial).toHaveBeenCalledTimes(2); expect(items()).toEqual([]);
  });
  test("a queued post found on the server after a crash is not posted again", async () => {
    useSyncQueue.setState({ items: [{ id: "p", userId: 7, createdAt: "", kind: "post", body: { content: "Bài mới", visibility: "PUBLIC" }, attempted: true, knownIds: [] }] as never });
    jest.mocked(getPostCollection).mockResolvedValue({ items: [{ post_id: 80, content: "Bài mới" }] } as never);
    await flushSyncQueue("scope");
    expect(writeSocial).not.toHaveBeenCalled(); expect(items()).toEqual([]);
  });
});

test("only the latest profile edit is sent", async () => {
  enqueue({ kind: "profile", update: { bio: "cũ" } }); enqueue({ kind: "profile", update: { bio: "mới" } });
  jest.mocked(updateMyProfile).mockResolvedValue({ user_id: 7 } as never);
  await flushSyncQueue("scope");
  expect(jest.mocked(updateMyProfile).mock.calls.map(c => c[0])).toEqual([{ bio: "mới" }]); expect(items()).toEqual([]);
});

test("a rejected item is kept with a message and the rest still go out", async () => {
  jest.mocked(getComments).mockResolvedValue({ items: [] } as never);
  jest.mocked(writeSocial).mockRejectedValueOnce(new ApiError("FORBIDDEN", "x", 403)).mockResolvedValueOnce({ kind: "comment", data: {} } as never);
  enqueue({ kind: "comment", target: post, content: "một" }); enqueue({ kind: "comment", target: post, content: "hai" });
  await flushSyncQueue("scope");
  expect(writeSocial).toHaveBeenCalledTimes(2);
  expect(items()).toHaveLength(1); expect(items()[0]).toMatchObject({ content: "một", error: "Không thực hiện được yêu cầu." });
});

test("server trouble stops the round and gives up automatic retries after five tries", async () => {
  jest.mocked(updateMyProfile).mockRejectedValue(new ApiError("SERVER", "x", 500));
  enqueue({ kind: "profile", update: { bio: "a" } });
  for (let i = 0; i < 5; i++) await flushSyncQueue("scope");
  expect(updateMyProfile).toHaveBeenCalledTimes(5); expect(items()[0]!.error).toBeTruthy();
  await flushSyncQueue("scope"); expect(updateMyProfile).toHaveBeenCalledTimes(5);
});

test("nothing is sent offline or for another account", async () => {
  enqueue({ kind: "profile", update: { bio: "a" } });
  useNetworkStore.setState({ online: false }); await flushSyncQueue("scope");
  useNetworkStore.setState({ online: true }); useAuthStore.setState({ user: { userId: 8 } } as never); await flushSyncQueue("scope");
  expect(updateMyProfile).not.toHaveBeenCalled();
});
