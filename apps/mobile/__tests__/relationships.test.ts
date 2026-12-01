jest.mock("@/api/client", () => {
  class ApiError extends Error {
    code: string; status: number;
    constructor(code: string, message: string, status: number) { super(message); this.code = code; this.status = status; }
  }
  return { ApiError, api: { get: jest.fn() }, request: jest.fn() };
});
jest.mock("@/store/auth.store", () => {
  const { create } = jest.requireActual<typeof import("zustand")>("zustand");
  return { getAuthSessionVersion: jest.fn(() => 1), useAuthStore: create(() => ({ user: null, hydrated: true })) };
});
jest.mock("@/store/network.store", () => ({ OfflineError: class OfflineError extends Error { }, useNetworkStore: Object.assign(jest.fn(() => true), { getState: () => ({ online: true }) }) }));
import { QueryObserver } from "@tanstack/react-query";
import { api, ApiError, request } from "@/api/client";
import { queryClient } from "@/api/query-client";
import { getAuthSessionVersion, useAuthStore } from "@/store/auth.store";
import { questionBankScope } from "../src/features/questionbank/selection.store";
import { publicUserSchema, searchPage, friendsPage, sentPage, receivedPage, followingPage, followersPage, blockedPage, profileActions, type RelationAction, type RelationList } from "../src/features/relationships/model";
import { relationRows } from "../src/features/relationships/list.model";
import { getPublicUser, getRelationList, getRelationshipStats, listPaths, mapRelationAction, mutateRelationship, searchUsers, relationshipError } from "../src/features/relationships/service";
import { invalidateRelationships, relationKeys, nextRelationPage } from "../src/features/relationships/queries";
import { nextCursor } from "../src/features/social/model";
const viewer = { userId: 1, fullName: "Test", username: "test", role: "STUDENT" as const };
const person = () => ({ user_id: 2, full_name: "Person", avatar_url: null });
const profile = () => ({ ...person(), role: "STUDENT" as const, relationships: { is_friend: false, is_followed: false, is_following: true, friend_request_status: "NONE" as const } });
beforeEach(() => { jest.clearAllMocks(); jest.mocked(getAuthSessionVersion).mockReturnValue(1); useAuthStore.setState({ user: viewer }); queryClient.clear(); jest.mocked(api.get).mockResolvedValue(profile()); jest.mocked(request).mockResolvedValue({}); });
afterAll(() => queryClient.clear());
test("search whitelists public user fields and discards email/private extras", async () => {
  jest.mocked(api.get).mockResolvedValue({ items: [{ type: "USER", user: { ...person(), email: "private@example.invalid", date_of_birth: "2000-01-01", major: "CS" } }], pagination: { after: 10, has_next: true }, total_hits: 20 });
  const result = await searchUsers(questionBankScope()!, "  Test  ", 0);
  expect(api.get).toHaveBeenCalledWith("/search", { query: "Test", type: "USER", limit: 10, after: 0 }, { signal: undefined });
  expect(result.items?.[0]?.user).toMatchObject({ user_id: 2, major: "CS" }); expect(result.items?.[0]?.user).not.toHaveProperty("email"); expect(result.items?.[0]?.user).not.toHaveProperty("date_of_birth");
  expect(nextCursor(result, 0)).toBe(10); expect(nextCursor(result, 10)).toBeUndefined();
});
test("search blank query never calls API; empty result stays empty", async () => {
  await expect(searchUsers(questionBankScope()!, " ")).rejects.toThrow("từ khóa"); expect(api.get).not.toHaveBeenCalled();
  jest.mocked(api.get).mockResolvedValue({ items: [], total_hits: 0, pagination: { has_next: false } }); await expect(searchUsers(questionBankScope()!, "Nobody")).resolves.toMatchObject({ items: [], total_hits: 0 });
});
test("public profile uses exact ID, nullable relationship and never exposes private fields", async () => {
  jest.mocked(api.get).mockResolvedValue({ ...profile(), email: "private@example.invalid", date_of_birth: "2000-01-01" });
  const result = await getPublicUser(questionBankScope()!, 2); expect(result).not.toHaveProperty("email"); expect(result).not.toHaveProperty("date_of_birth");
  expect(api.get).toHaveBeenCalledWith("/users/2", undefined, { signal: undefined });
  await expect(getPublicUser(questionBankScope()!, 3)).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
  expect(publicUserSchema.parse({ relationships: null }).relationships).toBeNull();
});
test("profile follower direction uses is_followed for outgoing follow, never is_following", () => {
  expect(profileActions(profile(), viewer)).toEqual(["request", "follow", "block"]);
  expect(profileActions({ ...profile(), relationships: { ...profile().relationships, is_followed: true, is_following: false } }, viewer)).toEqual(["request", "unfollow", "block"]);
});
test("PENDING never guesses invitation direction; follows do not imply friends", () => {
  expect(profileActions({ ...profile(), relationships: { is_friend: false, is_followed: true, friend_request_status: "PENDING" } }, viewer)).toEqual(["unfollow", "block"]);
  expect(profileActions({ ...profile(), relationships: { is_friend: true } }, viewer)).toEqual(["unfriend", "block"]);
  expect(profileActions({ ...profile(), relationships: null }, viewer)).toEqual(["block"]);
});
test("self and different role cannot expose friend-request controls", () => {
  expect(profileActions({ ...profile(), user_id: viewer.userId }, viewer)).toEqual([]);
  expect(profileActions({ ...profile(), role: "LECTURER" }, viewer)).toEqual(["follow", "block"]);
});
test.each(Object.keys(listPaths) as RelationList[])("%s list uses correct endpoint, timestamp cursor and schema", async kind => {
  jest.mocked(api.get).mockResolvedValue({ items: [], pagination: { after: 1728200000000, has_next: true } });
  const result = await getRelationList(questionBankScope()!, kind, 1728100000000);
  expect(result.kind).toBe(kind); expect(api.get).toHaveBeenCalledWith(listPaths[kind], { limit: 20, after: 1728100000000 }, { signal: undefined });
  expect(nextCursor(result.data, 1728100000000)).toBe(1728200000000);
});
test("sent/received mapping uses receiver/requester IDs and only permits pending controls", () => {
  const sent = relationRows([{ kind: "sent", data: sentPage.parse({ items: [{ receiver: person(), status: "PENDING" }, { receiver: { user_id: 3 }, status: "ACCEPTED" }] }) }]);
  expect(sent[0]).toMatchObject({ person: { user_id: 2 }, actions: ["cancel"] }); expect(sent[1]?.actions).toEqual([]);
  const received = relationRows([{ kind: "received", data: receivedPage.parse({ items: [{ requester: person(), status: "PENDING" }] }) }]);
  expect(received[0]).toMatchObject({ person: { user_id: 2 }, actions: ["accept", "decline"] });
});
test("friend/follow/block lists map exact meaning without inferred friendship", () => {
  expect(relationRows([{ kind: "friends", data: friendsPage.parse({ items: [person()] }) }])[0]?.actions).toEqual(["unfriend"]);
  expect(relationRows([{ kind: "following", data: followingPage.parse({ items: [{ ...person(), friend: false }] }) }])[0]).toMatchObject({ actions: ["unfollow"], subtitle: "Đang theo dõi" });
  const rows = relationRows([{ kind: "followers", data: followersPage.parse({ items: [{ ...person(), following_back: false }, { user_id: 3, following_back: true }, { user_id: 4 }] }) }]);
  expect(rows.map(row => row.actions)).toEqual([["follow"], ["unfollow"], []]);
  expect(relationRows([{ kind: "blocked", data: blockedPage.parse({ items: [person()] }) }])[0]?.actions).toEqual(["unblock"]);
});

test("relationship presentation translates backend enums and formats dates without changing allowed actions", () => {
  const rows = relationRows([{ kind: "sent", data: sentPage.parse({ items: [{ receiver: person(), status: "PENDING", created_at: "2026-11-13" }] }) }]);
  expect(rows[0]).toMatchObject({ subtitle: "Đang chờ phản hồi", details: ["13/11/2026"], actions: ["cancel"] });
  const following = relationRows([{ kind: "following", data: followingPage.parse({ items: [{ ...person(), role: "STUDENT", followed_at: "invalid" }] }) }]);
  expect(following[0]?.details).toEqual(["Sinh viên"]); expect(following[0]?.actions).toEqual(["unfollow"]);
  const invalidDate = relationRows([{ kind: "friends", data: friendsPage.parse({ items: [{ ...person(), friends_since: "invalid" }] }) }]);
  expect(invalidDate[0]?.details).toEqual([]);
});
test("invalid response/enum fails rather than inventing a relationship", async () => {
  expect(searchPage.safeParse({ items: [{ type: "PERSON" }] }).success).toBe(false);
  expect(receivedPage.safeParse({ items: [{ status: "FRIEND" }] }).success).toBe(false);
  jest.mocked(api.get).mockResolvedValue({ items: "bad" }); await expect(getRelationList(questionBankScope()!, "friends")).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
});
test.each([
  ["request", "/friendships/request", "POST", { addressee_id: 2 }], ["accept", "/friendships/accept", "POST", { requester_id: 2 }], ["decline", "/friendships/decline", "POST", { requester_id: 2 }],
  ["cancel", "/friendships/requests/sent/2", "DELETE", undefined], ["unfriend", "/friendships/2", "DELETE", undefined],
  ["follow", "/follows/2", "POST", undefined], ["unfollow", "/follows/2", "DELETE", undefined], ["block", "/blocks/2", "POST", undefined], ["unblock", "/blocks/2", "DELETE", undefined],
] as const)("%s sends exact documented payload with no replay", async (action, path, method, body) => {
  await mutateRelationship(questionBankScope()!, 2, action);
  expect(request).toHaveBeenCalledWith(path, { method, body, skipRefresh: true }); expect(request).toHaveBeenCalledTimes(1);
  expect(mapRelationAction(action, 2).path).toBe(path);
});
test("friend request can return ACCEPTED for a cross-invitation; client does not force PENDING", async () => {
  jest.mocked(request).mockResolvedValue({ requester_id: 2, addressee_id: 1, status: "ACCEPTED" });
  await expect(mutateRelationship(questionBankScope()!, 2, "request")).resolves.toMatchObject({ data: { status: "ACCEPTED" } });
});
test("wrong role request is blocked but follow remains a separate action", async () => {
  jest.mocked(api.get).mockResolvedValue({ ...profile(), role: "LECTURER" });
  await expect(mutateRelationship(questionBankScope()!, 2, "request")).rejects.toMatchObject({ status: 403 }); expect(request).not.toHaveBeenCalled();
  await expect(mutateRelationship(questionBankScope()!, 2, "follow")).resolves.toMatchObject({ action: "follow" });
});
test.each(["request", "accept", "follow", "block", "unfriend"] as RelationAction[])("self %s is rejected before network", async action => {
  await expect(mutateRelationship(questionBankScope()!, 1, action)).rejects.toMatchObject({ status: 400 }); expect(request).not.toHaveBeenCalled(); expect(api.get).not.toHaveBeenCalled();
});
test.each([400, 401, 403, 404, 409, 500])("HTTP %s never fabricates success or retries relationship action", async status => {
  jest.mocked(request).mockRejectedValue(new ApiError("ERROR", "Backend denied", status));
  await expect(mutateRelationship(questionBankScope()!, 2, "follow")).rejects.toMatchObject({ status }); expect(request).toHaveBeenCalledTimes(1);
});
test.each(["NETWORK", "TIMEOUT"])("%s is uncertain, with no retry", async code => {
  const error = new ApiError(code, "Interrupted", 0); jest.mocked(request).mockRejectedValue(error);
  await expect(mutateRelationship(questionBankScope()!, 2, "follow")).rejects.toBe(error); expect(relationshipError(error)).toContain("chưa xác định"); expect(request).toHaveBeenCalledTimes(1);
});
test("duplicate or conflicting actions for same user are locked synchronously", async () => {
  let finish!: (v: unknown) => void; jest.mocked(request).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const owner = questionBankScope()!; const pending = mutateRelationship(owner, 2, "follow");
  await expect(mutateRelationship(owner, 2, "block")).rejects.toThrow("đang được xử lý"); finish({ following: true }); await pending; expect(request).toHaveBeenCalledTimes(1);
});
test("malformed success becomes uncertain instead of inventing relationship state", async () => {
  jest.mocked(request).mockResolvedValue({ following: "yes" }); await expect(mutateRelationship(questionBankScope()!, 2, "follow")).rejects.toMatchObject({ code: "UNCERTAIN" });
});
test("cache invalidation resets real Feed data and refreshes only current owner's relationships/profile", async () => {
  const owner = questionBankScope()!; const keys = [relationKeys.profile(owner, 2), relationKeys.list(owner, "friends"), relationKeys.list(owner, "sent"), relationKeys.search(owner, "Test")];
  keys.forEach(key => queryClient.setQueryData(key, {})); queryClient.setQueryData(["social", owner, "feed"], { private: "cached" });
  queryClient.setQueryData(["profile", 1, 1], {}); queryClient.setQueryData(relationKeys.list("other", "friends"), {});
  await invalidateRelationships(owner); expect(queryClient.getQueryData(keys[0]!)).toBeUndefined(); keys.slice(1).forEach(key => expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true));
  expect(queryClient.getQueryData(["social", owner, "feed"])).toBeUndefined(); expect(queryClient.getQueryState(["profile", 1, 1])?.isInvalidated).toBe(true);
  expect(queryClient.getQueryState(relationKeys.list("other", "friends"))?.isInvalidated).toBe(false);
});
test.each([null, { ...viewer, userId: 3 }])("logout/account switch rejects old request/callback and preserves new cache", async user => {
  const owner = questionBankScope()!; useAuthStore.setState({ user });
  await expect(getPublicUser(owner, 2)).rejects.toMatchObject({ code: "SESSION_CHANGED" }); await expect(mutateRelationship(owner, 2, "follow")).rejects.toMatchObject({ code: "SESSION_CHANGED" });
  const key = relationKeys.list(questionBankScope(), "friends"); queryClient.setQueryData(key, {}); await invalidateRelationships(owner); expect(queryClient.getQueryState(key)?.isInvalidated).toBe(false);
});
test("same user new auth version gets distinct keys", () => {
  const previous = relationKeys.profile(questionBankScope(), 2); jest.mocked(getAuthSessionVersion).mockReturnValue(2); expect(relationKeys.profile(questionBankScope(), 2)).not.toEqual(previous);
});
test.each(["search", "profile", "list", "write"])("late %s response cannot return data to a new account", async kind => {
  const owner = questionBankScope()!; let finish!: (raw: unknown) => void; let pending: Promise<unknown>;
  if (kind === "write") { jest.mocked(request).mockImplementation(() => new Promise(resolve => { finish = resolve; })); pending = mutateRelationship(owner, 2, "follow"); }
  else { jest.mocked(api.get).mockImplementation(() => new Promise(resolve => { finish = resolve; })); pending = kind === "search" ? searchUsers(owner, "Test") : kind === "profile" ? getPublicUser(owner, 2) : getRelationList(owner, "friends"); }
  useAuthStore.setState({ user: { ...viewer, userId: 3 } }); finish(kind === "profile" ? profile() : kind === "write" ? { following: true } : { items: [] }); await expect(pending).rejects.toMatchObject({ code: "SESSION_CHANGED" });
});
test("transport failures and invalidated sessions do not fabricate relationships", async () => {
  const owner = questionBankScope()!;
  jest.mocked(api.get).mockRejectedValue(new ApiError("NETWORK", "Offline", 0));
  await expect(searchUsers(owner, "Test")).rejects.toMatchObject({ code: "NETWORK" });
  jest.clearAllMocks(); useAuthStore.setState({ user: null });
  await expect(searchUsers(owner, "Test")).rejects.toMatchObject({ code: "SESSION_CHANGED" });
  await expect(getRelationList(owner, "friends")).rejects.toMatchObject({ code: "SESSION_CHANGED" });
  await expect(mutateRelationship(owner, 2, "follow")).rejects.toMatchObject({ code: "SESSION_CHANGED" });
  expect(api.get).not.toHaveBeenCalled(); expect(request).not.toHaveBeenCalled();
});

test.each(["friends", "sent", "received"] as const)("%s prefers the opaque cursor and sends only cursor for its next page", async kind => {
  const owner = questionBankScope()!;
  const cursor = "2026-11-19T00:00:00Z|42";
  const legacy = { after: 1728200000000, has_next: true };
  jest.mocked(api.get)
    .mockResolvedValueOnce({ items: [], next_cursor: cursor, pagination: legacy })
    .mockResolvedValueOnce({ items: [], next_cursor: null, pagination: legacy });
  const first = await getRelationList(owner, kind);
  expect(api.get).toHaveBeenNthCalledWith(1, listPaths[kind], { limit: 20 }, { signal: undefined });
  const next = nextRelationPage(first);
  expect(next).toBe(cursor);
  const second = await getRelationList(owner, kind, next);
  expect(api.get).toHaveBeenNthCalledWith(2, listPaths[kind], { limit: 20, cursor }, { signal: undefined });
  expect(nextRelationPage(second, cursor, [undefined, cursor])).toBeUndefined();
});

test("legacy fallback occurs only when the cursor field is absent and repeated page tokens stop pagination", () => {
  const opaque = "2026-11-19T00:00:00Z|42";
  const numeric = 1728200000000;
  const pagination = { after: numeric, has_next: true };
  const legacy = { kind: "friends", data: friendsPage.parse({ pagination }) } as const;
  const modern = { kind: "friends", data: friendsPage.parse({ next_cursor: opaque, pagination }) } as const;
  expect(nextRelationPage(legacy, opaque, [undefined, opaque])).toBe(numeric);
  expect(nextRelationPage(legacy, opaque, [undefined, numeric, opaque])).toBeUndefined();
  expect(nextRelationPage(modern, opaque)).toBeUndefined();
  expect(nextRelationPage(modern, numeric, [undefined, opaque, numeric])).toBeUndefined();
});

test("overlapping friendship pages keep one row per backend user ID", () => {
  const first = { kind: "friends", data: friendsPage.parse({ items: [{ user_id: 42, full_name: "First" }] }) } as const;
  const second = { kind: "friends", data: friendsPage.parse({ items: [{ user_id: 42 }, { user_id: 43 }] }) } as const;
  expect(relationRows([first, second]).map(row => row.person)).toEqual([{ user_id: 42, full_name: "First" }, { user_id: 43 }]);
});

test.each(["following", "followers"] as const)("%s preserves opaque cursors, stops on null or repetition, and supports legacy after", async kind => {
  const owner = questionBankScope()!;
  const cursor = "2026-11-19T00:00:00Z|42";
  const pagination = { after: 1728200000000, has_next: true };
  jest.mocked(api.get)
    .mockResolvedValueOnce({ items: [{ user_id: 42 }], next_cursor: cursor, pagination })
    .mockResolvedValueOnce({ items: [{ user_id: 42 }, { user_id: 43 }], next_cursor: null, pagination })
    .mockResolvedValueOnce({ items: [], pagination });
  const first = await getRelationList(owner, kind);
  const next = nextRelationPage(first);
  expect(next).toBe(cursor);
  expect(nextRelationPage(first, undefined, [cursor])).toBeUndefined();
  const second = await getRelationList(owner, kind, next);
  expect(api.get).toHaveBeenLastCalledWith(listPaths[kind], { limit: 20, cursor }, { signal: undefined });
  expect(nextRelationPage(second)).toBeUndefined();
  expect(relationRows([first, second]).map(row => row.person.user_id)).toEqual([42, 43]);
  const legacy = await getRelationList(owner, kind);
  expect(nextRelationPage(legacy)).toBe(pagination.after);
});

test("relationship invalidation refreshes active self stats through relationship-stats API", async () => {
  const owner = questionBankScope()!;
  const key = relationKeys.myStats(owner, viewer.userId);
  queryClient.setQueryData(key, { user_id: viewer.userId, friends_count: 0, followers_count: 1, following_count: 2 });
  jest.mocked(api.get).mockResolvedValue({ user_id: viewer.userId, counts: { friends_count: 1, followers_count: 2, following_count: 3 }, relationship_with_me: { friend: false, following: false, followed_by: false, blocked: false, friend_request_status: "NONE" } });
  const observer = new QueryObserver(queryClient, { queryKey: key, queryFn: ({ signal }) => getRelationshipStats(owner, viewer.userId, signal), staleTime: Infinity });
  const unsubscribe = observer.subscribe(() => { });
  try {
    await invalidateRelationships(owner);
    expect(api.get).toHaveBeenCalledWith("/users/1/relationship-stats", undefined, { signal: expect.anything() });
    expect(observer.getCurrentResult().data).toMatchObject({ friends_count: 1, followers_count: 2, following_count: 3 });
  } finally { unsubscribe(); }
});
