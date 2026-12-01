jest.mock("@/api/client", () => {
  class ApiError extends Error { code: string; status: number; constructor(code: string, message: string, status: number) { super(message); this.code = code; this.status = status; } }
  return { ApiError, api: { get: jest.fn(), post: jest.fn(), put: jest.fn() }, request: jest.fn() };
});
jest.mock("@/store/auth.store", () => {
  const { create } = jest.requireActual<typeof import("zustand")>("zustand");
  return { getAuthSessionVersion: jest.fn(() => 1), useAuthStore: create(() => ({ user: null, hydrated: true })) };
});
jest.mock("@/store/network.store", () => ({ OfflineError: class extends Error {} }));
jest.mock("../src/features/chat/realtime.adapter", () => ({ chatRealtimeAdapter: { sendText: jest.fn() } }));
jest.mock("expo-image-picker", () => ({ launchImageLibraryAsync: jest.fn(), requestCameraPermissionsAsync: jest.fn(), launchCameraAsync: jest.fn() }));
jest.mock("@/api/media", () => ({ uploadMediaItems: jest.fn() }));
import { api, ApiError, request } from "@/api/client";
import { useAuthStore } from "@/store/auth.store";
import { questionBankScope } from "../src/features/questionbank/selection.store";
import { countWords } from "../src/features/social/content";
import { postWriteSchema, commentWriteSchema } from "../src/features/social/model";
import { getPostCollection, writeSocial } from "../src/features/social/service";
import { reportPost } from "../src/features/social/report";
import { getDuplicateMatches, getReviewable, getReview, writeReview } from "../src/features/review/service";
import { changedReviewFields, questionWarnings, reviewDraft } from "../src/features/review/model";
import { invalidateReview } from "../src/features/review/queries";
import { queryClient } from "@/api/query-client";
import { canDisplayCachedRead } from "@/api/cache-access";
import { assertNotBlocked, mutateRelationship } from "../src/features/relationships/service";
import { recordBlock, reconcileBlockList, useBlockState } from "../src/features/relationships/block-state";
import { sendText, confirmTextAttempt, UnconfirmedMessageError } from "../src/features/chat/send";
import { chatRealtimeAdapter } from "../src/features/chat/realtime.adapter";
import { getMessages, writeChat } from "../src/features/chat/service";
import { pickAndUploadCommentImage, pickAndUploadPostImage, pickAndUploadQuestionImage } from "../src/features/social/media";
import { uploadMediaItems } from "@/api/media";
import * as Picker from "expo-image-picker";
const user = { userId: 1, role: "STUDENT" as const, fullName: "Test", username: "test" };
const review = () => ({ session_status: "REVIEWING", items: [{ question_id: 21, content: "Question", status: "PENDING" }], duplicate_warnings: [] });
const scope = () => questionBankScope()!;
const message = { message_id: 11, sender_id: 1, message_type: "TEXT", content: "Hello", revoked: false };
const page = (messages: unknown[] = []) => ({ conversation_id: 4, conversation_type: "GROUP", messages, pagination: { has_next: false } });
beforeEach(() => {
  jest.resetAllMocks(); useAuthStore.setState({ user }); useBlockState.setState({ owner: null, blocked: {} });
  queryClient.clear();
  jest.mocked(api.get).mockImplementation(async path => path === "/blocks" ? { items: [], pagination: { has_next: false } } : path === "/posts/3" ? { post_id: 3, author: { user_id: 2 } } : path.startsWith("/lecturer/sessions/") ? review() : path.endsWith("/members") ? [{ user_id: 1 }, { user_id: 2 }] : page());
  jest.mocked(api.post).mockResolvedValue(null); jest.mocked(request).mockResolvedValue({});
});
afterAll(() => queryClient.clear());

test("review invalidates its own list/detail and exams, without touching another account", async () => {
  const owner = scope(); for (const key of [["review", owner, "list"], ["review", owner, "detail", 10], ["exams", owner, "list"], ["practice", owner, "catalog"], ["review", "other", "list"]]) queryClient.setQueryData(key, {});
  await invalidateReview(owner);
  expect(queryClient.getQueryState(["review", owner, "detail", 10])?.isInvalidated).toBe(true); expect(queryClient.getQueryState(["exams", owner, "list"])?.isInvalidated).toBe(true);
  expect(queryClient.getQueryState(["review", "other", "list"])?.isInvalidated).toBe(false);
  expect(queryClient.getQueryState(["practice", owner, "catalog"])?.isInvalidated).toBe(true);
  useAuthStore.setState({ user: null }); queryClient.setQueryData(["review", "other", "list"], {}); await invalidateReview(owner); expect(queryClient.getQueryState(["review", "other", "list"])?.isInvalidated).toBe(false);
});

test("500 words counts whitespace and Unicode words, with the 500/501 boundary for both forms", () => {
  expect(countWords("  câu\n hỏi\t thử  ")).toBe(3); expect(countWords("\n\t")).toBe(0);
  for (const [size, valid] of [[500, true], [501, false]] as const) {
    const content = Array(size).fill("câu").join(" ");
    expect(postWriteSchema.safeParse({ content, visibility: "PUBLIC" }).success).toBe(valid);
    expect(commentWriteSchema.safeParse({ content }).success).toBe(valid);
  }
});
test("overlong create/edit post/comment is rejected before any write", async () => {
  const content = Array(501).fill("word").join(" "); const owner = scope();
  jest.mocked(api.get).mockResolvedValue({ post_id: 3, author: { user_id: 1 } });
  for (const action of [{ kind: "createPost", body: { content, visibility: "PUBLIC" } }, { kind: "updatePost", postId: 3, body: { content, visibility: "PUBLIC" } }, { kind: "comment", target: { type: "POST", id: 3 }, content }, { kind: "updateComment", target: { type: "POST", id: 3 }, content, comment: { comment_id: 2, target_type: "POST", target_id: 3, author: { user_id: 1 } } }] as const) await expect(writeSocial(owner, action)).rejects.toThrow("500 từ");
  expect(request).not.toHaveBeenCalled();
});
test("report sends only the real Swagger enum/target and never retries POST", async () => {
  jest.mocked(api.post).mockResolvedValue({ report_id: 9, target_id: 3, target_type: "POST", status: "PENDING" });
  await expect(reportPost(scope(), { target_type: "POST", target_id: 3, violation_type: "HATE_STATEMENT", description: "Reason" })).resolves.toMatchObject({ report_id: 9 });
  expect(api.post).toHaveBeenCalledWith("/report", { target_type: "POST", target_id: 3, violation_type: "HATE_STATEMENT", description: "Reason" }, { skipRefresh: true });
  expect(api.post).toHaveBeenCalledTimes(1);
});
test("report rejects self, unsupported enums and wrong target responses", async () => {
  const body = { target_type: "POST" as const, target_id: 3, violation_type: "SPAM" as const };
  jest.mocked(api.get).mockResolvedValueOnce({ post_id: 3, author: { user_id: 1 } }); await expect(reportPost(scope(), body)).rejects.toThrow("chính mình");
  await expect(reportPost(scope(), { ...body, violation_type: "HATE_SPEECH" as any })).rejects.toThrow(); expect(api.post).not.toHaveBeenCalled();
  jest.mocked(api.post).mockResolvedValue({ target_id: 4 }); await expect(reportPost(scope(), body)).rejects.toMatchObject({ code: "UNCERTAIN" });
});
test("review denies students and invalidates a lecturer's old session before any API call", async () => {
  const owner = scope();
  await expect(getReviewable(owner)).rejects.toMatchObject({ status: 403 });
  await expect(writeReview(owner, 10, { kind: "complete" })).rejects.toMatchObject({ status: 403 });
  useAuthStore.setState({ user: null });
  await expect(getReview(owner, 10)).rejects.toMatchObject({ code: "SESSION_CHANGED" });
  expect(api.get).not.toHaveBeenCalled(); expect(api.post).not.toHaveBeenCalled();
});
test("review list maps cursor and preserves warnings and read-only RESOLVED state", async () => {
  useAuthStore.setState({ user: { ...user, role: "LECTURER" } });
  jest.mocked(api.get).mockResolvedValueOnce({ items: [{ session_id: 10, class_code: "L1", author: { user_id: 2 } }], pagination: { after: 10, has_next: true } });
  expect((await getReviewable(scope(), 20)).pagination?.after).toBe(10); expect(api.get).toHaveBeenLastCalledWith("/lecturer/sessions/reviewable", { limit: 10, after: 20 }, { signal: undefined });
  jest.mocked(api.get).mockResolvedValue({ ...review(), session_status: "RESOLVED" });
  await expect(writeReview(scope(), 10, { kind: "approve", questionIds: [21] })).rejects.toMatchObject({ status: 409 }); expect(api.post).not.toHaveBeenCalled();
});
test("approve/reject/complete use exact DTOs after checking question membership", async () => {
  useAuthStore.setState({ user: { ...user, role: "LECTURER" } }); jest.mocked(api.post).mockResolvedValue({ points_earned: 0 });
  await writeReview(scope(), 10, { kind: "approve", questionIds: [21] });
  expect(api.post).toHaveBeenLastCalledWith("/lecturer/sessions/approve", { question_ids: [21] }, { skipRefresh: true });
  await writeReview(scope(), 10, { kind: "reject", body: { question_ids: [21], rejection_code: "OTHER", reason: "Feedback" } });
  expect(api.post).toHaveBeenLastCalledWith("/lecturer/sessions/reject", { question_ids: [21], rejection_code: "OTHER", reason: "Feedback" }, { skipRefresh: true });
  await writeReview(scope(), 10, { kind: "complete" }); expect(api.post).toHaveBeenLastCalledWith("/lecturer/sessions/10/complete-review", undefined, { skipRefresh: true });
  await expect(writeReview(scope(), 10, { kind: "approve", questionIds: [999] })).rejects.toThrow("không thuộc"); expect(api.post).toHaveBeenCalledTimes(3);
});
test("review rejects bad response/network and discards a response after logout", async () => {
  useAuthStore.setState({ user: { ...user, role: "LECTURER" } });
  jest.mocked(api.get).mockResolvedValueOnce({ session_status: "UNKNOWN" }); await expect(getReview(scope(), 10)).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
  jest.mocked(api.get).mockRejectedValueOnce(new ApiError("NETWORK", "Offline", 0)); await expect(getReviewable(scope())).rejects.toMatchObject({ code: "NETWORK" });
  let finish!: (v: unknown) => void; jest.mocked(api.get).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  const pending = getReview(scope(), 10); useAuthStore.setState({ user: null }); finish(review()); await expect(pending).rejects.toMatchObject({ code: "SESSION_CHANGED" });
});

test("review filters and comparison reads use scoped routes and discard private fields", async () => {
  useAuthStore.setState({ user: { ...user, role: "LECTURER" } });
  const signal = new AbortController().signal;
  jest.mocked(api.get).mockResolvedValueOnce({ items: [{ session_id: 9, author: { full_name: "A8FC21", email: "private", user_id: 8 } }] });
  const page = await getReviewable(scope(), { course_class_id: 5, sort_by: "title", q: "  Đồ thị ", before: 19, limit: 1 }, signal);
  expect(api.get).toHaveBeenCalledWith("/lecturer/sessions/reviewable", { course_class_id: 5, sort_by: "title", q: "Đồ thị", before: 19, limit: 1 }, { signal });
  expect(page.items?.[0]?.author).toEqual({ full_name: "A8FC21" });
  await expect(getReviewable(scope(), { before: 1, after: 2 })).rejects.toThrow();
  const warning = { question_id: 21, question_index: 2, scope: "SAME_SESSION", kind: "EXACT", tier: "RULE_BASED",
    matched_snippet: "some text", similar_question_id: 3, hamming_distance: 0 };
  const item = { question_id: 21, source: "LLM", confidence_score: 3, quality_warning: "Long",
    edit_log: { actor_type: "LECTURER", before_state: { content: "Before", confidence_score: 3, options: { A: "Legacy" } } } };
  jest.mocked(api.get).mockResolvedValueOnce({ session_status: "REVIEWING", subject_id: 7, quality_warning: "Position",
    items: [item], duplicate_warnings: [warning, { question_index: 0, matched_snippet: "legacy" }, { question_id: 25, question_index: 0 }] });
  const detail = await getReview(scope(), 10, signal);
  expect(detail).toMatchObject({ subject_id: 7, quality_warning: "Position", items: [{ quality_warning: "Long", edit_log: { actor_type: "LECTURER" } }] });
  expect(JSON.stringify(detail)).not.toMatch(/confidence_score|"source"/);
  expect(detail.items[0]?.edit_log?.before_state).toEqual({ content: "Before" });
  expect(questionWarnings(detail.duplicate_warnings, detail.items[0]!, 0)).toEqual([warning, { question_index: 0, matched_snippet: "legacy" }]);
  jest.mocked(api.get).mockResolvedValueOnce([{ question_id: 3, content: "Match", options: [{ key: "A", is_correct: true }], explanation: "Why", source: "LLM" }]);
  const [match] = await getDuplicateMatches(scope(), 10, 21, signal);
  expect(api.get).toHaveBeenLastCalledWith("/lecturer/sessions/10/questions/21/duplicate-matches", undefined, { signal });
  expect(match).toEqual({ question_id: 3, content: "Match", options: [{ key: "A", is_correct: true }], explanation: "Why" });
});

test("review editor sends changed fields and preserves media and decisions", async () => {
  useAuthStore.setState({ user: { ...user, role: "LECTURER" } });
  await expect(writeReview(scope(), 10, { kind: "edit", questionId: 21, changes: { options: [] } })).rejects.toThrow();
  expect(api.get).not.toHaveBeenCalled();
  const initial = reviewDraft({ question_id: 21, topic_id: 8, correct_answer: "B", options: [
    { key: "A", text: "First", is_correct: false, media_id: 9 }, { key: "B", media_url: "https://example.org/b.png" }] });
  expect(changedReviewFields(initial, { ...initial, explanation: "Reason" })).toEqual({ explanation: "Reason" });
  const options = initial.options!.map(o => o.key === "A" ? { ...o, text: "Edited" } : o);
  const changes = changedReviewFields(initial, { ...initial, options, topic_id: undefined, auto_approve: false });
  jest.mocked(api.put).mockResolvedValueOnce({ question_id: 21, status: "PENDING", reviewed_by: 1 });
  await writeReview(scope(), 10, { kind: "edit", questionId: 21, changes });
  expect(api.put).toHaveBeenCalledWith("/lecturer/questions/21", { clear_topic: true, auto_approve: false, options: [
    { key: "A", text: "Edited", is_correct: false, media_id: 9 },
    { key: "B", text: "", is_correct: true, media_url: "https://example.org/b.png" }] }, { skipRefresh: true });
  await expect(writeReview(scope(), 10, { kind: "edit", questionId: 999, changes })).rejects.toThrow("không thuộc");
  jest.mocked(api.put).mockResolvedValueOnce({ question_id: 99 });
  await expect(writeReview(scope(), 10, { kind: "edit", questionId: 21, changes: { topic_id: 10 } })).rejects.toMatchObject({ code: "UNCERTAIN" });
  expect(api.put).toHaveBeenCalledTimes(2);
});

test("retry checks current eligibility and resolved completion can be repeated", async () => {
  useAuthStore.setState({ user: { ...user, role: "LECTURER" } });
  const item = { question_id: 21, status: "PENDING", duplicate_check_status: "NEEDS_REVIEW", can_retry_duplicate_check: true };
  jest.mocked(api.get).mockResolvedValueOnce({ ...review(), items: [item] });
  await writeReview(scope(), 10, { kind: "retry", questionId: 21 });
  expect(api.post).toHaveBeenCalledWith("/lecturer/questions/21/retry-duplicate-check", undefined, { skipRefresh: true });
  for (const q of [{ ...item, can_retry_duplicate_check: false }, { ...item, status: "APPROVED" }]) {
    jest.mocked(api.get).mockResolvedValueOnce({ ...review(), items: [q] });
    await expect(writeReview(scope(), 10, { kind: "retry", questionId: 21 })).rejects.toThrow("đủ điều kiện");
  }
  jest.mocked(api.get).mockResolvedValue({ session_status: "RESOLVED", items: [item] });
  await expect(writeReview(scope(), 10, { kind: "edit", questionId: 21, changes: { auto_approve: true } })).rejects.toMatchObject({ status: 409 });
  await writeReview(scope(), 10, { kind: "complete" });
  expect(api.post).toHaveBeenLastCalledWith("/lecturer/sessions/10/complete-review", undefined, { skipRefresh: true });
  expect(api.post).toHaveBeenCalledTimes(2);
  expect(api.put).not.toHaveBeenCalled();
});
test("block walks beyond the first page and rejects incomplete/cyclic pagination", async () => {
  jest.mocked(api.get).mockResolvedValueOnce({ items: [], pagination: { has_next: true, after: 2 } }).mockResolvedValueOnce({ items: [{ user_id: 2 }], pagination: { has_next: false } });
  await expect(assertNotBlocked(scope(), 2)).rejects.toMatchObject({ code: "BLOCKED" });
  useBlockState.setState({ owner: null, blocked: {} }); jest.mocked(api.get).mockResolvedValue({ items: [], pagination: { has_next: true, after: 2 } });
  await expect(assertNotBlocked(scope(), 2)).rejects.toMatchObject({ code: "BLOCK_UNKNOWN" });
});
test("block acknowledgement hides access and does not invent an extra unfriend request", async () => {
  jest.mocked(request).mockResolvedValue({ blocked: true, blocked_user_id: 2 });
  await mutateRelationship(scope(), 2, "block"); expect(useBlockState.getState().blocked[2]).toBe(true);
  expect(request).toHaveBeenCalledTimes(1); expect(request).toHaveBeenCalledWith("/blocks/2", { method: "POST", body: undefined, skipRefresh: true });
  jest.mocked(api.get).mockResolvedValue({ items: [{ user_id: 2 }], pagination: { has_next: false } });
  await expect(writeChat(scope(), { kind: "direct", targetUserId: 2 })).rejects.toMatchObject({ code: "BLOCKED" });
  useAuthStore.setState({ user: null }); expect(useBlockState.getState().blocked).toEqual({});
});

test("a stale local positive block is cleared only after a full server list confirms absence", async () => {
  recordBlock(scope(), 2, true);
  jest.mocked(api.get).mockResolvedValueOnce({ items: [{ user_id: 3 }], pagination: { has_next: true, after: 4 } }).mockResolvedValueOnce({ items: [], pagination: { has_next: false } });
  await expect(assertNotBlocked(scope(), 2)).resolves.toBeUndefined(); expect(useBlockState.getState().blocked[2]).toBeUndefined();
  expect(api.get).toHaveBeenCalledTimes(2);
});

test("unblocking permits a fresh direct request without restoring friendship or changing another user's block", async () => {
  recordBlock(scope(), 2, true); recordBlock(scope(), 3, true);
  jest.mocked(request).mockResolvedValueOnce({ unblocked_user_id: 2, blocked: false }).mockResolvedValueOnce({ conversation_id: 4, type: "DIRECT" });
  await mutateRelationship(scope(), 2, "unblock");
  jest.mocked(api.get).mockResolvedValue({ items: [{ user_id: 3 }], pagination: { has_next: false } });
  await expect(writeChat(scope(), { kind: "direct", targetUserId: 2 })).resolves.toMatchObject({ data: { conversation_id: 4 } });
  expect(useBlockState.getState().blocked[2]).toBeUndefined(); expect(useBlockState.getState().blocked[3]).toBe(true);
  expect(jest.mocked(request).mock.calls.map(call => call[0])).toEqual(["/blocks/2", "/conversations/direct"]);
});

test.each([true, false])("a delayed block-list response cannot restore an entry after unblock (cached: %s)", async cached => {
  recordBlock(scope(), 2, cached); let finish!: (value: unknown) => void;
  jest.mocked(api.get).mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  const check = assertNotBlocked(scope(), 2);
  jest.mocked(request).mockResolvedValueOnce({ unblocked_user_id: 2, blocked: false }); await mutateRelationship(scope(), 2, "unblock");
  finish({ items: [{ user_id: 2 }], pagination: { has_next: false } });
  await expect(check).rejects.toMatchObject({ code: "BLOCK_UNKNOWN" }); expect(useBlockState.getState().blocked[2]).toBeUndefined();
});

test("failed block verification retains cached protection and never creates a conversation", async () => {
  recordBlock(scope(), 2, true); jest.mocked(api.get).mockRejectedValueOnce(new ApiError("NETWORK", "Offline", 0));
  await expect(writeChat(scope(), { kind: "direct", targetUserId: 2 })).rejects.toMatchObject({ code: "NETWORK" });
  expect(useBlockState.getState().blocked[2]).toBe(true); expect(request).not.toHaveBeenCalled();
});

test("missing IDs cannot be treated as absence or clear a known block", async () => {
  recordBlock(scope(), 2, true); jest.mocked(api.get).mockResolvedValueOnce({ items: [{}], pagination: { has_next: false } });
  await expect(assertNotBlocked(scope(), 2)).rejects.toMatchObject({ code: "BLOCK_UNKNOWN" });
  expect(useBlockState.getState().blocked[2]).toBe(true);
});

test("complete snapshots reconcile remote unblock while stale snapshots cannot undo a newer local block", () => {
  const owner = scope(); recordBlock(owner, 2, true); const before = useBlockState.getState().revision;
  recordBlock(owner, 3, true); reconcileBlockList(owner, [], before);
  expect(useBlockState.getState().blocked).toEqual({ 2: true, 3: true });
  reconcileBlockList(owner, [3], useBlockState.getState().revision); expect(useBlockState.getState().blocked).toEqual({ 3: true });
  useAuthStore.setState({ user: null }); reconcileBlockList(owner, [2], useBlockState.getState().revision);
  expect(useBlockState.getState().blocked).toEqual({});
});
test("a direct history response cannot expose content for a blocked peer", async () => {
  jest.mocked(api.get).mockImplementation(async path => path.endsWith("/messages") ? { ...page([message]), conversation_type: "DIRECT" } : path.endsWith("/members") ? [{ user_id: 1 }, { user_id: 2 }] : { items: [{ user_id: 2 }], pagination: { has_next: false } });
  await expect(getMessages(scope(), 4)).rejects.toMatchObject({ code: "BLOCKED" });
});
test("text send waits for a newly persisted matching message, not a publish call", async () => {
  jest.mocked(api.get).mockResolvedValueOnce(page([{ ...message, message_id: 10 }])).mockResolvedValueOnce(page([message]));
  await expect(sendText(scope(), 4, " Hello ")).resolves.toMatchObject({ message_id: 11 });
  expect(chatRealtimeAdapter.sendText).toHaveBeenCalledTimes(1); expect(chatRealtimeAdapter.sendText).toHaveBeenCalledWith(4, "Hello");
});
test("publish without persistence becomes uncertain and is never automatically resent", async () => {
  jest.useFakeTimers();
  try {
    const pending = sendText(scope(), 4, "Hello"); const checked = expect(pending).rejects.toBeInstanceOf(UnconfirmedMessageError);
    await jest.runAllTimersAsync(); await checked; expect(chatRealtimeAdapter.sendText).toHaveBeenCalledTimes(1);
  } finally { jest.useRealTimers(); }
});
test("confirmation excludes old IDs, other senders, different text and ambiguous matches", async () => {
  const attempt = { owner: scope(), conversationId: 4, senderId: 1, content: "Hello", afterId: 10 };
  for (const messages of [[{ ...message, message_id: 10 }], [{ ...message, sender_id: 2 }], [{ ...message, content: "Other" }], [message, { ...message, message_id: 12 }]]) { jest.mocked(api.get).mockResolvedValueOnce(page(messages)); await expect(confirmTextAttempt(attempt)).resolves.toBeNull(); }
});
test("disconnected, offline or changed session never creates a local delivered message", async () => {
  jest.mocked(chatRealtimeAdapter.sendText).mockImplementationOnce(() => { throw new Error("Disconnected"); }); await expect(sendText(scope(), 4, "Hello")).rejects.toThrow("Disconnected");
  jest.mocked(api.get).mockRejectedValueOnce(new ApiError("NETWORK", "Offline", 0)); await expect(sendText(scope(), 4, "Hello")).rejects.toMatchObject({ code: "NETWORK" });
  const old = scope(); useAuthStore.setState({ user: { ...user, userId: 2 } }); await expect(sendText(old, 4, "Hello")).rejects.toMatchObject({ code: "SESSION_CHANGED" }); expect(chatRealtimeAdapter.sendText).toHaveBeenCalledTimes(1);
});
test("camera denial/cancel never uploads and question images use QUESTION with verification", async () => {
  jest.mocked(Picker.requestCameraPermissionsAsync).mockResolvedValue({ granted: false } as any);
  await expect(pickAndUploadPostImage(scope(), 0, undefined, "camera")).rejects.toThrow("camera"); expect(Picker.launchCameraAsync).not.toHaveBeenCalled();
  jest.mocked(Picker.requestCameraPermissionsAsync).mockResolvedValue({ granted: true } as any); jest.mocked(Picker.launchCameraAsync).mockResolvedValue({ canceled: true, assets: null });
  await expect(pickAndUploadPostImage(scope(), 0, undefined, "camera")).resolves.toBeNull(); expect(uploadMediaItems).not.toHaveBeenCalled();
  jest.mocked(Picker.launchImageLibraryAsync).mockResolvedValue({ canceled: false, assets: [{ uri: "file:///test.png", mimeType: "image/png", fileSize: 3, width: 5, height: 5 }] });
  const original = global.fetch; global.fetch = jest.fn().mockResolvedValue({ blob: async () => new Blob(["abc"], { type: "image/png" }) }); jest.mocked(uploadMediaItems).mockResolvedValue([{ key: "images/image.png", url: "https://example.invalid/image.png" }]);
  try { await expect(pickAndUploadQuestionImage(scope())).resolves.toMatchObject({ url: "https://example.invalid/image.png" }); expect(uploadMediaItems).toHaveBeenCalledWith([expect.objectContaining({ purpose: "QUESTION" })], { verify: true, signal: undefined, existingPostImages: 0 }); } finally { global.fetch = original; }
});

test("comment image uses the shared verified upload with COMMENT purpose", async () => {
  jest.mocked(Picker.launchImageLibraryAsync).mockResolvedValue({ canceled: false, assets: [{ uri: "file:///comment.png", mimeType: "image/png", width: 10, height: 10 }] });
  jest.mocked(uploadMediaItems).mockResolvedValue([{ key: "images/comment.png", url: "https://example.invalid/comment.png" }]);
  const fetch = jest.spyOn(globalThis, "fetch").mockResolvedValue({ blob: async () => new Blob(["abc"], { type: "image/png" }) } as Response);
  try {
    const signal = new AbortController().signal;
    await expect(pickAndUploadCommentImage(scope(), signal)).resolves.toMatchObject({ url: "https://example.invalid/comment.png" });
    expect(uploadMediaItems).toHaveBeenCalledWith([expect.objectContaining({ purpose: "COMMENT", content_type: "image/png" })], { verify: true, signal, existingPostImages: 0 });
    jest.mocked(uploadMediaItems).mockRejectedValueOnce(new Error("Ảnh tải lên thất bại"));
    await expect(pickAndUploadCommentImage(scope(), signal)).rejects.toThrow("Ảnh tải lên thất bại");
  } finally { fetch.mockRestore(); }
});

test("block verification walks an opaque cursor unchanged and stops on explicit null", async () => {
  const cursor = "2026-11-19T00:00:00Z|42";
  recordBlock(scope(), 2, true);
  jest.mocked(api.get).mockResolvedValueOnce({ items: [], next_cursor: cursor })
    .mockResolvedValueOnce({ items: [{ user_id: 3 }], next_cursor: null, pagination: { has_next: true, after: 4 } });
  await expect(assertNotBlocked(scope(), 2)).resolves.toBeUndefined();
  expect(api.get).toHaveBeenNthCalledWith(1, "/blocks", { limit: 20 }, { signal: undefined });
  expect(api.get).toHaveBeenNthCalledWith(2, "/blocks", { limit: 20, cursor }, { signal: undefined });
  expect(useBlockState.getState().blocked[2]).toBeUndefined();
});

test.each([{ pagination: { has_next: true } }, { pagination: { has_next: true, after: 2 } }, { next_cursor: "opaque|2" }])(
  "incomplete block metadata %j never clears a known block or allows a protected read",
  async page => {
    recordBlock(scope(), 2, true);
    jest.mocked(api.get).mockResolvedValue({ items: [], ...page });
    await expect(getPostCollection(scope(), { kind: "user", userId: 2 })).rejects.toMatchObject({ code: "BLOCK_UNKNOWN" });
    await expect(writeChat(scope(), { kind: "direct", targetUserId: 2 })).rejects.toMatchObject({ code: "BLOCK_UNKNOWN" });
    expect(jest.mocked(api.get).mock.calls.every(([path]) => path === "/blocks")).toBe(true);
    expect(useBlockState.getState().blocked[2]).toBe(true);
    expect(request).not.toHaveBeenCalled();
  },
);

test("block-list failure hides cached protected data without turning a generic 403 into a block", async () => {
  jest.mocked(api.get).mockRejectedValueOnce(new ApiError("ACCESS_DENIED", "Forbidden", 403));
  await expect(getPostCollection(scope(), { kind: "user", userId: 2 })).rejects.toMatchObject({
    code: "ACCESS_DENIED", status: 403, blockVerificationFailed: true,
  });
  expect(useBlockState.getState().blocked[2]).toBeUndefined();

  jest.mocked(api.get).mockResolvedValueOnce({ ...page([message]), conversation_type: "DIRECT" })
    .mockRejectedValueOnce(new ApiError("NETWORK", "Offline", 0));
  const error = await getMessages(scope(), 4).catch(reason => reason);
  expect(error).toMatchObject({ code: "NETWORK", blockVerificationFailed: true });
  expect(canDisplayCachedRead(error)).toBe(false);
});
