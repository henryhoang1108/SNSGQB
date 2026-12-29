jest.mock("@/api/client", () => {
  class ApiError extends Error { code: string; status: number; constructor(code: string, message: string, status: number) { super(message); this.code = code; this.status = status; } }
  return { ApiError, api: { get: jest.fn() }, request: jest.fn() };
});
jest.mock("@/store/auth.store", () => {
  const { create } = jest.requireActual<typeof import("zustand")>("zustand");
  return { getAuthSessionVersion: jest.fn(() => 1), useAuthStore: create(() => ({ user: null, hydrated: true })) };
});
jest.mock("@/store/network.store", () => {
  const { create } = jest.requireActual<typeof import("zustand")>("zustand");
  return { OfflineError: class OfflineError extends Error {}, useNetworkStore: create(() => ({ online: true })) };
});
import { act, createElement } from "react";
import { createRoot } from "test-renderer";
import { InfiniteQueryObserver, onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { api, request, ApiError } from "@/api/client";
import { queryClient } from "@/api/query-client";
import { useAuthStore, getAuthSessionVersion } from "@/store/auth.store";
import { useNetworkStore } from "@/store/network.store";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { nextCursor } from "@/features/social/model";
import { searchPageSchema, searchDestination, searchSummary, notificationSchema, notificationPageSchema, notificationDestination, uniqueNotifications, notificationType } from "../src/features/discovery/model";
import { getNotifications, markNotifications, searchSystem, discoveryError } from "../src/features/discovery/service";
import { discoveryKeys, invalidateNotifications, notificationPolling, scheduleSearch, useReadNotifications } from "../src/features/discovery/queries";
import { getPushSettings, updatePushSettings } from "../src/features/push/settings";
const viewer = { userId: 1, fullName: "Viewer", username: "viewer", role: "STUDENT" as const };
const page = { items: [{ notification_id: 8, type: "NEW_COMMENT", title: "Comment", read_at: null, target: { type: "POST", target_id: 9 } }], unread_count: 3, pagination: { has_next: true, after: 8 } };
beforeEach(() => { jest.clearAllMocks(); jest.mocked(getAuthSessionVersion).mockReturnValue(1); useAuthStore.setState({ user: viewer }); useNetworkStore.setState({ online: true }); queryClient.clear(); jest.mocked(api.get).mockResolvedValue(page); jest.mocked(request).mockResolvedValue(null); });
afterEach(() => { queryClient.clear(); jest.useRealTimers(); });
test("notification list validates DTO, unread count, cursor and nullable fields", async () => {
  const result = await getNotifications(questionBankScope()!, 100);
  expect(api.get).toHaveBeenCalledWith("/notifications", { limit: 20, after: 100 }, { signal: undefined });
  expect(result.unread_count).toBe(3); expect(result.items?.[0]?.read_at).toBeNull(); expect(nextCursor(result, 100)).toBe(8);
  expect(nextCursor(result, 8)).toBeUndefined(); expect(nextCursor(result, 100, [8])).toBeUndefined();
  expect(notificationPageSchema.safeParse({ unread_count: -1 }).success).toBe(false);
});
test("empty notification results remain empty, duplicate page IDs are removed", async () => {
  jest.mocked(api.get).mockResolvedValue({ items: [], unread_count: 0 }); expect((await getNotifications(questionBankScope()!)).items).toEqual([]);
  expect(uniqueNotifications([notificationPageSchema.parse(page), notificationPageSchema.parse(page)])).toHaveLength(1);
});
test.each(notificationType.options)("accepts actual notification enum %s", type => { expect(notificationSchema.parse({ type }).type).toBe(type); });
test("account push preferences send only edited fields and validate quiet hours before writing", async () => {
  const owner = questionBankScope()!;
  const settings = { sound_enabled: false, categories: { SOCIAL: { enabled: false } }, quiet_hours: { enabled: true, start_time: "22:30", end_time: "07:00" } };
  jest.mocked(api.get).mockResolvedValue(settings);
  await expect(getPushSettings(owner)).resolves.toEqual(settings);
  expect(api.get).toHaveBeenCalledWith("/settings/push", undefined, { signal: undefined });
  const changes = { quiet_hours: { start_time: "22:30" }, sound_enabled: false };
  jest.mocked(request).mockResolvedValue(settings);
  await expect(updatePushSettings(owner, changes)).resolves.toEqual(settings);
  expect(request).toHaveBeenCalledWith("/settings/push", { method: "PUT", body: changes, skipRefresh: true });
  await expect(updatePushSettings(owner, { quiet_hours: { end_time: "24:00" } })).rejects.toThrow();
  expect(request).toHaveBeenCalledTimes(1);
});
test("a push settings response for a previous login is discarded", async () => {
  const owner = questionBankScope()!;
  jest.mocked(api.get).mockImplementationOnce(async () => { useAuthStore.setState({ user: null }); return { push_enabled: true }; });
  await expect(getPushSettings(owner)).rejects.toMatchObject({ code: "SESSION_CHANGED" });
});
test("a notification kind added later on the server still lists (without a type); malformed responses stay errors", async () => {
  jest.mocked(api.get).mockResolvedValue({ items: [{ notification_id: 1, type: "FAKE", title: "Mới" }] });
  await expect(getNotifications(questionBankScope()!)).resolves.toMatchObject({ items: [{ notification_id: 1, type: null, title: "Mới" }] });
  jest.mocked(api.get).mockResolvedValue({ items: "not a list" }); await expect(getNotifications(questionBankScope()!)).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
});
test.each([401, 403, 404])("notification HTTP %s is preserved", async status => {
  jest.mocked(api.get).mockRejectedValue(new ApiError("HTTP", "Error", status)); await expect(getNotifications(questionBankScope()!)).rejects.toMatchObject({ status });
});
test("network/timeout errors never become successful results", async () => {
  jest.mocked(api.get).mockRejectedValue(new ApiError("NETWORK", "Network", 0)); await expect(getNotifications(questionBankScope()!)).rejects.toMatchObject({ code: "NETWORK" });
  expect(discoveryError(new ApiError("TIMEOUT", "Timeout", 0))).toContain("gián đoạn");
});
test("read and read-all use bodyless POST, skip refresh replay and validate acknowledgement", async () => {
  const owner = questionBankScope()!; jest.mocked(request).mockResolvedValue({ notification_id: 8, read: true, read_at: "2026-11-10T00:00:00Z", unread_count: 2 });
  expect((await markNotifications(owner, 8))?.unread_count).toBe(2);
  expect(request).toHaveBeenLastCalledWith("/notifications/8/read", { method: "POST", skipRefresh: true });
  jest.mocked(request).mockResolvedValue(null); await markNotifications(owner); expect(request).toHaveBeenLastCalledWith("/notifications/read-all", { method: "POST", skipRefresh: true });
  jest.mocked(request).mockResolvedValue({ notification_id: 10 }); await expect(markNotifications(owner, 8)).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
});
test("duplicate mark-read is locked and errors are not automatically retried", async () => {
  let finish!: (v: unknown) => void; jest.mocked(request).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const owner = questionBankScope()!; const first = markNotifications(owner, 8); await expect(markNotifications(owner)).rejects.toThrow("Đang cập nhật");
  finish({ notification_id: 8, read: true }); await first; expect(request).toHaveBeenCalledTimes(1);
});
test("read receipts queued offline sync after reconnect, even after leaving the list", async () => {
  const owner = questionBankScope()!;
  jest.mocked(request).mockResolvedValue({ read: true });
  const root = createRoot();
  const client = new QueryClient({ defaultOptions: { mutations: { gcTime: Infinity } } });
  let markRead!: ReturnType<typeof useReadNotifications>["mutateAsync"];
  function Trigger() {
    markRead = useReadNotifications(owner).mutateAsync;
    return null;
  }
  const screen = (show: boolean) => createElement(QueryClientProvider, { client }, show ? createElement(Trigger) : null);
  onlineManager.setOnline(false);
  useNetworkStore.setState({ online: false });
  try {
    await act(async () => root.render(screen(true)));
    let receipts!: Promise<unknown[]>;
    await act(async () => {
      receipts = Promise.all([markRead({ notificationId: 8 }), markRead({ notificationId: 9 })]);
    });
    expect(request).not.toHaveBeenCalled();
    await act(async () => root.render(screen(false)));
    await act(async () => {
      useNetworkStore.setState({ online: true });
      onlineManager.setOnline(true);
      await receipts;
    });
    expect(jest.mocked(request).mock.calls.map(([path]) => path)).toEqual(["/notifications/8/read", "/notifications/9/read"]);
  } finally {
    await act(async () => root.unmount());
    client.clear();
    onlineManager.setOnline(true);
  }
});
test.each([
  ["POST", "/social/post", "postId"], ["USER", "/social/user", "userId"], ["SESSION", "/question/practice-session", "sessionId"], ["CONVERSATION", "/chat/room", "conversationId"],
  ["BADGE", "/badges/detail", "badgeId"],
])("notification target %s maps only its explicit ID", (type, pathname, key) => {
  expect(notificationDestination(notificationSchema.parse({ target: { type, target_id: 12, url: "https://untrusted.invalid" } }))).toEqual({ pathname, params: { [key]: "12" } });
});
test("QUESTION_ERROR_REPORTED notification opens the reported question directly or falls back to the review list", () => {
  expect(notificationDestination(notificationSchema.parse({ type: "QUESTION_ERROR_REPORTED", target: { type: "QUESTION", target_id: 42 } }))).toEqual({
    pathname: "/game/error-reports", params: { questionId: "42" },
  });
  expect(notificationDestination(notificationSchema.parse({ type: "QUESTION_ERROR_REPORTED" }))).toEqual({
    pathname: "/game/error-reports", params: {},
  });
});
test.each([{ target: { type: "QUESTION", target_id: 9 } }, { target: { type: "BADGE", url: "/badges/9" } }, { target: { type: "BADGE", target_id: 0 } }, { target: { type: "POST", url: "/posts/9" } }, { actor: { user_id: 9 }, type: "FRIEND_REQUEST" }, { target: { type: "POST", target_id: -1 } }])("insufficient notification navigation remains detail-only %#", raw => {
  expect(notificationDestination(notificationSchema.parse(raw))).toBeNull();
});
test.each(["ALL", "USER", "POST", "SUBJECT", "QUESTION", "SESSION"] as const)("search request filter %s uses verified params and cursor", async type => {
  jest.mocked(api.get).mockResolvedValue({ items: [], total_hits: 0 }); const result = await searchSystem(questionBankScope()!, "  java  ", type, 10);
  expect(api.get).toHaveBeenCalledWith("/search", { query: "java", type, limit: 10, after: 10 }, { signal: undefined }); expect(result.items).toEqual([]);
});
test("all search result DTOs map routes; private user fields discarded", () => {
  const result = searchPageSchema.parse({ items: [
    { type: "USER", user: { user_id: 2, full_name: "Name", email: "private@example.invalid" } }, { type: "POST", post: { post_id: 3, content: "Post" } },
    { type: "SUBJECT", subject: { subject_id: 4, subject_name: "Math" } }, { type: "SESSION", session: { session_id: 5, title: "Session", status: "RESOLVED" } },
    { type: "QUESTION", question: { question_id: 6, session_id: 5, content: "Question" } },
  ] });
  expect(result.items!.map(searchDestination).map(route => route?.pathname)).toEqual(["/social/user", "/social/post", "/question/subject", "/question/practice-session", "/question/practice-session"]);
  expect(searchDestination(result.items![4]!)?.params).toEqual({ sessionId: "5", questionId: "6" });
  expect(result.items![0]!.user).not.toHaveProperty("email"); expect(result.items!.map(searchSummary).every(s => !!s.title)).toBe(true);
  expect(searchDestination({ type: "QUESTION", question: { question_id: 6 } })).toBeNull();
});
test("search pagination stops repeated offsets; empty keywords never call API", async () => {
  await expect(searchSystem(questionBankScope()!, " ", "ALL")).rejects.toThrow("từ khóa"); expect(api.get).not.toHaveBeenCalled();
  const result = searchPageSchema.parse({ pagination: { has_next: true, after: 20 } }); expect(nextCursor(result, 10)).toBe(20); expect(nextCursor(result, 20)).toBeUndefined();
});
test("debounce cancels intermediate terms and cleanup prevents a stale search", () => {
  jest.useFakeTimers(); const apply = jest.fn(); const cancel = scheduleSearch(" j ", apply); jest.advanceTimersByTime(200); cancel();
  const cleanup = scheduleSearch(" java ", apply); jest.advanceTimersByTime(349); expect(apply).not.toHaveBeenCalled(); jest.advanceTimersByTime(1); expect(apply).toHaveBeenCalledWith("java"); cleanup();
  const stop = scheduleSearch("old", apply); stop(); jest.runAllTimers(); expect(apply).toHaveBeenCalledTimes(1);
});
test("polling is bounded to logged-in foreground online Live Mode", () => {
  expect(notificationPolling("owner", true, true)).toBe(30000);
  expect(notificationPolling(null, true, true)).toBe(false); expect(notificationPolling("owner", false, true)).toBe(false);
  expect(notificationPolling("owner", true, false)).toBe(false); expect(notificationPolling("owner", true, null)).toBe(false);
});
test("TanStack polling deduplicates slow requests instead of overlapping", async () => {
  jest.useFakeTimers(); const client = new QueryClient({ defaultOptions: { queries: { retry: false } } }); let finish!: (v: any) => void;
  const load = jest.fn(() => new Promise<any>(resolve => { finish = resolve; }));
  const observer = new InfiniteQueryObserver(client, { queryKey: ["poll-test"], queryFn: load, initialPageParam: undefined, getNextPageParam: () => undefined, refetchInterval: 30000, refetchIntervalInBackground: true });
  const stop = observer.subscribe(() => {}); jest.advanceTimersByTime(90000); expect(load).toHaveBeenCalledTimes(1); finish(page); await Promise.resolve(); stop(); client.clear();
});
test("old-session and logout responses cannot repopulate current-account data", async () => {
  const owner = questionBankScope()!; let finish!: (v: any) => void; jest.mocked(api.get).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const loading = getNotifications(owner); useAuthStore.setState({ user: null }); finish(page); await expect(loading).rejects.toMatchObject({ code: "SESSION_CHANGED" });
  await expect(searchSystem(owner, "x", "USER")).rejects.toMatchObject({ code: "SESSION_CHANGED" });
  useAuthStore.setState({ user: { ...viewer, userId: 2 } }); expect(discoveryKeys.search(owner, "USER", "x")).not.toEqual(discoveryKeys.search(questionBankScope(), "USER", "x"));
});
test("read invalidation is scoped; late mutation never invalidates another account", async () => {
  const owner = questionBankScope()!; const own = discoveryKeys.notifications(owner); const other = discoveryKeys.notifications("other"); queryClient.setQueryData(own, page); queryClient.setQueryData(other, page);
  await invalidateNotifications(owner); expect(queryClient.getQueryState(own)?.isInvalidated).toBe(true); expect(queryClient.getQueryState(other)?.isInvalidated).toBe(false);
  const spy = jest.spyOn(queryClient, "invalidateQueries"); useAuthStore.setState({ user: null }); await invalidateNotifications(owner); expect(spy).not.toHaveBeenCalled(); spy.mockRestore();
});
test("offline and invalidated sessions do not fabricate notification, search or write results", async () => {
  const owner = questionBankScope()!; useNetworkStore.setState({ online: false });
  await expect(getNotifications(owner)).rejects.toThrow(); await expect(searchSystem(owner, "x", "USER")).rejects.toThrow(); await expect(markNotifications(owner, 8)).rejects.toThrow();
  useNetworkStore.setState({ online: true }); useAuthStore.setState({ user: null });
  await expect(getNotifications(owner)).rejects.toMatchObject({ code: "SESSION_CHANGED" });
  await expect(searchSystem(owner, "x", "USER")).rejects.toMatchObject({ code: "SESSION_CHANGED" });
  expect(api.get).not.toHaveBeenCalled(); expect(request).not.toHaveBeenCalled();
});
