import { act, type ReactElement } from "react";
import { createRoot } from "test-renderer";
import { QueryClientProvider } from "@tanstack/react-query";
import { Alert } from "react-native";
import { router } from "expo-router";
import { api, ApiError } from "@/api/client";
import { queryClient } from "@/api/query-client";
import { useAuthStore } from "@/store/auth.store";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { compareOptions, refineRequest, refineResponse } from "@/features/review/ai-refine.model";
import { refineError, refineQuestion } from "@/features/review/ai-refine.service";
import ReviewDetailScreen from "../src/features/review/ReviewDetailScreen";
import ReviewListScreen from "../src/features/review/ReviewListScreen";

jest.mock("react-native", () => ({ Text: "Text", View: "View", Pressable: "Pressable", RefreshControl: "RefreshControl", ScrollView: "ScrollView",
  Keyboard: { dismiss: jest.fn() }, Alert: { alert: jest.fn() } }));
jest.mock("expo-router", () => ({ router: { push: jest.fn() }, useLocalSearchParams: () => ({ sessionId: "10" }), useIsFocused: () => mockFocused }));
jest.mock("@/components/ui", () => ({ AppButton: "AppButton", AppCard: "AppCard", AppTextInput: "AppTextInput", EmptyState: "EmptyState",
  ErrorState: "ErrorState", Feedback: "Feedback", LoadingState: "LoadingState", ScreenContainer: "ScreenContainer" }));
jest.mock("@/components/design", () => ({ Icon: "Icon" }));
jest.mock("@/theme/useAppTheme", () => ({ useAppTheme: () => ({ colors: {}, typography: {}, spacing: {} }) }));
jest.mock("../src/features/questionbank/ProposalHeading", () => ({ ProposalHeading: "ProposalHeading" }));
jest.mock("../src/features/questionbank/submissions.components", () => ({ SubmissionQuestions: "SubmissionQuestions", SubmissionStatus: "SubmissionStatus", ReviewProgress: "ReviewProgress" }));
jest.mock("../src/features/questionbank/QuestionTopicPicker", () => ({ QuestionTopicPicker: "QuestionTopicPicker" }));
jest.mock("../src/features/questionbank/QuestionImageControl", () => ({ QuestionImageControl: "QuestionImageControl" }));
jest.mock("../src/features/social/CommentsButton", () => ({ CommentsButton: "CommentsButton" }));
jest.mock("../src/features/social/TargetReactions", () => ({ TargetReactions: "TargetReactions" }));
jest.mock("../src/features/social/components", () => ({ SocialImage: "SocialImage" }));
jest.mock("../src/features/social/SocialSheet", () => ({ SocialSheet: "SocialSheet" }));
jest.mock("@/store/network.store", () => ({ OfflineError: class OfflineError extends Error {} }));
jest.mock("@/store/auth.store", () => {
  const { create } = jest.requireActual<typeof import("zustand")>("zustand");
  return { getAuthSessionVersion: () => 1, useAuthStore: create(() => ({ user: null, hydrated: true })) };
});
jest.mock("@/api/client", () => ({
  ApiError: class ApiError extends Error {
    code: string; status: number;
    constructor(code: string, message: string, status: number) { super(message); this.code = code; this.status = status; }
  },
  api: { get: jest.fn(), put: jest.fn(), post: jest.fn() },
}));

const teacher = { userId: 1, username: "teacher", fullName: "Giảng viên", role: "LECTURER" as const };
const session = "/lecturer/sessions/10";
const first = { question_id: 21, content: "Q1", status: "PENDING", explanation: "Old", topic_id: 3, source: "LLM", confidence_score: 4,
  duplicate_check_status: "NEEDS_REVIEW", can_retry_duplicate_check: true, quality_warning: "Long choice",
  options: [{ key: "A", text: "First", media_id: 4, is_correct: true }, { key: "B", text: "Second", is_correct: false }] };
const initial = { session_status: "REVIEWING", subject_id: 8, quality_warning: "Repeated A", items: [first, { question_id: 22, content: "Q2", status: "PENDING" }],
  duplicate_warnings: [{ question_id: 21, question_index: 1, similar_question_id: 71, scope: "QUESTION_BANK", kind: "ANSWER_CONFLICT", matched_snippet: "matched text" }] };
let mockFocused: boolean;
let root: ReturnType<typeof createRoot>;
const defaultOptions = queryClient.getDefaultOptions();
beforeAll(() => queryClient.setDefaultOptions({
  queries: { ...defaultOptions.queries, gcTime: Infinity }, mutations: { ...defaultOptions.mutations, gcTime: Infinity },
}));
afterAll(() => queryClient.setDefaultOptions(defaultOptions));
beforeEach(() => {
  jest.resetAllMocks();
  mockFocused = true;
  queryClient.clear();
  useAuthStore.setState({ user: teacher });
  root = createRoot();
});
afterEach(async () => {
  await act(async () => root.unmount());
  queryClient.clear();
});
function render(screen: ReactElement) { return act(async () => root.render(<QueryClientProvider client={queryClient}>{screen}</QueryClientProvider>)); }
function button(title: string) { return root.container.queryAll(n => n.type === "AppButton" && n.props.title === title)[0]; }
function field(label: string) { return root.container.queryAll(n => n.type === "AppTextInput" && n.props.label === label)[0]; }
async function press(title: string) {
  const b = button(title);
  expect(b).toBeDefined();
  expect(b!.props.disabled).not.toBe(true);
  await act(async () => b!.props.onPress());
}
async function until(check: () => void) {
  for (let i = 0; ; i++) {
    try { check(); return; } catch (error) {
      if (i >= 100) throw error;
      await act(async () => { await new Promise(resolve => setTimeout(resolve, 10)); });
    }
  }
}

const refineFixture = {
  edit_log_id: 51,
  suggested_question: {
    content: "Đề bài mới", explanation: "Giải thích mới", refusal_reason: null,
    options: [{ key: "A", text: "First", media_id: 4, is_correct: true },
      { key: "B", text: "Nhiễu mới", media_url: "https://example.invalid/option.png", is_correct: false },
      { key: "C", text: "Phương án thêm", is_correct: false }],
  },
  hallucination_audit: { is_hallucinated: true, confidence_score: 0.95, belief_tree_depth: 3,
    violations: [{ type: "CONTRADICTION", detail: "Hai mệnh đề mâu thuẫn", severity: "HIGH", node_statement: "Mệnh đề trong cây" }] },
  ai_metadata: { model: "test-model", tokens_used: 420, processing_time_ms: 1250 },
};
const refinePrompt = "Làm rõ đề bài";
const refinePosts = () => jest.mocked(api.post).mock.calls.filter(([path]) => path.endsWith("/ai-refine"));
const textLabels = () => root.container.queryAll(node => node.type === "Text").map(node => node.children.join(""));
const feedbackMessages = () => root.container.queryAll(node => node.type === "Feedback").map(node => node.props.message);

async function openRefinement(index = 0, value = refinePrompt) {
  const trigger = () => root.container.queryAll(node => node.type === "AppButton" && node.props.title === "Tinh chỉnh bằng AI")[index];
  await until(() => expect(trigger()?.props.disabled).toBe(false));
  await act(async () => trigger()!.props.onPress());
  await act(async () => field("Yêu cầu chỉnh sửa")!.props.onChangeText(value));
}

test("AI refinement sends the exact path, prompt and optional continuation fields", async () => {
  jest.mocked(api.post).mockResolvedValue(refineFixture);
  const owner = questionBankScope()!;
  await expect(refineQuestion(owner, 21, { prompt: refinePrompt, chat_session_id: "server-session", previous_edit_log_id: 13 })).resolves.toEqual(refineFixture);
  await refineQuestion(owner, 22, { prompt: " Nội dung nguyên văn " });
  expect(refinePosts()).toEqual([
    ["/questions/21/ai-refine", { prompt: refinePrompt, chat_session_id: "server-session", previous_edit_log_id: 13 }, { timeoutMs: 180000 }],
    ["/questions/22/ai-refine", { prompt: " Nội dung nguyên văn " }, { timeoutMs: 180000 }],
  ]);
  expect(refineRequest.safeParse({}).success).toBe(false);
  expect(refineRequest.safeParse({ prompt: "x".repeat(1001) }).success).toBe(false);
  expect(refineRequest.safeParse({ prompt: "x", chat_session_id: 7, previous_edit_log_id: "13" }).success).toBe(false);
});

test("refinement preserves nulls and omitted fields and rejects malformed nested data", async () => {
  const partial = { edit_log_id: null, suggested_question: { content: null, refusal_reason: "Không thể xử lý yêu cầu" },
    hallucination_audit: { violations: null, confidence_score: null }, ai_metadata: null };
  jest.mocked(api.post).mockResolvedValueOnce(partial).mockResolvedValueOnce({ suggested_question: { options: [{ is_correct: "false" }] } });
  await expect(refineQuestion(questionBankScope()!, 21, { prompt: refinePrompt })).resolves.toStrictEqual(partial);
  await expect(refineQuestion(questionBankScope()!, 21, { prompt: refinePrompt })).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
  expect(refineResponse.parse({})).toEqual({});
  expect(refineResponse.safeParse({ hallucination_audit: { confidence_score: 1.01 } }).success).toBe(false);
});

test("option comparison reserves explicitly keyed matches before positional matches", () => {
  const original = [{ key: "A", text: "First" }, { key: "B", text: "Second" }];
  const proposal = [{ text: "New option" }, { key: "A", text: "First" }];
  const changes = compareOptions(original, proposal);
  expect(changes).toHaveLength(2);
  expect(changes[0]).toMatchObject({ before: undefined, after: proposal[0] });
  expect(changes[1]).toMatchObject({ key: "B", before: original[1], after: undefined });
});

test.each([
  [400, "VALIDATION", "Yêu cầu tinh chỉnh không hợp lệ"],
  [403, "2006", "Bạn không có quyền duyệt"],
  [403, "PROMPT_REFUSED", "Yêu cầu bị từ chối"],
  [404, "2001", "Không tìm thấy câu hỏi"],
  [409, "SESSION_REVIEW_FINALIZED", "Đề xuất đã chốt"],
] as const)("refinement passes through HTTP %s (%s) with a user-facing message", async (status, code, message) => {
  const error = new ApiError(code, "Backend message", status);
  jest.mocked(api.post).mockRejectedValueOnce(error);
  await expect(refineQuestion(questionBankScope()!, 21, { prompt: refinePrompt })).rejects.toBe(error);
  expect(refineError(error)).toContain(message);
  expect(refinePosts()).toHaveLength(1);
});

test("refinement shows changes, added options, images and BTProp without editing the original", async () => {
  jest.mocked(api.get).mockResolvedValue(initial);
  jest.mocked(api.post).mockResolvedValue(refineFixture);
  await render(<ReviewDetailScreen />);
  await openRefinement();
  await press("Gửi yêu cầu");
  await until(() => expect(textLabels()).toEqual(expect.arrayContaining([
    "Đề bài mới", "Giải thích mới", "Nhiễu mới", "Phương án thêm", "Phương án C · Mới",
    "Kiểm tra độ chính xác", "Mâu thuẫn · mức cao", "Hai mệnh đề mâu thuẫn", "Nhận định liên quan · Mệnh đề trong cây",
  ])));
  expect(feedbackMessages()).toContain("Có dấu hiệu ảo giác.");
  expect(textLabels().some(label => label.includes("0,95 / 1") && label.includes("không bảo đảm"))).toBe(true);
  expect(textLabels()).toContain("Độ sâu kiểm định · 3");
  expect(textLabels().some(label => label.includes("cần tự rà soát"))).toBe(true);
  expect(textLabels().some(label => label.includes("test-model") || label.includes("token"))).toBe(false);
  expect(textLabels()).not.toContain("First");
  expect(root.container.queryAll(node => node.type === "SocialImage").some(node => node.props.uri.endsWith("option.png"))).toBe(true);
  await press("Xem câu hỏi gốc");
  expect(textLabels()).toContain("Bản gốc · Q1");
  expect(textLabels()).toContain("Bản gốc · Old");
  expect(textLabels()).toContain("First");
  expect(api.put).not.toHaveBeenCalled();
  const original = root.container.queryAll(node => node.type === "SubmissionQuestions")[0]!.props.item.questions[0];
  expect(original).toMatchObject({ question_id: 21, content: "Q1", explanation: "Old" });
  await act(async () => field("Yêu cầu chỉnh sửa")!.props.onChangeText("Thêm giải thích"));
  await press("Tinh chỉnh tiếp");
  expect(refinePosts().at(-1)?.[1]).toEqual({ prompt: "Thêm giải thích", previous_edit_log_id: 51 });
});

test("one in-flight POST is allowed and timeouts require explicit retry", async () => {
  jest.mocked(api.get).mockResolvedValue(initial);
  let fail!: (error: unknown) => void;
  jest.mocked(api.post).mockImplementationOnce(() => new Promise((_resolve, reject) => { fail = reject; })).mockResolvedValue(refineFixture);
  await render(<ReviewDetailScreen />);
  await openRefinement();
  const send = button("Gửi yêu cầu")!.props.onPress;
  await act(async () => { send(); send(); });
  await until(() => expect(refinePosts()).toHaveLength(1));
  await expect(refineQuestion(questionBankScope()!, 21, { prompt: refinePrompt })).rejects.toMatchObject({ code: "REFINE_PENDING" });
  await act(async () => fail(new ApiError("TIMEOUT", "Timeout", 0)));
  await until(() => expect(button("Thử gửi lại")).toBeDefined());
  expect(refinePosts()).toHaveLength(1);
  expect(feedbackMessages().some(message => message.includes("một yêu cầu mới"))).toBe(true);
  expect(field("Yêu cầu chỉnh sửa")?.props.value).toBe(refinePrompt);
  await press("Thử gửi lại");
  await until(() => expect(textLabels()).toContain("Đề bài mới"));
  expect(refinePosts()).toHaveLength(2);
});

test("refusal and a negative audit verdict remain separate, and blur clears the result", async () => {
  jest.mocked(api.get).mockResolvedValue(initial);
  jest.mocked(api.post).mockResolvedValue({
    edit_log_id: null, suggested_question: { content: null, options: null, refusal_reason: "Yêu cầu nằm ngoài phạm vi." },
    hallucination_audit: { is_hallucinated: false, confidence_score: 0, belief_tree_depth: 0, violations: [] },
  });
  await render(<ReviewDetailScreen />);
  await openRefinement();
  await press("Gửi yêu cầu");
  await until(() => expect(feedbackMessages()).toEqual(expect.arrayContaining([
    "Không phát hiện dấu hiệu ảo giác.", "AI từ chối yêu cầu. Yêu cầu nằm ngoài phạm vi.",
  ])));
  expect(textLabels()).toContain("Độ sâu kiểm định · 0");
  expect(textLabels().some(label => label.includes("0 / 1"))).toBe(true);
  expect(button("Tinh chỉnh tiếp")).toBeUndefined();
  mockFocused = false;
  await render(<ReviewDetailScreen />);
  mockFocused = true;
  await render(<ReviewDetailScreen />);
  expect(root.container.queryAll(node => node.type === "SocialSheet")).toHaveLength(0);
});

test("late response after closing one question does not replace the other question's result", async () => {
  jest.mocked(api.get).mockResolvedValue(initial);
  let finish!: (value: unknown) => void;
  jest.mocked(api.post).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
    .mockResolvedValueOnce({ suggested_question: { content: "Đề xuất cho câu hai" } });
  await render(<ReviewDetailScreen />);
  await openRefinement(0);
  await press("Gửi yêu cầu");
  const sheet = root.container.queryAll(node => node.type === "SocialSheet")[0];
  await act(async () => sheet!.props.onClose());
  await openRefinement(1);
  await press("Gửi yêu cầu");
  await until(() => expect(textLabels()).toContain("Đề xuất cho câu hai"));
  await act(async () => finish(refineFixture));
  expect(textLabels()).toContain("Đề xuất cho câu hai");
  expect(textLabels()).not.toContain("Đề bài mới");
  expect(refinePosts().map(([path]) => path)).toEqual(["/questions/21/ai-refine", "/questions/22/ai-refine"]);
});

test("account switches invalidate a pending result and close the old refinement", async () => {
  jest.mocked(api.get).mockResolvedValue(initial);
  let finish!: (value: unknown) => void;
  jest.mocked(api.post).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  await render(<ReviewDetailScreen />);
  await openRefinement();
  await press("Gửi yêu cầu");
  await act(async () => useAuthStore.setState({ user: { ...teacher, userId: 2 } }));
  await openRefinement();
  await act(async () => finish(refineFixture));
  expect(textLabels()).not.toContain("Đề bài mới");
  expect(button("Gửi yêu cầu")).toBeDefined();
  expect(refinePosts()).toHaveLength(1);
});

test("resolved sessions and accounts without lecturer access have no AI action", async () => {
  jest.mocked(api.get).mockResolvedValue({ ...initial, session_status: "RESOLVED" });
  await render(<ReviewDetailScreen />);
  await until(() => expect(feedbackMessages()).toContain("Đề xuất đã chốt kết quả xét duyệt."));
  expect(button("Tinh chỉnh bằng AI")).toBeUndefined();
  await act(async () => useAuthStore.setState({ user: { ...teacher, role: "STUDENT" } }));
  expect(button("Tinh chỉnh bằng AI")).toBeUndefined();
  await expect(refineQuestion(questionBankScope()!, 21, { prompt: refinePrompt })).rejects.toMatchObject({ status: 403 });
  expect(refinePosts()).toHaveLength(0);
});

test("queue filters by assigned class and search, changes pages in both directions, and opens review", async () => {
  let restricted = false;
  jest.mocked(api.get).mockImplementation(async (path, params) => {
    if (path.endsWith("/my-classes")) return [{ course_class_id: 7, class_code: "OS-A", semester_name: "20251" }];
    if (restricted) throw new ApiError("FORBIDDEN", "Denied", 403);
    return { items: [{ session_id: 10, status: "PENDING", title: "Review now", author: { full_name: "AA0055" } }],
      pagination: params?.after ? { before: 30, has_prev: true } : { after: 50, has_next: true } };
  });
  await render(<ReviewListScreen />);
  await until(() => expect(button("Mở để xét duyệt")).toBeDefined());
  await press("Tất cả lớp phụ trách");
  await until(() => expect(button("OS-A · 20251")).toBeDefined());
  await press("OS-A · 20251");
  await press("Tiêu đề A–Z");
  await act(async () => field("Tìm theo tiêu đề, mã đề xuất, môn hoặc lớp")!.props.onChangeText(" OS "));
  const filters = { q: "OS", course_class_id: 7, sort_by: "title", limit: 10 };
  await until(() => expect(api.get).toHaveBeenCalledWith("/lecturer/sessions/reviewable", filters, expect.anything()));
  await until(() => expect(button("Trang sau")?.props.disabled).toBe(false));
  await press("Trang sau");
  await until(() => expect(button("Trang trước")?.props.disabled).toBe(false));
  expect(api.get).toHaveBeenCalledWith("/lecturer/sessions/reviewable", { ...filters, after: 50 }, expect.anything());
  await press("Trang trước");
  await until(() => expect(button("Mở để xét duyệt")).toBeDefined());
  expect(api.get).toHaveBeenCalledWith("/lecturer/sessions/reviewable", { ...filters, before: 30 }, expect.anything());
  await press("Mở để xét duyệt");
  expect(router.push).toHaveBeenCalledWith({ pathname: "/question/review-detail", params: { sessionId: "10" } });
  restricted = true;
  await act(async () => { await queryClient.invalidateQueries({ queryKey: ["review"] }); });
  await until(() => expect(button("Mở để xét duyệt")).toBeUndefined());
});

test("lecturer compares saved answers, edits an option without dropping its image, and retries a failed check", async () => {
  let retried = false;
  jest.mocked(api.get).mockImplementation(async path => {
    if (path === session + "/questions/21/duplicate-matches")
      return [{ question_id: 71, content: "Match", options: [{ key: "A", is_correct: true }], explanation: "Comparison solution" }];
    return { ...initial, items: [{ ...first, can_retry_duplicate_check: !retried }, initial.items[1]] };
  });
  jest.mocked(api.put).mockResolvedValue({ question_id: 21, status: "PENDING" });
  jest.mocked(api.post).mockImplementation(async () => { retried = true; return null; });
  await render(<ReviewDetailScreen />);
  await until(() => expect(button("Sửa câu 1")).toBeDefined());
  expect(root.container.queryAll(n => n.type === "SubmissionQuestions")[0]!.props.item.questions[0]).not.toHaveProperty("source");
  await press("Xem câu đối sánh");
  await until(() => expect(root.container.queryAll(n => n.type === "SubmissionQuestions" && n.props.showInteractions === false)[0]?.props.item.questions[0].explanation).toBe("Comparison solution"));
  await press("Sửa câu 1");
  const topic = root.container.queryAll(n => n.type === "QuestionTopicPicker")[0]!;
  expect(topic.props.subjectId).toBe(8);
  await act(async () => {
    field("Nội dung phương án")!.props.onChangeText("Edited");
    topic.props.onChange(undefined);
  });
  await press("Chuyển về chờ");
  await press("Lưu chỉnh sửa");
  await until(() => expect(button("Lưu chỉnh sửa")).toBeUndefined());
  expect(api.put).toHaveBeenCalledWith("/lecturer/questions/21", { clear_topic: true, auto_approve: false,
    options: [{ key: "A", text: "Edited", media_id: 4, is_correct: true }, { key: "B", text: "Second", is_correct: false }] }, { skipRefresh: true });
  await press("Yêu cầu dò trùng lại");
  await until(() => expect(button("Yêu cầu dò trùng lại")).toBeUndefined());
  expect(api.post).toHaveBeenCalledWith("/lecturer/questions/21/retry-duplicate-check", undefined, { skipRefresh: true });
});

test("batch decisions use selected IDs and completion requires confirmation then switches to read-only", async () => {
  let closed = false;
  jest.mocked(api.get).mockImplementation(async () => ({ ...initial, session_status: closed ? "RESOLVED" : "REVIEWING" }));
  jest.mocked(api.post).mockImplementation(async path => { if (path.endsWith("complete-review")) closed = true; return null; });
  await render(<ReviewDetailScreen />);
  await until(() => expect(button("Chọn nhiều câu")).toBeDefined());
  await press("Chọn nhiều câu");
  await press("Chọn câu 1");
  await press("Chọn câu 2");
  await press("Sai đáp án");
  await act(async () => field("Phản hồi (tối đa 1000 ký tự)")!.props.onChangeText("Đọc lại lời giải"));
  await press("Từ chối các câu đã chọn");
  expect(api.post).not.toHaveBeenCalled();
  await act(async () => jest.mocked(Alert.alert).mock.lastCall![2]!.find(b => b.text === "Từ chối")!.onPress!());
  await until(() => expect(button("Chọn nhiều câu")?.props.disabled).toBe(false));
  expect(api.post).toHaveBeenCalledWith("/lecturer/sessions/reject", { question_ids: [21,22], rejection_code: "INCORRECT_ANSWER", reason: "Đọc lại lời giải" }, { skipRefresh: true });
  await press("Hoàn tất xét duyệt");
  expect(closed).toBe(false);
  await act(async () => jest.mocked(Alert.alert).mock.lastCall![2]!.find(b => b.text === "Chốt kết quả")!.onPress!());
  await until(() => expect(button("Hoàn tất xét duyệt")).toBeUndefined());
  expect(button("Sửa câu 1")).toBeUndefined();
  expect(button("Duyệt câu 1")).toBeUndefined();
  expect(button("Yêu cầu dò trùng lại")).toBeUndefined();
  expect(button("Xem câu đối sánh")).toBeDefined();
});

test("guarded detail hides cached questions after access is revoked and students never open a session", async () => {
  useAuthStore.setState({ user: { ...teacher, role: "STUDENT" } });
  jest.mocked(api.get).mockResolvedValue(initial);
  await render(<ReviewDetailScreen />);
  expect(api.get).not.toHaveBeenCalled();
  await act(async () => { useAuthStore.setState({ user: teacher }); });
  await until(() => expect(button("Duyệt câu 1")).toBeDefined());
  jest.mocked(api.get).mockRejectedValue(new ApiError("DENIED", "Denied", 403));
  await press("Cập nhật kết quả dò trùng");
  await until(() => expect(root.container.queryAll(n => n.type === "SubmissionQuestions")).toHaveLength(0));
  expect(button("Hoàn tất xét duyệt")).toBeUndefined();
});

test("rejecting one question opens its reason panel in place and sends only after confirming", async () => {
  jest.mocked(api.get).mockImplementation(async () => ({ ...initial, session_status: "REVIEWING" }));
  jest.mocked(api.post).mockImplementation(async () => null);
  await render(<ReviewDetailScreen />);
  await until(() => expect(button("Từ chối câu 1")).toBeDefined());
  await press("Từ chối câu 1");
  expect(api.post).not.toHaveBeenCalled();
  expect(button("Duyệt câu 2")?.props.disabled).toBe(true);
  await press("Trùng lặp");
  await act(async () => field("Phản hồi (tối đa 1000 ký tự)")!.props.onChangeText("Đã có trong ngân hàng"));
  await press("Hủy");
  expect(api.post).not.toHaveBeenCalled();
  await press("Từ chối câu 1");
  await press("Trùng lặp");
  await press("Xác nhận từ chối");
  await until(() => expect(api.post).toHaveBeenCalledWith("/lecturer/sessions/reject", { question_ids: [21], rejection_code: "DUPLICATE" }, { skipRefresh: true }));
});
