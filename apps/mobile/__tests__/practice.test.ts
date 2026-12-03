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
import { queryClient } from "@/api/query-client";
import { useAuthStore, getAuthSessionVersion } from "@/store/auth.store";
import { questionBankScope } from "../src/features/questionbank/selection.store";
import { answerRequestSchema, mapAnswer, practiceQuestionSchema, rateRequestSchema, reportRequestSchema, sessionQuestionsSchema, statisticsSchema, toggleAnswer, visibleResult } from "../src/features/practice/model";
import { demoPracticeSession } from "./fixtures/practice";
import { loadPracticeCatalog, loadPracticeSession, loadQuestionRatings, loadQuestionStatistics, practiceError, sendPracticeAction } from "../src/features/practice/service";
import { invalidatePractice, practiceKeys, recordPracticeError, recordPracticeSuccess, submitQuestionErrorReview, type PracticeMutationInput } from "../src/features/practice/queries";
import { usePracticeState } from "../src/features/practice/practice.store";
const user = { userId: 1, fullName: "Test", username: "test", role: "STUDENT" as const };
const question = () => demoPracticeSession().questions![0]!;
const input = (): PracticeMutationInput => ({ owner: questionBankScope()!, sessionId: 8401, questionId: 84011, action: { kind: "answer", question: question(), selected: ["A", "B"] } });
beforeEach(() => {
  jest.clearAllMocks(); jest.mocked(getAuthSessionVersion).mockReturnValue(1);
  useAuthStore.setState({ user }); queryClient.clear(); usePracticeState.getState().clear();
});
afterAll(() => queryClient.clear());
test("catalog uses the documented filters, cursor and a public-only projection", async () => {
  const owner = questionBankScope()!;
  const filters = { subject_id: 7, q: "set" };
  const signal = new AbortController().signal;
  jest.mocked(api.get).mockResolvedValue({ contents: [{ session_id: 9, question_counts: 3, author_id: 42, approved_question_count: 1 }],
    pagination: { after: 9, has_next: true } });
  const page = await loadPracticeCatalog(owner, filters, 20, signal);
  expect(api.get).toHaveBeenCalledWith("/sessions/practice-catalog", { ...filters, limit: 10, after: 20 }, { signal });
  expect(page.contents).toEqual([{ session_id: 9, question_counts: 3 }]);
  expect(page.pagination?.after).toBe(9);
  expect(practiceKeys.catalog(owner, filters)).not.toEqual(practiceKeys.catalog(owner, { q: "different" }));
  await expect(loadPracticeCatalog(owner, { q: "x".repeat(121) })).rejects.toThrow();
  expect(api.get).toHaveBeenCalledTimes(1);
});
test("question DTO maps optional/nullable interactions and does not require exposed answers", () => {
  expect(practiceQuestionSchema.parse({ question_id: 1, options: [{ key: "A", text: "A" }], hidden_fields: null, my_interaction: { answered: false } }).options?.[0]).not.toHaveProperty("is_correct");
  expect(sessionQuestionsSchema.parse({ questions: [] }).questions).toEqual([]);
  expect(sessionQuestionsSchema.parse({ questions: null }).questions).toBeNull();
  expect(practiceQuestionSchema.safeParse({ source: "AI" }).success).toBe(false);
});
test.each([false, null, undefined])("session parsing removes solution data from the cache when answered=%s", answered => {
  const q = { options: [{ key: "A", text: "Choice", is_correct: true, media_id: 8 }], my_interaction: { answered },
    hidden_fields: { correct_answer: "A", explanation: "Solution", was_correct: true } };
  const parsed = sessionQuestionsSchema.parse({ questions: [q] }).questions![0]!;
  expect(parsed).not.toHaveProperty("hidden_fields");
  expect(parsed.options).toEqual([{ key: "A", text: "Choice", media_id: 8 }]);
  expect(practiceQuestionSchema.parse({ ...q, my_interaction: { answered: true } }).hidden_fields).toEqual(q.hidden_fields);
});
test("select and unselect supports multiple keys without mutating input", () => {
  const previous = ["A"]; const next = toggleAnswer(previous, "B");
  expect(next).toEqual(["A", "B"]); expect(previous).toEqual(["A"]);
  expect(toggleAnswer(next, "A")).toEqual(["B"]);
});
test("answer mapping uses keys and optional current question timestamp exactly", () => {
  expect(mapAnswer(question(), ["A", "B", "A"])).toEqual({ selected_options: ["A", "B"], question_updated_at: "2026-11-01T08:00:00Z" });
  expect(mapAnswer({ ...question(), updated_at: undefined }, ["A"])).toEqual({ selected_options: ["A"] });
  expect(() => mapAnswer(question(), ["Z"])).toThrow("Phương án");
  expect(() => mapAnswer({ ...question(), options: [{ key: "A" }, {}] }, ["A"])).toThrow("Phương án");
  expect(() => mapAnswer(question(), [])).toThrow();
  expect(answerRequestSchema.safeParse({ selected_options: ["A"], question_updated_at: "bad" }).success).toBe(false);
});
test.each([true, null, undefined])("answered=%s blocks new answer mapping", answered => {
  expect(() => mapAnswer({ ...question(), my_interaction: { answered } }, ["A"])).toThrow("trạng thái");
});
test("result visibility hides hidden fields until confirmed answered; never calculates correctness", () => {
  const q = { ...question(), hidden_fields: { correct_answer: "A,B", explanation: "Explanation", was_correct: false } };
  expect(visibleResult(q)).toBeNull();
  expect(visibleResult({ ...q, my_interaction: { answered: true } })).toEqual({ correct_answer: "A,B", explanation: "Explanation", is_correct: false });
  expect(visibleResult(q, { is_correct: true, correct_answer: "A,B" })).toEqual({ is_correct: true, correct_answer: "A,B" });
});
test("rating is integer 0–4 and optional comment max500; report needs nonblank max500", () => {
  expect(rateRequestSchema.parse({ rating: 0 })).toEqual({ rating: 0 });
  for (const rating of [-1, 5, 1.5, null]) expect(rateRequestSchema.safeParse({ rating }).success).toBe(false);
  expect(rateRequestSchema.safeParse({ rating: 4, comment: "x".repeat(501) }).success).toBe(false);
  expect(reportRequestSchema.safeParse({ description: " " }).success).toBe(false);
  expect(reportRequestSchema.safeParse({ description: "x".repeat(501) }).success).toBe(false);
  expect(reportRequestSchema.parse({ description: " Cần sửa " })).toEqual({ description: "Cần sửa" });
});
test("session GET uses only provided ID; validates match and malformed data", async () => {
  jest.mocked(api.get).mockResolvedValue(demoPracticeSession());
  const signal = new AbortController().signal;
  await expect(loadPracticeSession(questionBankScope()!, 8401, signal)).resolves.toEqual(demoPracticeSession());
  expect(api.get).toHaveBeenCalledWith("/sessions/8401/questions", undefined, { signal });
  jest.mocked(api.get).mockResolvedValue({ session_id: 999 });
  await expect(loadPracticeSession(questionBankScope()!, 8401)).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
  jest.mocked(api.get).mockResolvedValue({ questions: "bad" });
  await expect(loadPracticeSession(questionBankScope()!, 8401)).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
});
test("statistics only maps backend values including zero; no invented metrics", async () => {
  const raw = { total_answer: 0, correct_rate: 0, option_distribution: { A: 0 }, rating_summary: { avg_rating: null, total_ratings: 0, distribution: { "0": 0 } } };
  jest.mocked(api.get).mockResolvedValue(raw);
  await expect(loadQuestionStatistics(questionBankScope()!, 84011)).resolves.toEqual(raw);
  expect(statisticsSchema.parse({})).toEqual({});
  expect(api.get).toHaveBeenCalledWith("/questions/84011/statistics", undefined, { signal: undefined });
});
test("ratings GET maps items and documented pagination parameters", async () => {
  const raw = { items: [{ user_id: 2, rating: 0, comment: null }], pagination: { has_next: true, after: 2 } };
  jest.mocked(api.get).mockResolvedValue(raw);
  await expect(loadQuestionRatings(questionBankScope()!, 84011, 10)).resolves.toEqual(raw);
  expect(api.get).toHaveBeenCalledWith("/questions/84011/ratings", { limit: 10, after: 10 }, { signal: undefined });
});
test("answer POST returns server result, never replays after401", async () => {
  jest.mocked(request).mockResolvedValue({ is_correct: false, correct_answer: "C", explanation: "Server explanation" });
  const v = input(); await expect(sendPracticeAction(v.owner, v.questionId, v.action)).resolves.toEqual({ kind: "answer", data: { is_correct: false, correct_answer: "C", explanation: "Server explanation" } });
  expect(request).toHaveBeenCalledWith("/questions/84011/answer", { method: "POST", body: mapAnswer(question(), ["A", "B"]), skipRefresh: true });
});
test("rate POST and report PUT strip internal action kind and use correct DTO", async () => {
  jest.mocked(request).mockResolvedValue({ new_avg_rating: 2, new_rating_count: 3 });
  await expect(sendPracticeAction(questionBankScope()!, 84011, { kind: "rate", rating: 0, comment: "Comment" })).resolves.toMatchObject({ kind: "rate", data: { new_avg_rating: 2 } });
  expect(request).toHaveBeenLastCalledWith("/questions/84011/rate", { method: "POST", body: { rating: 0, comment: "Comment" }, skipRefresh: true });
  jest.mocked(request).mockResolvedValue(null);
  await expect(sendPracticeAction(questionBankScope()!, 84011, { kind: "report", description: "Fix" })).resolves.toEqual({ kind: "report" });
  expect(request).toHaveBeenLastCalledWith("/questions/84011/report", { method: "PUT", body: { description: "Fix" }, skipRefresh: true });
});
test("duplicate answer is blocked synchronously", async () => {
  let finish!: (v: unknown) => void;
  jest.mocked(request).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const v = input(); const pending = sendPracticeAction(v.owner, v.questionId, v.action);
  await expect(sendPracticeAction(v.owner, v.questionId, v.action)).rejects.toThrow("đang được gửi");
  finish({ is_correct: true }); await pending; expect(request).toHaveBeenCalledTimes(1);
});
test.each([400, 401, 403, 404, 409, 412])("HTTP %s propagates without retry or fabricated result", async status => {
  jest.mocked(request).mockRejectedValue(new ApiError("ERROR", "Backend", status));
  const v = input(); await expect(sendPracticeAction(v.owner, v.questionId, v.action)).rejects.toMatchObject({ status });
  expect(request).toHaveBeenCalledTimes(1);
});
test.each(["TIMEOUT", "NETWORK"])("%s means uncertain; answer remains blocked without retry", async code => {
  const error = new ApiError(code, "Interrupted", 0); jest.mocked(request).mockRejectedValue(error);
  const v = input(); await expect(sendPracticeAction(v.owner, v.questionId, v.action)).rejects.toBe(error);
  recordPracticeError(error, v);
  expect(usePracticeState.getState().answers["8401:84011"]?.blocked).toBe("uncertain");
  expect(practiceError(error)).toContain("chưa xác định"); expect(request).toHaveBeenCalledTimes(1);
});
test("malformed success becomes uncertain instead of success", async () => {
  jest.mocked(request).mockResolvedValue({ is_correct: "yes" }); const v = input();
  await expect(sendPracticeAction(v.owner, v.questionId, v.action)).rejects.toMatchObject({ code: "UNCERTAIN" });
});
test.each([true, false])("a fresh read reconciles an uncertain answer when the server returns answered=%s", async answered => {
  const v = input(); const key = "8401:84011";
  usePracticeState.getState().change(v.owner, key, "A", question().updated_at);
  recordPracticeError(new ApiError("TIMEOUT", "Interrupted", 0), v);
  jest.mocked(api.get).mockResolvedValue({ session_id: 8401, questions: [{ ...question(), my_interaction: { answered } }] });
  await loadPracticeSession(v.owner, 8401);
  expect(usePracticeState.getState().answers[key]).toMatchObject({ blocked: answered ? "answered" : undefined, selected: ["A"] });
  expect(request).not.toHaveBeenCalled();
});
test("an older read cannot unlock an interrupted submission, and missing interaction state keeps it blocked", async () => {
  const v = input(); const key = "8401:84011";
  usePracticeState.getState().change(v.owner, key, "A", question().updated_at);
  let finish!: (v: unknown) => void;
  jest.mocked(api.get).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  const oldRead = loadPracticeSession(v.owner, 8401);
  recordPracticeError(new ApiError("NETWORK", "Interrupted", 0), v);
  finish(demoPracticeSession()); await oldRead;
  expect(usePracticeState.getState().answers[key]?.blocked).toBe("uncertain");
  jest.mocked(api.get).mockResolvedValue({ questions: [{ ...question(), my_interaction: null }] });
  await loadPracticeSession(v.owner, 8401);
  expect(usePracticeState.getState().answers[key]?.blocked).toBe("uncertain");
});
test("a 412 requires a fresh version and a new selection", async () => {
  const v = input(); const key = "8401:84011";
  usePracticeState.getState().change(v.owner, key, "A", question().updated_at);
  recordPracticeError(new ApiError("STALE", "Changed", 412), v);
  jest.mocked(api.get).mockResolvedValueOnce(demoPracticeSession());
  await loadPracticeSession(v.owner, 8401);
  expect(usePracticeState.getState().answers[key]?.blocked).toBe("stale");
  const version = "2026-11-02T08:00:00Z";
  jest.mocked(api.get).mockResolvedValueOnce({ questions: [{ ...question(), updated_at: version }] });
  await loadPracticeSession(v.owner, 8401);
  expect(usePracticeState.getState().answers[key]).toMatchObject({ blocked: undefined, selected: [], version });
  expect(request).not.toHaveBeenCalled();
});
test("409 locks answered, 412 clears choices and blocks until refreshed version", () => {
  const v = input(); const s = usePracticeState.getState(); s.change(v.owner, "8401:84011", "A", question().updated_at);
  recordPracticeError(new ApiError("STALE", "Changed", 412), v);
  expect(usePracticeState.getState().answers["8401:84011"]).toMatchObject({ selected: [], blocked: "stale" });
  recordPracticeError(new ApiError("ANSWERED", "Already", 409), v);
  expect(usePracticeState.getState().answers["8401:84011"]?.blocked).toBe("answered");
});
test("successful answer is retained even when question component has unmounted", () => {
  const v = input(); recordPracticeSuccess({ kind: "answer", data: { is_correct: true, correct_answer: "A,B" } }, v);
  expect(usePracticeState.getState().answers["8401:84011"]).toMatchObject({ blocked: "answered", result: { is_correct: true } });
});
test("invalidation refreshes only current session/question keys", async () => {
  const owner = questionBankScope()!;
  const keys = [practiceKeys.session(owner, 8401), practiceKeys.statistics(owner, 84011), practiceKeys.ratings(owner, 84011)];
  keys.forEach(key => queryClient.setQueryData(key, {}));
  const other = practiceKeys.session("other", 8401); queryClient.setQueryData(other, {});
  await invalidatePractice(owner, 8401, 84011);
  keys.forEach(key => expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true));
  expect(queryClient.getQueryState(other)?.isInvalidated).toBe(false);
});

function errorReview(confirmed = true, notes?: string) {
  return { owner: questionBankScope()!, sessionId: 8401, questionId: 84011, ratingUserId: 55,
    decision: { is_comfirmed: confirmed, ...(notes !== undefined ? { notes } : {}) } };
}

test.each([[true, "Đáp án thiếu dữ kiện."], [false, undefined]] as const)(
  "Game 5 sends the exact question/user IDs and boolean decision %s, then refreshes only related data",
  async (confirmed, notes) => {
    useAuthStore.setState({ user: { ...user, role: "LECTURER" } });
    const input = errorReview(confirmed, notes);
    const keys = [practiceKeys.session(input.owner, 8401), practiceKeys.statistics(input.owner, 84011), practiceKeys.ratings(input.owner, 84011)];
    const other = practiceKeys.ratings("other", 84011);
    [...keys, other].forEach(key => queryClient.setQueryData(key, {}));
    jest.mocked(request).mockResolvedValueOnce("Đã ghi nhận quyết định.");
    await expect(submitQuestionErrorReview(input)).resolves.toBe("Đã ghi nhận quyết định.");
    expect(request).toHaveBeenCalledWith("/questions/84011/ratings/55/review-error", {
      method: "POST", body: { is_comfirmed: confirmed, ...(notes ? { notes } : {}) }, skipRefresh: true,
    });
    keys.forEach(key => expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true));
    expect(queryClient.getQueryState(other)?.isInvalidated).toBe(false);
  },
);

test("Game 5 blocks students and stale sessions before issuing a request", async () => {
  const input = errorReview();
  await expect(submitQuestionErrorReview(input)).rejects.toMatchObject({ status: 403 });
  useAuthStore.setState({ user: { ...user, role: "LECTURER" } });
  await expect(submitQuestionErrorReview({ ...input, owner: "old-session" })).rejects.toMatchObject({ code: "SESSION_CHANGED" });
  expect(request).not.toHaveBeenCalled();
});

test.each([
  [400, "Đánh giá này không phải là báo lỗi hợp lệ."],
  [401, "Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại."],
  [403, "Bạn không có quyền thẩm định báo lỗi này."],
  [404, "Không tìm thấy câu hỏi hoặc đánh giá."],
])("Game 5 HTTP %s stays an error and does not record a successful refresh", async (status, message) => {
  useAuthStore.setState({ user: { ...user, role: "LECTURER" } });
  const input = errorReview();
  const key = practiceKeys.ratings(input.owner, input.questionId);
  queryClient.setQueryData(key, {});
  jest.mocked(request).mockRejectedValueOnce(new ApiError(String(status), "Server error", status));
  await expect(submitQuestionErrorReview(input)).rejects.toMatchObject({ status, message });
  expect(queryClient.getQueryState(key)?.isInvalidated).toBe(false);
});

test("Game 5 blocks a duplicate decision and rejects a malformed success response", async () => {
  useAuthStore.setState({ user: { ...user, role: "LECTURER" } });
  const input = errorReview();
  let finish!: (value: unknown) => void;
  jest.mocked(request).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  const pending = submitQuestionErrorReview(input);
  await expect(submitQuestionErrorReview(errorReview(false))).rejects.toThrow("Đang gửi quyết định");
  expect(request).toHaveBeenCalledTimes(1);
  finish({ message: "Không khớp kiểu chuỗi" });
  await expect(pending).rejects.toMatchObject({ code: "UNCERTAIN" });
});
test.each([null, { ...user, userId: 2 }])("logout/account switch clears selections/results and rejects old callbacks", async next => {
  const v = input(); usePracticeState.getState().change(v.owner, "8401:84011", "A", question().updated_at);
  useAuthStore.setState({ user: next }); expect(usePracticeState.getState().answers).toEqual({});
  recordPracticeSuccess({ kind: "answer", data: { is_correct: true } }, v);
  expect(usePracticeState.getState().answers).toEqual({});
  await expect(loadPracticeSession(v.owner, 8401)).rejects.toMatchObject({ code: "SESSION_CHANGED" });
});
test("auth version changes cache key even for same user", () => {
  const key = practiceKeys.session(questionBankScope(), 8401); jest.mocked(getAuthSessionVersion).mockReturnValue(2);
  expect(practiceKeys.session(questionBankScope(), 8401)).not.toEqual(key);
});
test.each(["read", "write"])("late %s response after account switch is discarded", async kind => {
  let finish!: (raw: unknown) => void; const v = input(); let pending: Promise<unknown>;
  if (kind === "read") { jest.mocked(api.get).mockImplementation(() => new Promise(resolve => { finish = resolve; })); pending = loadPracticeSession(v.owner, 8401); }
  else { jest.mocked(request).mockImplementation(() => new Promise(resolve => { finish = resolve; })); pending = sendPracticeAction(v.owner, v.questionId, v.action); }
  useAuthStore.setState({ user: { ...user, userId: 2 } }); finish(kind === "read" ? demoPracticeSession() : { is_correct: true });
  await expect(pending).rejects.toMatchObject({ code: "SESSION_CHANGED" });
});
test("practice reads and answers surface the transport failure without fabricated results", async () => {
  const v = input();
  const failure = new ApiError("NETWORK", "Offline", 0);
  jest.mocked(api.get).mockRejectedValue(failure);
  jest.mocked(request).mockRejectedValue(failure);
  await expect(loadPracticeSession(v.owner, 8401)).rejects.toBe(failure);
  await expect(loadQuestionStatistics(v.owner, 84011)).rejects.toBe(failure);
  await expect(loadQuestionRatings(v.owner, 84011)).rejects.toBe(failure);
  await expect(sendPracticeAction(v.owner, v.questionId, { kind: "answer", question: question(), selected: ["A"] })).rejects.toBe(failure);
});
