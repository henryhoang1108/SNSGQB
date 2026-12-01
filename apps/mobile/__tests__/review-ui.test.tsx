import { act, type ReactElement } from "react";
import { createRoot } from "test-renderer";
import { QueryClientProvider } from "@tanstack/react-query";
import { Alert } from "react-native";
import { router } from "expo-router";
import { api, ApiError } from "@/api/client";
import { queryClient } from "@/api/query-client";
import { useAuthStore } from "@/store/auth.store";
import ReviewDetailScreen from "../src/features/review/ReviewDetailScreen";
import ReviewListScreen from "../src/features/review/ReviewListScreen";

jest.mock("react-native", () => ({ Text: "Text", View: "View", Pressable: "Pressable", RefreshControl: "RefreshControl", Alert: { alert: jest.fn() } }));
jest.mock("expo-router", () => ({ router: { push: jest.fn() }, useLocalSearchParams: () => ({ sessionId: "10" }) }));
jest.mock("@/components/ui", () => ({ AppButton: "AppButton", AppCard: "AppCard", AppTextInput: "AppTextInput", EmptyState: "EmptyState",
  ErrorState: "ErrorState", Feedback: "Feedback", LoadingState: "LoadingState", ScreenContainer: "ScreenContainer" }));
jest.mock("@/components/design", () => ({ Icon: "Icon" }));
jest.mock("@/theme/useAppTheme", () => ({ useAppTheme: () => ({ colors: {}, typography: {} }) }));
jest.mock("../src/features/questionbank/ProposalHeading", () => ({ ProposalHeading: "ProposalHeading" }));
jest.mock("../src/features/questionbank/submissions.components", () => ({ SubmissionQuestions: "SubmissionQuestions", SubmissionStatus: "SubmissionStatus" }));
jest.mock("../src/features/questionbank/QuestionTopicPicker", () => ({ QuestionTopicPicker: "QuestionTopicPicker" }));
jest.mock("../src/features/questionbank/QuestionImageControl", () => ({ QuestionImageControl: "QuestionImageControl" }));
jest.mock("../src/features/social/CommentsButton", () => ({ CommentsButton: "CommentsButton" }));
jest.mock("../src/features/social/TargetReactions", () => ({ TargetReactions: "TargetReactions" }));
jest.mock("../src/features/social/components", () => ({ SocialImage: "SocialImage" }));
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
let root: ReturnType<typeof createRoot>;
const defaultOptions = queryClient.getDefaultOptions();
beforeAll(() => queryClient.setDefaultOptions({
  queries: { ...defaultOptions.queries, gcTime: Infinity }, mutations: { ...defaultOptions.mutations, gcTime: Infinity },
}));
afterAll(() => queryClient.setDefaultOptions(defaultOptions));
beforeEach(() => {
  jest.resetAllMocks();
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
  await act(async () => field("Tìm tiêu đề, mã phiên, môn, lớp, học kỳ hoặc ID phiên")!.props.onChangeText(" OS "));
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
  await act(async () => jest.mocked(Alert.alert).mock.lastCall![2]!.find(b => b.text === "Chốt phiên")!.onPress!());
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
