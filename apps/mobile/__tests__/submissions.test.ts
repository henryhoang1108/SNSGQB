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
jest.mock("@/store/network.store", () => ({ OfflineError: class OfflineError extends Error {} }));
import { api, ApiError, request } from "@/api/client";
import { useAuthStore, getAuthSessionVersion } from "@/store/auth.store";
import { queryClient } from "@/api/query-client";
import { questionBankScope } from "../src/features/questionbank/selection.store";
import { getMySubmission, getMySubmissions, mutateSubmission, submissionMutationError } from "../src/features/questionbank/submissions.service";
import { mapSubmissionUpdate, mayManageSubmission, nextSubmissionCursor, prefillSubmission, submissionDetail, submissionsPage } from "../src/features/questionbank/submissions.model";
import { demoSubmissionDetails } from "./fixtures/submissions";
import { useSubmissionEdit } from "../src/features/questionbank/submissions.edit.store";
import { useProposalDraft } from "../src/features/questionbank/proposal.store";
import { newQuestion } from "../src/features/questionbank/proposal.model";
import { invalidateSubmissions, submissionKeys } from "../src/features/questionbank/submissions.queries";

const user = { userId: 1, fullName: "Test", username: "test", role: "STUDENT" as const };
function detail() { return submissionDetail.parse(demoSubmissionDetails()[0]); }
beforeEach(() => {
  jest.clearAllMocks(); jest.mocked(getAuthSessionVersion).mockReturnValue(1);
  useAuthStore.setState({ user }); useSubmissionEdit.getState().clear(); useProposalDraft.getState().clear(); queryClient.clear();
  jest.mocked(api.get).mockResolvedValue(detail()); jest.mocked(request).mockResolvedValue(null);
});
afterAll(() => queryClient.clear());
test("list maps contents (not items), nullable metadata and exact documented cursor query", async () => {
  const signal = new AbortController().signal;
  jest.mocked(api.get).mockResolvedValue({ contents: [{ session_id: 1, title: null, status: "PENDING", question_counts: 0 }], pagination: { after: 1, before: null, has_next: true } });
  const page = await getMySubmissions(questionBankScope()!, 12, signal);
  expect(page.contents?.[0]?.question_counts).toBe(0);
  expect(api.get).toHaveBeenCalledWith("/sessions/my-submissions", { limit: 10, after: 12 }, { signal });
  expect(nextSubmissionCursor(page)).toBe(1);
  expect(nextSubmissionCursor(page, 1)).toBeUndefined();
});
test("empty page remains empty; absent/null optional fields are safe", () => {
  expect(submissionsPage.parse({ contents: [], pagination: { has_next: false, after: null } }).contents).toEqual([]);
  expect(submissionDetail.parse({ questions: null, status: null }).questions).toBeNull();
  expect(nextSubmissionCursor(submissionsPage.parse({ pagination: { has_next: true, after: null } }))).toBeUndefined();
});
test("filters travel with the cursor and all filtered lists invalidate together", async () => {
  const owner = questionBankScope()!;
  const filters = { subject_id: 8, status: "REVIEWING" as const, q: "Systems" };
  jest.mocked(api.get).mockResolvedValue({ contents: [] });
  await getMySubmissions(owner, 70, undefined, filters);
  expect(api.get).toHaveBeenCalledWith("/sessions/my-submissions", { ...filters, after: 70, limit: 10 }, { signal: undefined });
  const key = submissionKeys.filtered(owner, filters);
  queryClient.setQueryData(key, {});
  expect(queryClient.getQueryData(submissionKeys.filtered(owner, { status: "PENDING" }))).toBeUndefined();
  await invalidateSubmissions(owner);
  expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true);
  await expect(getMySubmissions(owner, undefined, undefined, { q: "x".repeat(201) })).rejects.toThrow();
});
test("malformed response and unknown status do not become empty success", async () => {
  jest.mocked(api.get).mockResolvedValue({ contents: [{ status: "APPROVED" }] });
  await expect(getMySubmissions(questionBankScope()!)).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
  jest.mocked(api.get).mockResolvedValue({ questions: [{ options: "bad" }] });
  await expect(getMySubmission(questionBankScope()!, 8101)).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
});
test("detail maps exact student endpoint and preserves question feedback", async () => {
  const row = demoSubmissionDetails()[2]!; jest.mocked(api.get).mockResolvedValue(row);
  const result = await getMySubmission(questionBankScope()!, row.session_id!);
  expect(result.questions?.[0]?.rejection_code).toBe("DUPLICATE");
  expect(result.reviewed_by_lecturer).toBeDefined();
  expect(api.get).toHaveBeenCalledWith("/sessions/my-submissions/8103", undefined, { signal: undefined });
});
test.each(["REVIEWING", "RESOLVED", null, undefined])("status %s blocks edit/delete", status => {
  expect(mayManageSubmission({ status: status as ReturnType<typeof detail>["status"] })).toBe(false);
});
test("PENDING alone enables management candidate; server still authorizes", () => {
  expect(mayManageSubmission(detail())).toBe(true);
});
test("prefill maps source/confidence/images/IDs and payload omits create-only fields", () => {
  const row = detail();
  row.questions![0] = { ...row.questions![0]!, source: "LLM", confidence_score: 2.5, image_urls: ["https://example.org/q.png"], options: [{ key: "A", text: "Option", is_correct: true, media_id: 9, media_url: "https://example.org/a.png" }] };
  const draft = prefillSubmission(row); const payload = mapSubmissionUpdate(draft);
  expect(draft.questions[0]?.llm_generated).toBe(true);
  expect(payload.questions[0]).toMatchObject({ question_id: 10000, source: "LLM", confidence: 2.5, media_urls: ["https://example.org/q.png"], options: [{ media_id: 9, media_url: "https://example.org/a.png" }] });
  expect(payload).not.toHaveProperty("source_url");
  expect(payload.questions[0]).not.toHaveProperty("llm_generated");
  expect(payload.questions[0]).not.toHaveProperty("confidence_score");
  expect(payload.questions[0]).not.toHaveProperty("image_urls");
});
test("deletion/reordering retains correct question IDs; new question uses null ID", () => {
  const draft = prefillSubmission(detail()); const first = draft.questions.shift()!; draft.questions.reverse();
  const added = { ...newQuestion(), content: "New", options: [{ key: "A", text: "Answer", is_correct: true }] }; draft.questions.push(added);
  const payload = mapSubmissionUpdate(draft);
  expect(payload.questions.map(q => q.question_id)).toEqual([10002, 10001, null]);
  expect(payload.questions.map(q => q.question_id)).not.toContain(first.question_id);
});
test("difficulty survives editing and the undisclosed source URL changes only on explicit input", () => {
  const row = detail();
  row.questions![0]!.difficulty = "HARD";
  const draft = prefillSubmission(row);
  expect(mapSubmissionUpdate(draft).questions[0]?.difficulty).toBe("HARD");
  expect(mapSubmissionUpdate(draft)).not.toHaveProperty("source_url");
  draft.questions[0]!.difficulty = "UNCLASSIFIED";
  draft.source_url = "https://example.org/new";
  expect(mapSubmissionUpdate(draft)).toMatchObject({ source_url: draft.source_url });
  expect(mapSubmissionUpdate(draft).questions[0]?.difficulty).toBe("UNCLASSIFIED");
});

test("editing a question preserves a retired topic until explicitly replaced or cleared", () => {
  const row = detail();
  Object.assign(row.questions![0]!, { topic_id: 42, topic_name: "Legacy" });
  const draft = prefillSubmission(row);
  const question = draft.questions[0]!;
  expect(question.topic_id).toBe(42);
  question.content = "Updated";
  const unchanged = mapSubmissionUpdate(draft).questions[0];
  expect(unchanged).not.toHaveProperty("topic_id");
  expect(unchanged).not.toHaveProperty("clear_topic");
  expect(unchanged).not.toHaveProperty("originalTopic");
  question.topic_id = 43;
  expect(mapSubmissionUpdate(draft).questions[0]).toMatchObject({ topic_id: 43 });
  delete question.topic_id;
  expect(mapSubmissionUpdate(draft).questions[0]).toMatchObject({ clear_topic: true });
  expect(mapSubmissionUpdate(draft).questions[0]).not.toHaveProperty("topic_id");
});
test("incomplete detail cannot silently fabricate source/IDs/correctness", () => {
  const row = detail(); row.questions![0]!.source = null;
  expect(() => prefillSubmission(row)).toThrow("thiếu");
  expect(() => prefillSubmission({ ...detail(), course_class_id: null })).toThrow();
});
test("edit store is isolated from Core02 draft and preserves edit IDs after immutable edits", () => {
  const owner = questionBankScope()!;
  useProposalDraft.getState().start(owner, 9); const createDraft = useProposalDraft.getState().draft;
  useSubmissionEdit.getState().start(owner, 8101, detail());
  useSubmissionEdit.getState().edit(owner, 8101, d => ({ ...d, title: "Edited", questions: d.questions.map(q => ({ ...q, explanation: "Explain" })) }));
  expect(useSubmissionEdit.getState().draft?.questions[0]?.question_id).toBe(10000);
  expect(useProposalDraft.getState().draft).toBe(createDraft);
  useSubmissionEdit.getState().start(owner, 8101, { ...detail(), title: "New server title" });
  expect(useSubmissionEdit.getState().draft?.title).toBe("Edited");
  expect(() => useSubmissionEdit.getState().start(owner, 8102, { ...detail(), session_id: 8102 })).toThrow("chưa lưu");
});
test.each(["PUT", "DELETE"])("%s success only follows server response; no replay after 401", async method => {
  const owner = questionBankScope()!; const draft = method === "PUT" ? prefillSubmission(detail()) : undefined;
  await mutateSubmission(owner, 8101, draft);
  expect(request).toHaveBeenCalledWith("/sessions/my-submissions/8101", { method, body: draft ? mapSubmissionUpdate(draft) : undefined, skipRefresh: true });
  expect(request).toHaveBeenCalledTimes(1);
});
test.each([401, 403, 404, 409, 500])("HTTP %s preserves edits and propagates errors without retry", async status => {
  const owner = questionBankScope()!; useSubmissionEdit.getState().start(owner, 8101, detail());
  const draft = useSubmissionEdit.getState().draft!;
  jest.mocked(request).mockRejectedValue(new ApiError("ERROR", "Server error", status));
  await expect(mutateSubmission(owner, 8101, draft)).rejects.toMatchObject({ status });
  expect(useSubmissionEdit.getState().draft).toBe(draft); expect(request).toHaveBeenCalledTimes(1);
});
test.each(["NETWORK", "TIMEOUT"])("%s keeps edit draft and never retries", async code => {
  const owner = questionBankScope()!; useSubmissionEdit.getState().start(owner, 8101, detail());
  const draft = useSubmissionEdit.getState().draft!;
  jest.mocked(request).mockRejectedValue(new ApiError(code, "Interrupted", 0));
  await expect(mutateSubmission(owner, 8101, draft)).rejects.toMatchObject({ code });
  expect(request).toHaveBeenCalledTimes(1); expect(useSubmissionEdit.getState().draft).toBe(draft);
  expect(submissionMutationError(new ApiError(code, "Interrupted", 0))).toContain("chưa xác định");
});
test.each([401, 403, 404, 409])("DELETE failure %s rejects without claiming removal", async status => {
  jest.mocked(request).mockRejectedValue(new ApiError("ERROR", "Server error", status));
  await expect(mutateSubmission(questionBankScope()!, 8101)).rejects.toMatchObject({ status });
  expect(request).toHaveBeenCalledTimes(1);
});
test("wrong detail ID is rejected instead of editing a different session", async () => {
  jest.mocked(api.get).mockResolvedValue({ ...detail(), session_id: 999 });
  await expect(getMySubmission(questionBankScope()!, 8101)).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
});
test.each([true, false])("state changed on server prevents write/delete (edit=%s)", async edit => {
  jest.mocked(api.get).mockResolvedValue({ ...detail(), status: "REVIEWING" });
  await expect(mutateSubmission(questionBankScope()!, 8101, edit ? prefillSubmission(detail()) : undefined)).rejects.toMatchObject({ code: "STATE_CHANGED", status: 409 });
  expect(request).not.toHaveBeenCalled();
});
test("simultaneous edit/delete of same session is blocked synchronously", async () => {
  let finish!: (raw: unknown) => void; const owner = questionBankScope()!;
  let began!: () => void; const started = new Promise<void>(resolve => { began = resolve; });
  jest.mocked(request).mockImplementation(() => new Promise(resolve => { finish = resolve; began(); }));
  const pending = mutateSubmission(owner, 8101); await started;
  await expect(mutateSubmission(owner, 8101, prefillSubmission(detail()))).rejects.toThrow("đang được xử lý");
  finish(null); await pending;
});
test("cache invalidation affects only current owner, deleting detail only after confirmation", async () => {
  const owner = questionBankScope()!;
  queryClient.setQueryData(submissionKeys.list(owner), { pages: [] });
  queryClient.setQueryData(submissionKeys.detail(owner, 8101), detail());
  queryClient.setQueryData(submissionKeys.list("other"), { pages: ["untouched"] });
  await invalidateSubmissions(owner, 8101);
  expect(queryClient.getQueryState(submissionKeys.list(owner))?.isInvalidated).toBe(true);
  expect(queryClient.getQueryState(submissionKeys.detail(owner, 8101))?.isInvalidated).toBe(true);
  expect(queryClient.getQueryState(submissionKeys.list("other"))?.isInvalidated).toBe(false);
  await invalidateSubmissions(owner, 8101, true);
  expect(queryClient.getQueryData(submissionKeys.detail(owner, 8101))).toBeUndefined();
});
test.each([null, { ...user, userId: 2 }])("logout/account switch purges edit state and old callback cannot invalidate new cache", async next => {
  const owner = questionBankScope()!; useSubmissionEdit.getState().start(owner, 8101, detail());
  useAuthStore.setState({ user: next }); expect(useSubmissionEdit.getState().draft).toBeNull();
  useSubmissionEdit.getState().edit(owner, 8101, d => ({ ...d, title: "Stale" }));
  expect(useSubmissionEdit.getState().draft).toBeNull();
  await expect(getMySubmission(owner, 8101)).rejects.toMatchObject({ code: "SESSION_CHANGED" });
  const key = submissionKeys.list(questionBankScope()); queryClient.setQueryData(key, {});
  await invalidateSubmissions(owner, 8101); expect(queryClient.getQueryState(key)?.isInvalidated).toBe(false);
});
test("same user new session gets different query keys", () => {
  const before = submissionKeys.list(questionBankScope()); jest.mocked(getAuthSessionVersion).mockReturnValue(2);
  expect(submissionKeys.list(questionBankScope())).not.toEqual(before);
});
test.each(["list", "detail", "mutation"])("late %s response cannot return old data after account switch", async operation => {
  const owner = questionBankScope()!; let finish!: (raw: unknown) => void;
  let pending: Promise<unknown>;
  if (operation === "mutation") {
    let began!: () => void; const started = new Promise<void>(resolve => { began = resolve; });
    jest.mocked(request).mockImplementation(() => new Promise(resolve => { finish = resolve; began(); }));
    pending = mutateSubmission(owner, 8101); await started;
  } else {
    jest.mocked(api.get).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    pending = operation === "list" ? getMySubmissions(owner) : getMySubmission(owner, 8101);
  }
  useAuthStore.setState({ user: { ...user, userId: 2 } });
  finish(operation === "list" ? { contents: [] } : detail());
  await expect(pending).rejects.toMatchObject({ code: "SESSION_CHANGED" });
});
test("empty submissions stay empty and missing details reject instead of fabricating a submission", async () => {
  const owner = questionBankScope()!;
  jest.mocked(api.get).mockResolvedValueOnce({ contents: [] }).mockRejectedValue(new ApiError("404", "Not found", 404));
  await expect(getMySubmissions(owner)).resolves.toMatchObject({ contents: [] });
  await expect(getMySubmission(owner, 8101)).rejects.toMatchObject({ status: 404 });
  await expect(mutateSubmission(owner, 8101)).rejects.toMatchObject({ status: 404 });
  expect(request).not.toHaveBeenCalled();
});
