jest.mock("@/api/client", () => {
  class ApiError extends Error { code: string; status: number; constructor(value: string, message: string, httpStatus: number) { super(message); this.code = value; this.status = httpStatus; } }
  return { ApiError, api: { get: jest.fn() }, request: jest.fn() };
});
jest.mock("@/store/auth.store", () => {
  const { create } = jest.requireActual<typeof import("zustand")>("zustand");
  return { getAuthSessionVersion: () => 1, useAuthStore: create(() => ({ user: null, hydrated: true })) };
});
jest.mock("@/store/network.store", () => {
  const { create } = jest.requireActual<typeof import("zustand")>("zustand");
  return { OfflineError: class extends Error {}, useNetworkStore: create(() => ({ online: true })) };
});
jest.mock("expo-router", () => ({ useIsFocused: () => true }));
jest.mock("../src/features/relationships/service", () => ({ assertNotBlocked: jest.fn(async () => {}) }));
import { api, ApiError, request } from "@/api/client";
import { queryClient } from "@/api/query-client";
import { useAuthStore } from "@/store/auth.store";
import { questionBankScope } from "../src/features/questionbank/selection.store";
import { assertNotBlocked } from "../src/features/relationships/service";
import { getPostCollection, writeSocial, type PostCollection } from "../src/features/social/service";
import { canWriteLecturerNote, lecturerNoteSchema, mergePostPages, nextCursor } from "../src/features/social/model";
import { socialKeys, invalidateSocial, recordSocialSuccess } from "../src/features/social/queries";
const student = { userId: 7, role: "STUDENT" as const, fullName: "Student", username: "student" };
const approved = { post_id: 11, post_type: "QUESTION_APPROVED_NOTIFICATION" as const, can_edit_lecturer_note: true, lecturer_note: "Old", author: { user_id: 99 } };
const scope = () => questionBankScope()!;
beforeEach(() => { jest.clearAllMocks(); useAuthStore.setState({ user: student }); queryClient.clear(); jest.mocked(api.get).mockResolvedValue({ items: [], pagination: { has_next: false } }); jest.mocked(request).mockResolvedValue(null); });
afterEach(() => queryClient.clear());
test.each([
  { collection: { kind: "mine" }, path: "/posts/me", limit: 10 },
  { collection: { kind: "user", userId: 99 }, path: "/users/99/posts", limit: 10 },
  { collection: { kind: "videos" }, path: "/video-posts", limit: 2 },
] as const)("$path uses the exact cursor/limit and no invented query parameters", async ({ collection, path, limit }) => {
  expect(await getPostCollection(scope(), collection, 105)).toMatchObject({ items: [] });
  expect(api.get).toHaveBeenLastCalledWith(path, { limit, after: 105 }, { signal: undefined });
});
test("video filtering preserves backend media/subject fields; omitted PostResponse fields are not fabricated", async () => {
  const item = { post_id: 11, content: "Lecture", subject_id: 3, subject_name: "Subject", media_urls: [{ type: "VIDEO", url: "https://example.invalid/lecture.mp4", duration: 10, width: 1920, height: 1080 }] };
  jest.mocked(api.get).mockResolvedValue({ items: [item], pagination: { has_next: true, after: 11 } });
  const result = await getPostCollection(scope(), { kind: "videos", subjectId: 3 });
  expect(api.get).toHaveBeenCalledWith("/video-posts", { limit: 2, subject_id: 3 }, { signal: undefined });
  expect(result.items?.[0]).toEqual(item); expect(result.items?.[0]).not.toHaveProperty("my_reaction"); expect(result.items?.[0]).not.toHaveProperty("can_edit_lecturer_note");
});
test("collection page sizes honor the separate post and lecture endpoint limits", async () => {
  for (const [collection, max] of [[{ kind: "mine" }, 50], [{ kind: "videos" }, 3]] as const) {
    await expect(getPostCollection(scope(), collection, 11, undefined, max + 1)).rejects.toThrow();
    await getPostCollection(scope(), collection, 11, undefined, max);
    expect(api.get).toHaveBeenLastCalledWith(collection.kind === "mine" ? "/posts/me" : "/video-posts", { limit: max, after: 11 }, { signal: undefined });
  }
  expect(api.get).toHaveBeenCalledTimes(2);
});
test("user list checks block first; forbidden and malformed data never become fake posts", async () => {
  jest.mocked(assertNotBlocked).mockRejectedValueOnce(new ApiError("BLOCKED", "Blocked", 403));
  await expect(getPostCollection(scope(), { kind: "user", userId: 99 })).rejects.toMatchObject({ status: 403 }); expect(api.get).not.toHaveBeenCalled();
  jest.mocked(api.get).mockResolvedValueOnce({ items: [{ post_id: 11, author: { user_id: 88 } }] });
  await expect(getPostCollection(scope(), { kind: "user", userId: 99 })).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
  jest.mocked(api.get).mockResolvedValueOnce({ items: "bad" }); await expect(getPostCollection(scope(), { kind: "mine" })).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
});
test.each([401, 403, 404, 500])("list propagates HTTP %s without replacing it with mock data", async status => {
  jest.mocked(api.get).mockRejectedValueOnce(new ApiError("ERROR", "Server", status)); await expect(getPostCollection(scope(), { kind: "mine" })).rejects.toMatchObject({ status }); expect(api.get).toHaveBeenCalledTimes(1);
});
test("invalid IDs and network errors are explicit; Demo never calls the backend", async () => {
  for (const collection of [{ kind: "user", userId: 0 }, { kind: "videos", subjectId: -1 }] as PostCollection[]) await expect(getPostCollection(scope(), collection)).rejects.toThrow();
  expect(api.get).not.toHaveBeenCalled(); jest.mocked(api.get).mockRejectedValueOnce(new ApiError("NETWORK", "Offline", 0));
  await expect(getPostCollection(scope(), { kind: "mine" })).rejects.toMatchObject({ code: "NETWORK" });
  jest.mocked(api.get).mockResolvedValueOnce({ items: [] });
  await expect(getPostCollection(scope(), { kind: "videos" })).resolves.toMatchObject({ items: [] });
});
test("pagination dedupes IDs, preserves first server row and stops looping cursors", () => {
  expect(mergePostPages([{ items: [{ post_id: 3, content: "New" }, { post_id: 2 }] }, { items: [{ post_id: 3, content: "Old" }, { post_id: 0 }, {}] }])).toEqual([{ post_id: 3, content: "New" }, { post_id: 2 }]);
  expect(nextCursor({ pagination: { has_next: true, after: 2 } }, 3, [undefined, 3])).toBe(2);
  expect(nextCursor({ pagination: { has_next: true, after: 3 } }, 3, [3])).toBeUndefined();
});
test("lecturer note uses content only, requires fresh server eligibility and does not replay PUT", async () => {
  useAuthStore.setState({ user: { ...student, role: "LECTURER" } }); jest.mocked(api.get).mockResolvedValue(approved);
  await expect(writeSocial(scope(), { kind: "lecturerNote", postId: 11, content: "  New note  " })).resolves.toEqual({ kind: "lecturerNote" });
  expect(api.get).toHaveBeenCalledWith("/posts/11", undefined, { signal: undefined });
  expect(request).toHaveBeenCalledWith("/posts/11/lecturer-notes", { method: "PUT", body: { content: "New note" }, skipRefresh: true });
});
test.each([
  { role: "STUDENT", post: approved },
  { role: "LECTURER", post: { ...approved, can_edit_lecturer_note: false } },
  { role: "LECTURER", post: { ...approved, post_type: "SOCIAL_POST" } },
] as const)("note denies $role with an ineligible post, without making a write", async ({ role, post }) => {
  useAuthStore.setState({ user: { ...student, role } }); jest.mocked(api.get).mockResolvedValue(post);
  await expect(writeSocial(scope(), { kind: "lecturerNote", postId: 11, content: "Note" })).rejects.toMatchObject({ status: 403 }); expect(request).not.toHaveBeenCalled();
});
test("empty note, duplicate submit and backend denial keep the result honest", async () => {
  expect(lecturerNoteSchema.safeParse({ content: " \n " }).success).toBe(false); expect(canWriteLecturerNote(approved, "LECTURER")).toBe(true);
  useAuthStore.setState({ user: { ...student, role: "LECTURER" } }); const owner = scope();
  await expect(writeSocial(owner, { kind: "lecturerNote", postId: 11, content: " " })).rejects.toThrow(); expect(request).not.toHaveBeenCalled();
  let finish!: (value: unknown) => void; jest.mocked(api.get).mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  const action = { kind: "lecturerNote" as const, postId: 11, content: "Note" }; const pending = writeSocial(owner, action);
  await expect(writeSocial(owner, action)).rejects.toThrow("đang được gửi");
  jest.mocked(request).mockRejectedValueOnce(new ApiError("ACCESS_DENIED", "Permission changed", 403)); finish(approved); await expect(pending).rejects.toMatchObject({ status: 403 }); expect(request).toHaveBeenCalledTimes(1);
});
test("late response after account switch is rejected; collection cache is session-bound", async () => {
  const owner = scope(); let finish!: (value: unknown) => void;
  jest.mocked(api.get).mockReturnValueOnce(new Promise(resolve => { finish = resolve; })); const pending = getPostCollection(owner, { kind: "mine" });
  useAuthStore.setState({ user: { ...student, userId: 8 } }); finish({ items: [{ post_id: 11 }] });
  await expect(pending).rejects.toMatchObject({ code: "SESSION_CHANGED" }); expect(socialKeys.collection(scope(), { kind: "mine" })).not.toEqual(socialKeys.collection(owner, { kind: "mine" }));
});
test("note edits invalidate every owned collection; delete removes the post from all cached pages", async () => {
  const owner = scope(); const data = { pages: [{ items: [{ post_id: 11 }, { post_id: 12 }] }], pageParams: [undefined] };
  const keys = [{ kind: "mine" }, { kind: "user", userId: 7 }, { kind: "videos", subjectId: 3 }] as PostCollection[];
  keys.forEach(collection => queryClient.setQueryData(socialKeys.collection(owner, collection), data));
  const other = socialKeys.collection("other", { kind: "mine" }); queryClient.setQueryData(other, data);
  recordSocialSuccess({ kind: "lecturerNote" }, { owner, action: { kind: "lecturerNote", postId: 11, content: "Note" } });
  expect(queryClient.getQueryState(socialKeys.collection(owner, keys[0]!))?.isInvalidated).toBe(true);
  await invalidateSocial(owner, 11, true);
  keys.forEach(collection => expect(queryClient.getQueryData<any>(socialKeys.collection(owner, collection)).pages[0].items).toEqual([{ post_id: 12 }]));
  expect(queryClient.getQueryData(other)).toEqual(data); expect(queryClient.getQueryState(other)?.isInvalidated).toBe(false);
});
