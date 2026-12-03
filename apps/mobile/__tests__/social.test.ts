jest.mock("@/api/client", () => {
  class ApiError extends Error { code: string; status: number;
    constructor(code: string, message: string, status: number) { super(message); this.code = code; this.status = status; } }
  return { ApiError, api: { get: jest.fn(), post: jest.fn() }, request: jest.fn() };
});
jest.mock("@/store/auth.store", () => {
  const { create } = jest.requireActual<typeof import("zustand")>("zustand");
  return { getAuthSessionVersion: jest.fn(() => 1), useAuthStore: create(() => ({ user: null, hydrated: true })) };
});
jest.mock("@/store/network.store", () => ({ OfflineError: class OfflineError extends Error {} }));
jest.mock("expo-image-picker", () => ({ launchImageLibraryAsync: jest.fn(), launchCameraAsync: jest.fn(), requestCameraPermissionsAsync: jest.fn() }));
jest.mock("@/api/media", () => ({ uploadMediaItems: jest.fn() }));
import { api, ApiError, request } from "@/api/client";
import { queryClient } from "@/api/query-client";
import { useAuthStore, getAuthSessionVersion } from "@/store/auth.store";
import { questionBankScope } from "../src/features/questionbank/selection.store";
import { feedPageSchema, commentSchema, postSchema, postWriteSchema, nextCursor, isMine } from "../src/features/social/model";
import { getNewFeedCount, getSocialFeed, getPost, getComments, writeSocial, socialError, type SocialAction } from "../src/features/social/service";
import { reportPost } from "../src/features/social/report";
import { socialKeys, invalidateSocial, recordSocialSuccess } from "../src/features/social/queries";
import { pickAndUploadPostImage, pickAndUploadPostImages, validateSocialImage } from "../src/features/social/media";
import { uploadMediaItems } from "@/api/media";
import * as ImagePicker from "expo-image-picker";
import expoConfig from "../app.config";
const user = { userId: 7, fullName: "Test", username: "test", role: "STUDENT" as const };
const post = () => ({ post_id: 11, content: "Text", author: { user_id: 7, full_name: "Test" }, visibility: "PUBLIC" as const, react_count: 2 });
const commentTarget = { type: "POST", id: 11 } as const;
const comment = () => ({ comment_id: 22, target_type: "POST", target_id: 11, author: { user_id: 7 }, content: "Comment", media_url: "https://example.org/old.png" });
const body = () => ({ content: "Text", visibility: "PUBLIC" as const, media_urls: [] });
beforeEach(() => { jest.clearAllMocks(); jest.mocked(getAuthSessionVersion).mockReturnValue(1); useAuthStore.setState({ user }); queryClient.clear(); jest.mocked(api.get).mockResolvedValue(post()); jest.mocked(request).mockResolvedValue(post()); });
afterAll(() => queryClient.clear());
test("Expo ignores the retired demo environment flag", () => {
  const previous = process.env.EXPO_PUBLIC_DEMO_MODE;
  try { delete process.env.EXPO_PUBLIC_DEMO_MODE; expect(expoConfig({ config: { name: "SQB", slug: "sqb" } } as any).extra?.demoMode).toBeUndefined();
    process.env.EXPO_PUBLIC_DEMO_MODE = "true"; expect(expoConfig({ config: { name: "SQB", slug: "sqb" } } as any).extra?.demoMode).toBeUndefined();
  } finally { if (previous === undefined) delete process.env.EXPO_PUBLIC_DEMO_MODE; else process.env.EXPO_PUBLIC_DEMO_MODE = previous; }
});
test("feed content remains unstructured and no fabricated post fields are mapped", () => {
  const page = feedPageSchema.parse({ items: [{ feed_id: 1, target_type: "POST", target_id: 11, content: { unknown: "data" } }], pagination: null });
  expect(page.items?.[0]?.content).toEqual({ unknown: "data" }); expect(page.items?.[0]).not.toHaveProperty("post_id");
  expect(feedPageSchema.safeParse({ items: [{ content: "not an object" }] }).success).toBe(false);
  expect(feedPageSchema.parse({ items: [] }).items).toEqual([]);
  expect(feedPageSchema.parse({ items: [{ action_type: "NEW_SERVER_ACTION" }] }).items?.[0]?.action_type)
    .toBe("NEW_SERVER_ACTION");
});
test("pagination consumes backend after only and stops repeated cursors", () => {
  const page = { pagination: { after: 5, has_next: true } }; expect(nextCursor(page)).toBe(5);
  expect(nextCursor(page, 5)).toBeUndefined(); expect(nextCursor(page, 3, [5])).toBeUndefined();
  expect(nextCursor({ pagination: { has_next: false, after: 5 } })).toBeUndefined();
});
test("feed preserves published author roles and reads the new count using epoch milliseconds", async () => {
  const owner = questionBankScope()!;
  expect(feedPageSchema.parse({ items: [{ actor: { role: "SYSTEM" } }] }).items?.[0]?.actor?.role).toBe("SYSTEM");
  jest.mocked(api.get).mockResolvedValue({ new_count: 3 });
  await expect(getNewFeedCount(owner, 1735689600000)).resolves.toEqual({ new_count: 3 });
  expect(api.get).toHaveBeenCalledWith("/activity-feeds/new-count", { since: 1735689600000 }, { signal: undefined });
  jest.mocked(api.get).mockResolvedValue({ new_count: -1 });
  await expect(getNewFeedCount(owner, 0)).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
  useAuthStore.setState({ user: null });
  await expect(getNewFeedCount(owner, 0)).rejects.toMatchObject({ code: "SESSION_CHANGED" });
});
test("feed API is activity-feeds with correct cursor; errors never fall back to mock", async () => {
  const page = { items: [], pagination: { has_next: false } }; jest.mocked(api.get).mockResolvedValue(page);
  await expect(getSocialFeed(questionBankScope()!, 3)).resolves.toEqual(page);
  expect(api.get).toHaveBeenCalledWith("/activity-feeds", { limit: 20, after: 3 }, { signal: undefined });
  jest.mocked(api.get).mockRejectedValue(new ApiError("NETWORK", "Offline", 0));
  await expect(getSocialFeed(questionBankScope()!)).rejects.toMatchObject({ code: "NETWORK" });
});
test("post detail validates ID and preserves optional media metadata", async () => {
  jest.mocked(api.get).mockResolvedValue({ ...post(), media_urls: [{ url: "https://example.org/a", type: "IMAGE", key: "k", size: 12 }], my_reaction: null });
  const result = await getPost(questionBankScope()!, 11); expect(result.media_urls?.[0]?.key).toBe("k");
  await expect(getPost(questionBankScope()!, 99)).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
});
test("a report can be retried if loading the post failed before sending", async () => {
  const owner = questionBankScope()!;
  const report = { target_type: "POST", target_id: 11, violation_type: "SPAM", description: "Repeated post" } as const;
  jest.mocked(api.get).mockRejectedValueOnce(new ApiError("NETWORK", "Offline", 0))
    .mockResolvedValueOnce({ ...post(), author: { user_id: 8 } });
  jest.mocked(api.post).mockResolvedValueOnce({ report_id: 4, target_id: 11, target_type: "POST" });
  await expect(reportPost(owner, report)).rejects.toMatchObject({ code: "NETWORK" });
  expect(api.post).not.toHaveBeenCalled();
  await expect(reportPost(owner, report)).resolves.toMatchObject({ report_id: 4 });
  expect(api.post).toHaveBeenCalledWith("/report", report, { skipRefresh: true });
});
test.each([
  new ApiError("TIMEOUT", "Timeout", 0),
  new ApiError("502", "Bad gateway", 502),
  new ApiError("INVALID_RESPONSE", "Invalid response", 200),
])("a report's result is uncertain when the POST has no reliable acknowledgement", async error => {
  jest.mocked(api.get).mockResolvedValueOnce({ ...post(), author: { user_id: 8 } });
  jest.mocked(api.post).mockRejectedValueOnce(error);
  await expect(reportPost(questionBankScope()!, { target_type: "POST", target_id: 11, violation_type: "SPAM" }))
    .rejects.toMatchObject({ code: "UNCERTAIN" });
  expect(api.post).toHaveBeenCalledTimes(1);
});
test("post validation supports text/images, preserves media and rejects blank/too many images", () => {
  expect(postWriteSchema.safeParse({ ...body(), content: " " }).success).toBe(false);
  expect(postWriteSchema.safeParse({ ...body(), content: "", media_urls: [{ type: "IMAGE", url: "https://example.org/a" }] }).success).toBe(true);
  expect(postWriteSchema.safeParse({ ...body(), media_urls: Array.from({ length: 5 }, () => ({ type: "IMAGE", url: "https://example.org/a" })) }).success).toBe(false);
});
test("new post is SOCIAL_POST and updates do not invent post_type or subject_id", async () => {
  const owner = questionBankScope()!; await writeSocial(owner, { kind: "createPost", body: body() });
  expect(request).toHaveBeenLastCalledWith("/posts", { method: "POST", body: { ...body(), post_type: "SOCIAL_POST" }, skipRefresh: true });
  jest.mocked(request).mockResolvedValue({ post_id: 11, updated_at: "now" }); await writeSocial(owner, { kind: "updatePost", postId: 11, body: body() });
  expect(request).toHaveBeenLastCalledWith("/posts/11", { method: "PUT", body: body(), skipRefresh: true });
});
test("lecture creation accepts media-only posts and checks the role, subject and uploaded media", async () => {
  const video = { type: "VIDEO" as const, key: "lecture-videos/key", url: "https://media.example/lecture.mp4" };
  const lecture = { post_type: "LEARNING_VIDEO" as const, visibility: "FRIENDS" as const, subject_id: 3, media_urls: [video] };
  const create = (body: typeof lecture) => writeSocial(questionBankScope()!, { kind: "createPost", body });
  await expect(create(lecture)).rejects.toMatchObject({ status: 403 });
  useAuthStore.setState({ user: { ...user, role: "LECTURER" } });
  await expect(create({ ...lecture, subject_id: 0 })).rejects.toThrow();
  await expect(create({ ...lecture, media_urls: [{ ...video, key: "" }] })).rejects.toThrow();
  expect(request).not.toHaveBeenCalled();
  await create(lecture);
  expect(request).toHaveBeenCalledWith("/posts", { method: "POST", body: lecture, skipRefresh: true });
});
test("a visibility-only edit omits media and a mismatched deletion acknowledgement is uncertain", async () => {
  const owner = questionBankScope()!;
  await writeSocial(owner, { kind: "updatePost", postId: 11, body: { visibility: "FRIENDS" } });
  expect(request).toHaveBeenCalledWith("/posts/11", { method: "PUT", body: { visibility: "FRIENDS" }, skipRefresh: true });
  jest.mocked(request).mockResolvedValue({ post_id: 12 });
  await expect(writeSocial(owner, { kind: "deletePost", postId: 11 })).rejects.toMatchObject({ code: "UNCERTAIN" });
});
test("post delete waits for backend ack and uses DELETE with no body", async () => {
  jest.mocked(request).mockResolvedValue({ post_id: 11 });
  await expect(writeSocial(questionBankScope()!, { kind: "deletePost", postId: 11 })).resolves.toEqual({ kind: "deletePost" });
  expect(request).toHaveBeenCalledWith("/posts/11", { method: "DELETE", body: undefined, skipRefresh: true });
});
test.each(["updatePost", "deletePost"])("non-author cannot %s", async kind => {
  jest.mocked(api.get).mockResolvedValue({ ...post(), author: { user_id: 99 } });
  const action: SocialAction = kind === "updatePost" ? { kind, postId: 11, body: body() } : { kind: "deletePost", postId: 11 };
  await expect(writeSocial(questionBankScope()!, action)).rejects.toMatchObject({ status: 403 }); expect(request).not.toHaveBeenCalled();
});
test("comment root/replies GET use documented target or parent cursor", async () => {
  jest.mocked(api.get).mockResolvedValue({ items: [comment()], pagination: { has_next: false } });
  await getComments(questionBankScope()!, commentTarget); expect(api.get).toHaveBeenLastCalledWith("/comments", { target_type: "POST", target_id: 11, sort: "newest", limit: 20 }, { signal: undefined });
  await getComments(questionBankScope()!, commentTarget, 22, 23, undefined, "oldest"); expect(api.get).toHaveBeenLastCalledWith("/comments", { parent_comment_id: 22, after: 23, sort: "oldest", limit: 20 }, { signal: undefined });
  expect(commentSchema.parse({ ...comment(), replies: [{ content: null, deleted: true }] }).replies?.[0]?.deleted).toBe(true);
});
test("create/reply comment maps parent only when supplied; update can remove old image", async () => {
  jest.mocked(request).mockResolvedValue(comment()); const owner = questionBankScope()!;
  await writeSocial(owner, { kind: "comment", target: commentTarget, parent: comment(), content: "Reply" });
  expect(request).toHaveBeenLastCalledWith("/comments", { method: "POST", body: { target_type: "POST", target_id: 11, parent_comment_id: 22, content: "Reply" }, skipRefresh: true });
  await writeSocial(owner, { kind: "updateComment", target: commentTarget, comment: comment(), content: "Edited", mediaUrl: "" });
  expect(request).toHaveBeenLastCalledWith("/comments/22", { method: "PUT", body: { content: "Edited", media_url: "" }, skipRefresh: true });
  await writeSocial(owner, { kind: "deleteComment", target: commentTarget, comment: comment() });
  expect(request).toHaveBeenLastCalledWith("/comments/22", { method: "DELETE", body: undefined, skipRefresh: true });
});
test("comment without text/media is blocked before request", async () => {
  await expect(writeSocial(questionBankScope()!, { kind: "comment", target: commentTarget, content: " " })).rejects.toThrow(); expect(request).not.toHaveBeenCalled();
});
test("comment ownership, deletion and parent context cannot be bypassed in client actions", async () => {
  for (const c of [{ ...comment(), author: { user_id: 99 } }, { ...comment(), deleted: true }, { ...comment(), target_id: 999 }]) {
    await expect(writeSocial(questionBankScope()!, { kind: "deleteComment", target: commentTarget, comment: c })).rejects.toMatchObject({ status: 403 });
  }
  expect(request).not.toHaveBeenCalled(); expect(isMine(null, 7)).toBe(false);
});
test.each(["LIKE", "LOVE", "WOW"] as const)("reaction %s uses POST /react toggle, not invented DELETE", async reaction => {
  jest.mocked(request).mockResolvedValue({ my_reaction: reaction, total_count: 3, reaction_counts: { [reaction]: 3 } });
  await writeSocial(questionBankScope()!, { kind: "reaction", target: commentTarget, reaction });
  expect(request).toHaveBeenCalledWith("/react", { method: "POST", body: { target_type: "POST", target_id: 11, reaction_type: reaction }, skipRefresh: true });
});
test("server reaction ack updates exact counts and removal, not optimistic guesses", () => {
  const owner = questionBankScope()!; queryClient.setQueryData(socialKeys.post(owner, 11), { ...post(), my_reaction: "LIKE", reacted_by_me: true });
  recordSocialSuccess({ kind: "reaction", data: { my_reaction: null, total_count: 0 } }, { owner, action: { kind: "reaction", target: commentTarget, reaction: "LIKE" } });
  expect(queryClient.getQueryData(socialKeys.post(owner, 11))).toMatchObject({ my_reaction: null, react_count: 0, reacted_by_me: false });
});
test.each([400, 401, 403, 404, 409, 500])("backend write error %s does not fabricate success or retry", async status => {
  jest.mocked(request).mockRejectedValue(new ApiError("ERROR", "Backend", status));
  await expect(writeSocial(questionBankScope()!, { kind: "createPost", body: body() })).rejects.toMatchObject({ status }); expect(request).toHaveBeenCalledTimes(1);
});
test.each(["TIMEOUT", "NETWORK"])("%s remains uncertain with no retry", async code => {
  const error = new ApiError(code, "Interrupted", 0); jest.mocked(request).mockRejectedValue(error);
  await expect(writeSocial(questionBankScope()!, { kind: "createPost", body: body() })).rejects.toBe(error);
  expect(socialError(error)).toContain("chưa xác định"); expect(request).toHaveBeenCalledTimes(1);
});
test("malformed ack is uncertain instead of success", async () => {
  jest.mocked(request).mockResolvedValue(null);
  await expect(writeSocial(questionBankScope()!, { kind: "createPost", body: body() })).rejects.toMatchObject({ code: "UNCERTAIN" });
});
test("duplicate post submissions are blocked synchronously", async () => {
  let finish!: (v: unknown) => void; jest.mocked(request).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const owner = questionBankScope()!; const action = { kind: "createPost" as const, body: body() }; const pending = writeSocial(owner, action);
  await expect(writeSocial(owner, action)).rejects.toThrow("đang được gửi"); finish(post()); await pending; expect(request).toHaveBeenCalledTimes(1);
});
test("invalidation covers all comment parents, feed and detail only for owner", async () => {
  const owner = questionBankScope()!; const keys = [socialKeys.feed(owner), socialKeys.post(owner, 11), socialKeys.comments(owner, commentTarget), socialKeys.comments(owner, commentTarget, 22)];
  keys.forEach(key => queryClient.setQueryData(key, {})); queryClient.setQueryData(socialKeys.feed("other"), {});
  await invalidateSocial(owner, 11); keys.forEach(key => expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true));
  expect(queryClient.getQueryState(socialKeys.feed("other"))?.isInvalidated).toBe(false);
  await invalidateSocial(owner, 11, true); expect(queryClient.getQueryData(socialKeys.post(owner, 11))).toBeUndefined();
});
test.each([null, { ...user, userId: 99 }])("logout/account switch rejects old callback and cache writes", async next => {
  const owner = questionBankScope()!; useAuthStore.setState({ user: next });
  await expect(getSocialFeed(owner)).rejects.toMatchObject({ code: "SESSION_CHANGED" });
  recordSocialSuccess({ kind: "createPost", data: post() }, { owner, action: { kind: "createPost", body: body() } }); expect(queryClient.getQueryData(socialKeys.post(owner, 11))).toBeUndefined();
  expect(api.get).not.toHaveBeenCalled();
});
test.each(["read", "write"])("late %s after logout is discarded", async kind => {
  let finish!: (v: unknown) => void; const owner = questionBankScope()!; let pending: Promise<unknown>;
  if (kind === "read") { jest.mocked(api.get).mockImplementation(() => new Promise(resolve => { finish = resolve; })); pending = getSocialFeed(owner); }
  else { jest.mocked(request).mockImplementation(() => new Promise(resolve => { finish = resolve; })); pending = writeSocial(owner, { kind: "createPost", body: body() }); }
  useAuthStore.setState({ user: null }); finish(kind === "read" ? { items: [] } : post()); await expect(pending).rejects.toMatchObject({ code: "SESSION_CHANGED" });
});
test("same account new session cannot reuse feed key", () => {
  const before = socialKeys.feed(questionBankScope()); jest.mocked(getAuthSessionVersion).mockReturnValue(2); expect(socialKeys.feed(questionBankScope())).not.toEqual(before);
});
test("a stale owner cannot issue feed reads or post writes", async () => {
  const owner = questionBankScope()!; useAuthStore.setState({ user: null });
  await expect(getSocialFeed(owner)).rejects.toMatchObject({ code: "SESSION_CHANGED" }); await expect(writeSocial(owner, { kind: "createPost", body: body() })).rejects.toMatchObject({ code: "SESSION_CHANGED" });
  expect(api.get).not.toHaveBeenCalled(); expect(request).not.toHaveBeenCalled();
});
test("media validates GIF, >4MB and total images before presign", async () => {
  expect(() => validateSocialImage({ fileName: "a.GIF" })).toThrow("GIF"); expect(() => validateSocialImage({}, 4 * 1024 * 1024 + 1)).toThrow("4 MB");
  await expect(pickAndUploadPostImage(questionBankScope()!, 4)).rejects.toThrow("4 ảnh"); expect(uploadMediaItems).not.toHaveBeenCalled();
});
test("image picker cancellation does not upload; valid POST image must be verified", async () => {
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({ canceled: true, assets: null });
  await expect(pickAndUploadPostImage(questionBankScope()!, 0)).resolves.toBeNull(); expect(uploadMediaItems).not.toHaveBeenCalled();
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({ canceled: false, assets: [{ uri: "file:///a.png", mimeType: "image/png", fileName: "a.png", fileSize: 3, width: 10, height: 20 }] });
  const original = global.fetch; global.fetch = jest.fn().mockResolvedValue({ blob: () => Promise.resolve(new Blob(["abc"], { type: "image/png" })) });
  jest.mocked(uploadMediaItems).mockResolvedValue([{ key: "images/a.png", url: "https://example.org/a.png" }]);
  try {
    await expect(pickAndUploadPostImage(questionBankScope()!, 1)).resolves.toMatchObject({ key: "images/a.png", url: "https://example.org/a.png", type: "IMAGE", width: 10, height: 20 });
    expect(uploadMediaItems).toHaveBeenCalledWith([expect.objectContaining({ purpose: "POST", content_type: "image/png" })], { existingPostImages: 1, verify: true, signal: undefined });
  } finally { global.fetch = original; }
});
test("failed media verification never returns an attachment or creates a post", async () => {
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({ canceled: false, assets: [{ uri: "file:///a.png", mimeType: "image/png", fileSize: 3, width: 10, height: 10 }] });
  const original = global.fetch; global.fetch = jest.fn().mockResolvedValue({ blob: () => Promise.resolve(new Blob(["abc"], { type: "image/png" })) });
  jest.mocked(uploadMediaItems).mockRejectedValue(new Error("Verify failed"));
  try { await expect(pickAndUploadPostImage(questionBankScope()!, 0)).rejects.toThrow("Verify failed"); expect(request).not.toHaveBeenCalled(); }
  finally { global.fetch = original; }
});
test("account switch while picking prevents any presign/upload", async () => {
  let finish!: (value: ImagePicker.ImagePickerResult) => void;
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const pending = pickAndUploadPostImage(questionBankScope()!, 0); useAuthStore.setState({ user: { ...user, userId: 88 } });
  finish({ canceled: false, assets: [{ uri: "file:///a.png", width: 1, height: 1, mimeType: "image/png" }] });
  await expect(pending).rejects.toMatchObject({ code: "SESSION_CHANGED" }); expect(uploadMediaItems).not.toHaveBeenCalled();
});
test("lecturer-note permission never grants post ownership", async () => {
  jest.mocked(api.get).mockResolvedValue({ ...post(), can_edit_lecturer_note: true, author: { user_id: 99 } });
  await expect(writeSocial(questionBankScope()!, { kind: "deletePost", postId: 11 })).rejects.toMatchObject({ status: 403 });
  expect(request).not.toHaveBeenCalled(); expect(postSchema.parse({ can_edit_lecturer_note: true }).can_edit_lecturer_note).toBe(true);
});

const pickedAsset = (index: number) => ({ uri: `file:///photo-${index}.png`, mimeType: "image/png", fileName: `photo-${index}.png`, fileSize: 3, width: 100 + index, height: 80 });
test("multi-select uses remaining capacity and uploads/verifies the ordered batch together", async () => {
  const assets = [pickedAsset(1), pickedAsset(2), pickedAsset(3)];
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({ canceled: false, assets });
  const fetchMock = jest.spyOn(globalThis, "fetch").mockResolvedValue({ blob: async () => new Blob(["abc"], { type: "image/png" }) } as Response);
  const urls = assets.map((_, index) => `https://example.org/photo-${index}.png`); jest.mocked(uploadMediaItems).mockResolvedValue(urls.map((url, i) => ({ key: `images/${i}`, url })));
  try {
    const result = await pickAndUploadPostImages(questionBankScope()!, 1);
    expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalledWith(expect.objectContaining({ allowsMultipleSelection: true, selectionLimit: 3, orderedSelection: true, allowsEditing: false }));
    expect(uploadMediaItems).toHaveBeenCalledTimes(1); expect(jest.mocked(uploadMediaItems).mock.calls[0]![0]).toHaveLength(3);
    expect(uploadMediaItems).toHaveBeenCalledWith(expect.any(Array), { existingPostImages: 1, verify: true, signal: undefined });
    expect(result.map(item => item.url)).toEqual(urls); expect(result.map(item => item.width)).toEqual([101, 102, 103]); expect(request).not.toHaveBeenCalled();
  } finally { fetchMock.mockRestore(); }
});

test("multi-select cancellation and a full post never upload or create attachments", async () => {
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({ canceled: true, assets: null });
  await expect(pickAndUploadPostImages(questionBankScope()!, 0)).resolves.toEqual([]);
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockClear();
  await expect(pickAndUploadPostImages(questionBankScope()!, 4)).rejects.toThrow("4 ảnh");
  expect(ImagePicker.launchImageLibraryAsync).not.toHaveBeenCalled(); expect(uploadMediaItems).not.toHaveBeenCalled();
});

test.each(["too-many", "gif", "size"])("invalid %s batch fails before reading or uploading any selected file", async reason => {
  const assets = [pickedAsset(1), pickedAsset(2)];
  if (reason === "gif") assets[1]!.fileName = "photo.GIF";
  if (reason === "size") assets[1]!.fileSize = 4 * 1024 * 1024 + 1;
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({ canceled: false, assets });
  const fetchMock = jest.spyOn(globalThis, "fetch");
  try {
    await expect(pickAndUploadPostImages(questionBankScope()!, reason === "too-many" ? 3 : 0)).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled(); expect(uploadMediaItems).not.toHaveBeenCalled(); expect(request).not.toHaveBeenCalled();
  } finally { fetchMock.mockRestore(); }
});

test("invalid bytes in a later image prevent presigning the entire batch", async () => {
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({ canceled: false, assets: [pickedAsset(1), pickedAsset(2)] });
  const fetchMock = jest.spyOn(globalThis, "fetch").mockResolvedValueOnce({ blob: async () => new Blob(["abc"], { type: "image/png" }) } as Response)
    .mockResolvedValueOnce({ blob: async () => ({ type: "image/png", size: 4 * 1024 * 1024 + 1 }) } as Response);
  try { await expect(pickAndUploadPostImages(questionBankScope()!, 0)).rejects.toThrow("4 MB"); expect(uploadMediaItems).not.toHaveBeenCalled(); }
  finally { fetchMock.mockRestore(); }
});

test.each(["verify", "missing-url"])("batch %s failure never returns a partial selection", async reason => {
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({ canceled: false, assets: [pickedAsset(1), pickedAsset(2)] });
  const fetchMock = jest.spyOn(globalThis, "fetch").mockResolvedValue({ blob: async () => new Blob(["abc"], { type: "image/png" }) } as Response);
  if (reason === "verify") jest.mocked(uploadMediaItems).mockRejectedValue(new Error("Verify failed"));
  else jest.mocked(uploadMediaItems).mockResolvedValue([{ key: "images/only-one.png", url: "https://example.org/only-one.png" }]);
  try { await expect(pickAndUploadPostImages(questionBankScope()!, 0)).rejects.toThrow(); expect(request).not.toHaveBeenCalled(); }
  finally { fetchMock.mockRestore(); }
});

test.each(["abort", "session"])("%s while reading a batch stops it before presign", async reason => {
  const abort = new AbortController(), owner = questionBankScope()!;
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({ canceled: false, assets: [pickedAsset(1), pickedAsset(2)] });
  const fetchMock = jest.spyOn(globalThis, "fetch").mockResolvedValue({ blob: async () => {
    if (reason === "abort") abort.abort(); else jest.mocked(getAuthSessionVersion).mockReturnValue(2);
    return new Blob(["abc"], { type: "image/png" });
  } } as Response);
  try { await expect(pickAndUploadPostImages(owner, 0, abort.signal)).rejects.toThrow(); expect(fetchMock).toHaveBeenCalledTimes(1); expect(uploadMediaItems).not.toHaveBeenCalled(); }
  finally { fetchMock.mockRestore(); }
});

test("camera choice remains single-photo and never opens the library multi-selector", async () => {
  jest.mocked(ImagePicker.requestCameraPermissionsAsync).mockResolvedValue({ granted: true } as any);
  jest.mocked(ImagePicker.launchCameraAsync).mockResolvedValue({ canceled: false, assets: [pickedAsset(1)] });
  jest.mocked(uploadMediaItems).mockResolvedValue([{ key: "images/camera.png", url: "https://example.org/camera.png" }]);
  const fetchMock = jest.spyOn(globalThis, "fetch").mockResolvedValue({ blob: async () => new Blob(["abc"], { type: "image/png" }) } as Response);
  try {
    await expect(pickAndUploadPostImages(questionBankScope()!, 2, undefined, "camera")).resolves.toHaveLength(1);
    expect(ImagePicker.launchImageLibraryAsync).not.toHaveBeenCalled(); expect(ImagePicker.launchCameraAsync).toHaveBeenCalledTimes(1);
    expect(ImagePicker.launchCameraAsync).toHaveBeenCalledWith(expect.not.objectContaining({ allowsMultipleSelection: true }));
  } finally { fetchMock.mockRestore(); }
});

test.each(["POST", "SESSION", "QUESTION", "BADGE_AWARD"] as const)("uses the %s target in read and mutations", async type => {
  const owner = questionBankScope()!;
  const target = { type, id: 56 };
  const parent = { ...comment(), target_type: type, target_id: 56 };
  const mediaUrl = "https://example.org/new.png";
  jest.mocked(api.get).mockResolvedValue({ items: [parent] });
  jest.mocked(request).mockResolvedValue(parent);
  await expect(getComments(owner, target)).resolves.toMatchObject({ items: [parent] });
  expect(api.get).toHaveBeenCalledWith("/comments", { target_type: type, target_id: 56, sort: "newest", limit: 20 }, { signal: undefined });
  await writeSocial(owner, { kind: "comment", target, parent, content: "", mediaUrl });
  expect(request).toHaveBeenLastCalledWith("/comments", { method: "POST", body: { target_type: type, target_id: 56, parent_comment_id: 22, content: "", media_url: mediaUrl }, skipRefresh: true });
  await writeSocial(owner, { kind: "updateComment", target, comment: parent, content: "Edited", mediaUrl });
  expect(request).toHaveBeenLastCalledWith("/comments/22", { method: "PUT", body: { content: "Edited", media_url: mediaUrl }, skipRefresh: true });
  await writeSocial(owner, { kind: "deleteComment", target, comment: parent });
  expect(request).toHaveBeenLastCalledWith("/comments/22", { method: "DELETE", body: undefined, skipRefresh: true });
});

test("rejects replies to unavailable parents or another target before POST", async () => {
  for (const parent of [{ ...comment(), target_type: "SESSION" }, { ...comment(), target_id: 99 }, { ...comment(), hidden: true }, { ...comment(), deleted: true }]) {
    await expect(writeSocial(questionBankScope()!, { kind: "comment", target: commentTarget, parent, content: "Reply" })).rejects.toMatchObject({ status: 403 });
  }
  expect(request).not.toHaveBeenCalled();
});

test("redacts hidden/deleted rows and retains nested replies while excluding other targets", async () => {
  const nested = { comment_id: 23, parent_comment_id: 22, content: "Visible reply" };
  jest.mocked(api.get).mockResolvedValue({ items: [
    { ...comment(), hidden: true, replies: [nested, { ...nested, target_type: "QUESTION" }] },
    { ...comment(), comment_id: 24, deleted: true },
  ] });
  const result = await getComments(questionBankScope()!, commentTarget);
  expect(result.items).toMatchObject([
    { hidden: true, content: null, media_url: null, replies: [nested] },
    { deleted: true, content: null, media_url: null },
  ]);
  expect(result.items?.[0]?.deleted).toBeUndefined();
});

test("updating text preserves the existing attachment by omitting media_url", async () => {
  const saved = comment();
  jest.mocked(request).mockResolvedValue(saved);
  await writeSocial(questionBankScope()!, { kind: "updateComment", target: commentTarget, comment: saved, content: "" });
  expect(request).toHaveBeenLastCalledWith("/comments/22", { method: "PUT", body: { content: "" }, skipRefresh: true });
});

test.each(["SESSION", "QUESTION", "BADGE_AWARD"] as const)("reaction toggle sends the exact %s contract", async type => {
  const owner = questionBankScope()!;
  jest.mocked(request).mockResolvedValue({ my_reaction: "LOVE", reaction_counts: { LOVE: 2, WOW: 1 }, total_count: 3 });
  await expect(writeSocial(owner, { kind: "reaction", target: { type, id: 93 }, reaction: "LOVE" })).resolves.toMatchObject({ data: { total_count: 3 } });
  expect(request).toHaveBeenCalledWith("/react", { method: "POST", body: { target_type: type, target_id: 93, reaction_type: "LOVE" }, skipRefresh: true });
});

test("reaction response caches track add, switch, missing fields and removal per target", () => {
  const owner = questionBankScope()!;
  const session = { type: "SESSION", id: 11 } as const, question = { type: "QUESTION", id: 11 } as const;
  function ack(target: typeof session | typeof question, reaction: "LIKE" | "WOW" | "LOVE", data: import("../src/features/social/model").ReactionResponse) {
    recordSocialSuccess({ kind: "reaction", data }, { owner, action: { kind: "reaction", target, reaction } });
  }
  ack(session, "LIKE", { my_reaction: "LIKE", total_count: 7, reaction_counts: { LIKE: 5, WOW: 2 } });
  ack(question, "LOVE", { my_reaction: "LOVE", total_count: 1, reaction_counts: { LOVE: 1 } });
  ack(session, "WOW", { my_reaction: "WOW", total_count: 7, reaction_counts: { LIKE: 4, WOW: 3 } });
  const sessionKey = socialKeys.reactions(owner, session);
  expect(queryClient.getQueryData(sessionKey)).toEqual({ my_reaction: "WOW", total_count: 7, reaction_counts: { LIKE: 4, WOW: 3 } });
  ack(session, "WOW", { total_count: 6 });
  expect(queryClient.getQueryData(sessionKey)).toMatchObject({ my_reaction: "WOW", total_count: 6 });
  ack(session, "WOW", { my_reaction: null, total_count: 6, reaction_counts: { LIKE: 4, WOW: 2 } });
  expect(queryClient.getQueryData(sessionKey)).toEqual({ my_reaction: null, total_count: 6, reaction_counts: { LIKE: 4, WOW: 2 } });
  expect(queryClient.getQueryData(socialKeys.reactions(owner, question))).toEqual({ my_reaction: "LOVE", total_count: 1, reaction_counts: { LOVE: 1 } });
});

test("reaction toggles in flight for one target block duplicates while other types can proceed independently", async () => {
  const owner = questionBankScope()!;
  const session = { kind: "reaction", target: { type: "SESSION", id: 1 }, reaction: "LIKE" } as const;
  let finish!: (value: unknown) => void;
  jest.mocked(request).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  jest.mocked(request).mockResolvedValueOnce({ my_reaction: "WOW", total_count: 1 });
  const first = writeSocial(owner, session);
  await expect(writeSocial(owner, { ...session, reaction: "LOVE" })).rejects.toThrow();
  await writeSocial(owner, { ...session, target: { type: "QUESTION", id: 1 }, reaction: "WOW" });
  finish({ my_reaction: "LIKE", total_count: 1 });
  await first;
  expect(request).toHaveBeenCalledTimes(2);
});

test.each([400, 401, 404])("reaction propagates HTTP %s and submits only once", async status => {
  jest.mocked(request).mockRejectedValueOnce(new ApiError(String(status), "Backend error", status));
  await expect(writeSocial(questionBankScope()!, { kind: "reaction", target: { type: "QUESTION", id: 55 }, reaction: "WOW" })).rejects.toMatchObject({ status });
  expect(request).toHaveBeenCalledTimes(1);
});
