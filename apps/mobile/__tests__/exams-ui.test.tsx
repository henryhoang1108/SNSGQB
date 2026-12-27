jest.mock("../src/components/BackToTop", () => ({ useBackToTop: () => ({ ref: { current: null }, onScroll: jest.fn(), show: false, scrollTop: jest.fn() }), BackToTopButton: "BackToTopButton" }));
import { act, type ReactElement } from "react";
import { createRoot } from "test-renderer";
import { QueryClientProvider } from "@tanstack/react-query";
import { router, usePreventRemove } from "expo-router";
import { api, ApiError } from "@/api/client";
import { queryClient } from "@/api/query-client";
import { useAuthStore } from "@/store/auth.store";
import ExamsScreen from "../src/features/exams/ExamsScreen";
import GenerateExamScreen from "../src/features/exams/GenerateExamScreen";
import ExamDetailScreen from "../src/features/exams/ExamDetailScreen";
import { exportAndShareExam, exportAndShareSubject } from "../src/features/exams/export";
import { demoExam, demoExamClasses } from "./fixtures/exams";

jest.mock("react-native", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  return { Text: "Text", View: "View", Switch: "Switch", RefreshControl: "RefreshControl",
    FlatList: ({ data, keyExtractor, renderItem, refreshControl, ListHeaderComponent, ListEmptyComponent, ListFooterComponent }: any) =>
      React.createElement("FlatList", null, refreshControl, ListHeaderComponent, data.length ? data.map((item: unknown, index: number) =>
        React.createElement(React.Fragment, { key: keyExtractor(item, index) }, renderItem({ item, index }))) : ListEmptyComponent, ListFooterComponent) };
});
jest.mock("react-native-safe-area-context", () => ({ SafeAreaView: "SafeAreaView" }));
jest.mock("@/components/design", () => ({ Icon: "Icon" }));
jest.mock("@/components/Chip", () => ({ Chip: "Chip", SearchField: "SearchField" }));
jest.mock("@/components/PressableCard", () => ({ PressableCard: "PressableCard", ListHero: "ListHero" }));
jest.mock("expo-router", () => ({ useScrollToTop: jest.fn(), router: { push: jest.fn(), replace: jest.fn() }, useLocalSearchParams: () => ({ examId: "8501" }), usePreventRemove: jest.fn() }));
jest.mock("@/components/ui", () => ({ AppButton: "AppButton", AppCard: "AppCard", AppTextInput: "AppTextInput", EmptyState: "EmptyState",
  ErrorState: "ErrorState", Feedback: "Feedback", LoadingState: "LoadingState", ScreenContainer: "ScreenContainer" }));
jest.mock("@/theme/useAppTheme", () => ({ useAppTheme: () => ({ colors: {}, typography: {} }) }));
jest.mock("../src/features/practice/components", () => ({ PracticeImage: "PracticeImage" }));
jest.mock("../src/features/exams/export", () => ({ exportAndShareExam: jest.fn(), exportAndShareSubject: jest.fn() }));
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
  api: { get: jest.fn(), post: jest.fn() },
}));

const teacher = { userId: 1, username: "teacher", fullName: "Giảng viên", role: "LECTURER" as const };
const owner = "live:1:1";
const subjects = [{ subject_id: 101, code: "DB", name: "Dữ liệu" }, { subject_id: 102, code: "OS", name: "Hệ điều hành" }];
const bank = { subject_id: 101, total_questions: 4, statistic: { easy_count: 3, hard_count: 1 }, topics: [
  { topic_id: 12, topic_name: "SQL", total_questions: 3, statistic: { easy_count: 3 } },
  { topic_id: null, total_questions: 1, statistic: { hard_count: 1 } }] };
const shared = { fileName: "exam.pdf", mimeType: "application/pdf", file_size_mb: 0.1, questions_count: 2 };
const base = "/lecturer/exams";
let root: ReturnType<typeof createRoot>;
const defaults = queryClient.getDefaultOptions();
beforeAll(() => queryClient.setDefaultOptions({
  queries: { ...defaults.queries, gcTime: Infinity }, mutations: { ...defaults.mutations, gcTime: Infinity },
}));
afterAll(() => queryClient.setDefaultOptions(defaults));
beforeEach(() => {
  jest.resetAllMocks();
  queryClient.clear();
  useAuthStore.setState({ user: teacher });
  jest.mocked(exportAndShareExam).mockResolvedValue(shared);
  jest.mocked(exportAndShareSubject).mockResolvedValue(shared);
  root = createRoot();
});
afterEach(async () => {
  await act(async () => root.unmount());
  queryClient.clear();
});
function render(screen: ReactElement) { return act(async () => root.render(<QueryClientProvider client={queryClient}>{screen}</QueryClientProvider>)); }
function button(title: string) {
  return root.container.queryAll(n => (n.type === "AppButton" || n.type === "Chip") && n.props.title === title)[0]
    ?? root.container.queryAll(n => n.type === "PressableCard" && String(n.props.accessibilityLabel).startsWith(title))[0]
    ?? root.container.queryAll(n => n.type === "ListHero" && n.props.action?.title === title).map(n => ({ props: { onPress: n.props.action.onPress, disabled: false } as Record<string, any> }))[0];
}
function toggle(label: string) { return root.container.queryAll(n => n.type === "Switch" && n.props.accessibilityLabel === label)[0]!; }
function textNodes(content: string) { return root.container.queryAll(n => n.type === "Text" && n.children.join("").includes(content)); }
async function press(title: string) {
  const item = button(title);
  expect(item).toBeDefined();
  expect(item!.props.disabled).not.toBe(true);
  await act(async () => item!.props.onPress());
}
async function enter(label: string, value: string) {
  const item = root.container.queryAll(n => n.type === "AppTextInput" && n.props.label === label)[0];
  expect(item).toBeDefined();
  await act(async () => item!.props.onChangeText(value));
}
async function until(check: () => void) {
  for (let i = 0; ; i++) {
    try { check(); return; } catch (error) {
      if (i >= 100) throw error;
      await act(async () => { await new Promise(resolve => setTimeout(resolve, 10)); });
    }
  }
}

test("list exposes loading, retry after a denied response, empty state and pull-to-refresh", async () => {
  let reject!: (reason: Error) => void;
  jest.mocked(api.get).mockImplementationOnce(() => new Promise((_ok, fail) => { reject = fail; })).mockResolvedValue({ items: [] });
  await render(<ExamsScreen />);
  expect(root.container.queryAll(n => n.type === "LoadingState")).toHaveLength(1);
  await act(async () => reject(new ApiError("DENIED", "Denied", 403)));
  await until(() => expect(root.container.queryAll(n => n.type === "ErrorState")).toHaveLength(1));
  expect(root.container.queryAll(n => n.type === "EmptyState")).toHaveLength(0);
  await act(async () => root.container.queryAll(n => n.type === "ErrorState")[0]!.props.onRetry());
  await until(() => expect(root.container.queryAll(n => n.type === "EmptyState")).toHaveLength(1));
  await act(async () => root.container.queryAll(n => n.type === "RefreshControl")[0]!.props.onRefresh());
  expect(api.get).toHaveBeenCalledTimes(3);
});

test("selected subject persists through both pages, exposes the bank and limits study exports to a current assignment", async () => {
  jest.mocked(api.get).mockImplementation(async (path, params) => {
    if (path === "/subjects") return subjects;
    if (path.endsWith("/my-classes")) return demoExamClasses();
    if (path.endsWith("/summary")) return bank;
    if (path === base + "/my-exams") return { items: [demoExam()], pagination: params?.after ? { before: 30, has_prev: true } : { after: 50, has_next: true } };
    throw new Error(path);
  });
  await render(<ExamsScreen />);
  await until(() => expect(button("Xem đề thi")).toBeDefined());
  await press("Tạo đề thi");
  expect(router.push).toHaveBeenCalledWith("/question/exam-generate");
  await press("Tất cả môn học");
  await until(() => expect(button("DB · Dữ liệu")).toBeDefined());
  await press("DB · Dữ liệu");
  await until(() => expect(button("Trang sau")?.props.disabled).toBe(false));
  await press("Trang sau");
  await until(() => expect(button("Trang trước")?.props.disabled).toBe(false));
  expect(api.get).toHaveBeenCalledWith(base + "/my-exams", { subject_id: 101, after: 50, limit: 10 }, expect.anything());
  await press("Trang trước");
  await until(() => expect(button("Xem đề thi")).toBeDefined());
  expect(api.get).toHaveBeenCalledWith(base + "/my-exams", { subject_id: 101, before: 30, limit: 10 }, expect.anything());
  await press("Xem đề thi");
  expect(router.push).toHaveBeenCalledWith({ pathname: "/question/exam-detail", params: { examId: "8501" } });
  await press("Xem thống kê ngân hàng");
  await until(() => expect(textNodes("4 câu có thể tạo đề")).toHaveLength(1));
  expect(textNodes("Chưa gắn chủ đề · 1 câu")).toHaveLength(1);
  expect(toggle("Kèm đáp án và lời giải").props.value).toBe(true);
  await press("Excel (XLSX)");
  await press("Tải và lưu/chia sẻ");
  expect(exportAndShareSubject).toHaveBeenCalledWith(owner, 101, { format: "xlsx", include_answer: true }, expect.any(Function));
  await press("Dữ liệu");
  await press("OS · Hệ điều hành");
  await until(() => expect(api.get).toHaveBeenCalledWith(base + "/my-exams", { subject_id: 102, limit: 10 }, expect.anything()));
  expect(button("Tải và lưu/chia sẻ")).toBeUndefined();
  expect(button("Xem thống kê ngân hàng")).toBeDefined();
});

test("generation uses current classes, bank topic IDs and untagged, validates weights and opens the returned exam", async () => {
  jest.mocked(api.get).mockImplementation(async path => {
    if (path === "/subjects") return subjects;
    if (path.endsWith("/my-classes")) return demoExamClasses();
    if (path === base + "/question-bank/101/summary") return bank;
    throw new Error(path);
  });
  jest.mocked(api.post).mockResolvedValue(demoExam());
  await render(<GenerateExamScreen />);
  await until(() => expect(button("DB Dữ liệu")).toBeDefined());
  expect(jest.mocked(usePreventRemove).mock.lastCall?.[0]).toBe(false);
  expect(button("OS Hệ điều hành")).toBeUndefined();
  await press("DB Dữ liệu");
  expect(jest.mocked(usePreventRemove).mock.lastCall?.[0]).toBe(true);
  await press("DEMO-L01");
  await until(() => expect(button("SQL · 3 câu")).toBeDefined());
  await press("SQL · 3 câu");
  await enter("Trọng số · SQL", "0.5");
  await press("Tạo đề thi");
  expect(api.post).not.toHaveBeenCalled();
  expect(root.container.queryAll(n => n.type === "Feedback" && n.props.message === "Tổng trọng số chủ đề phải bằng 1")).toHaveLength(1);
  await press("Chưa gắn chủ đề · 1 câu");
  await enter("Trọng số · Chưa gắn chủ đề", "0,5");
  await enter("Số câu", "2");
  await act(async () => toggle("Đảo phương án trả lời").props.onValueChange(true));
  await press("Tạo đề thi");
  await until(() => expect(router.replace).toHaveBeenCalledWith({ pathname: "/question/exam-detail", params: { examId: "8501" } }));
  expect(jest.mocked(usePreventRemove).mock.lastCall?.[0]).toBe(false);
  expect(api.post).toHaveBeenCalledWith(base + "/generate", { subject_id: 101, class_ids: [9501], question_count: 2,
    topic_weights: { "12": 0.5, untagged: 0.5 }, shuffle_options: true, include_answer_key: false }, { skipRefresh: true });
});

test.each([400, 403])("detail displays frozen matrices and supplied answer flags, defaults export to no key and clears stale data on HTTP %s", async status => {
  jest.mocked(api.get).mockResolvedValue({ exam_id: 8501, questions: [{ options: [
    { key: "A", text: "First" }, { key: "B", text: "Second", is_correct: true }] }],
    difficulty_matrix: { requested: { easy: 1 }, actual: { easy_count: 2 } },
    topic_matrix: { rows: [{ topic_name: "SQL", requested_weight: 1, requested_count: 2, actual_count: 2, actual_by_difficulty: { easy_count: 2 } }] } });
  await render(<ExamDetailScreen />);
  await until(() => expect(button("Tải và lưu/chia sẻ")).toBeDefined());
  expect(textNodes("Dễ · 100% · 2 câu")).toHaveLength(1);
  expect(textNodes("SQL · 100% · Yêu cầu 2 câu · Đã chọn 2 câu")).toHaveLength(1);
  expect(textNodes("Đáp án đúng")).toHaveLength(1);
  expect(textNodes("B. Second · Đáp án đúng")).toHaveLength(1);
  expect(toggle("Kèm bảng đáp án").props.value).toBe(false);
  await press("Tải và lưu/chia sẻ");
  expect(exportAndShareExam).toHaveBeenCalledWith(owner, 8501, { format: "pdf", include_answer_key: false }, expect.any(Function));
  jest.mocked(api.get).mockRejectedValue(new ApiError("UNAVAILABLE", "Unavailable", status));
  await act(async () => { await queryClient.invalidateQueries({ queryKey: ["exams"] }); });
  await until(() => expect(button("Tải và lưu/chia sẻ")).toBeUndefined());
  expect(textNodes("Second")).toHaveLength(0);
});

test("direct student navigation cannot read, generate or export exams", async () => {
  useAuthStore.setState({ user: { ...teacher, role: "STUDENT" } });
  for (const screen of [<ExamsScreen />, <GenerateExamScreen />, <ExamDetailScreen />]) {
    await render(screen);
    expect(root.container.queryAll(n => n.type === "Feedback")).toHaveLength(1);
    expect(button("Tạo đề thi")).toBeUndefined();
    expect(button("Tải và lưu/chia sẻ")).toBeUndefined();
  }
  expect(api.get).not.toHaveBeenCalled();
  expect(api.post).not.toHaveBeenCalled();
});
