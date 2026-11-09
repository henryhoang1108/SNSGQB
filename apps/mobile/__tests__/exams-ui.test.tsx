jest.mock("react-native", () => ({ FlatList: "FlatList", RefreshControl: "RefreshControl", View: "View", Text: "Text" }));
jest.mock("react-native-safe-area-context", () => ({ SafeAreaView: "SafeAreaView" }));
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("@/components/ui", () => ({ AppButton: "AppButton", AppCard: "AppCard", EmptyState: "EmptyState", ErrorState: "ErrorState", Feedback: "Feedback", LoadingState: "LoadingState", ScreenContainer: "ScreenContainer" }));
jest.mock("@/theme/useAppTheme", () => ({ useAppTheme: () => ({ colors: {}, typography: {} }) }));
jest.mock("@/demo", () => ({ DEMO_MODE: false }));
jest.mock("@/store/auth.store", () => ({ useAuthStore: jest.fn() }));
jest.mock("../src/features/questionbank/components", () => ({ DemoNotice: "DemoNotice" }));
jest.mock("../src/features/practice/components", () => ({ PracticeImage: "PracticeImage" }));
jest.mock("../src/features/exams/queries", () => ({ useMyExams: jest.fn() }));
jest.mock("../src/features/exams/service", () => ({ examError: (error: Error) => error.message }));
import { router } from "expo-router";
import { useAuthStore } from "@/store/auth.store";
import { useMyExams } from "../src/features/exams/queries";
import ExamsScreen from "../src/features/exams/ExamsScreen";
import { ExamQuestions } from "../src/features/exams/components";
function elements(node: any): any[] {
  if (node == null || typeof node !== "object") return [];
  if (Array.isArray(node)) return node.flatMap(elements);
  return [node, ...elements(node.props?.children)];
}
function text(node: any): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node !== "object") return String(node);
  if (Array.isArray(node)) return node.map(text).join("");
  return text(node.props?.children);
}
const mode = jest.requireMock<{ DEMO_MODE: boolean }>("@/demo");
beforeEach(() => {
  jest.clearAllMocks(); mode.DEMO_MODE = false;
  jest.mocked(useAuthStore).mockReturnValue("LECTURER");
});
test("exam list differentiates loading, empty, error with retry and refresh", () => {
  for (const state of [{ isPending: true, expected: "LoadingState" }, { isPending: false, expected: "EmptyState" }, { isPending: false, error: new Error("Offline"), expected: undefined }]) {
    const refetch = jest.fn();
    jest.mocked(useMyExams).mockReturnValue({ ...state, refetch, data: { pages: [{ items: [] }] } } as any);
    const list = elements(ExamsScreen({})).find(n => n.type === "FlatList");
    expect(list.props.ListEmptyComponent?.type).toBe(state.expected);
    list.props.refreshControl.props.onRefresh(); expect(refetch).toHaveBeenCalledTimes(1);
    if (state.error) elements(list.props.ListHeaderComponent).find(n => n.type === "ErrorState").props.onRetry();
    expect(refetch).toHaveBeenCalledTimes(state.error ? 2 : 1);
  }
});
test("pagination and detail navigation use real response ID", () => {
  const fetchNextPage = jest.fn();
  jest.mocked(useMyExams).mockReturnValue({ hasNextPage: true, fetchNextPage, data: { pages: [{ items: [{ exam_id: 9 }] }] } } as any);
  const list = elements(ExamsScreen({})).find(n => n.type === "FlatList");
  list.props.ListFooterComponent.props.onPress(); expect(fetchNextPage).toHaveBeenCalledTimes(1);
  const row = list.props.renderItem({ item: { exam_id: 9 } });
  elements(row).find(n => n.type === "AppButton").props.onPress(); expect(router.push).toHaveBeenCalledWith({ pathname: "/question/exam-detail", params: { examId: "9" } });
});
test("live student sees explanation while demo student may preview", () => {
  jest.mocked(useAuthStore).mockReturnValue("STUDENT"); jest.mocked(useMyExams).mockReturnValue({ data: { pages: [] } } as any);
  expect(elements(ExamsScreen({})).some(n => n.type === "FlatList")).toBe(false);
  mode.DEMO_MODE = true; expect(elements(ExamsScreen({})).some(n => n.type === "FlatList")).toBe(true);
});
test("exam questions reveal correctness only when backend supplies true; no inferred explanation", () => {
  const hidden = ExamQuestions({ exam: { questions: [{ content: "Question", options: [{ key: "A", text: "Option" }] }] } });
  expect(text(hidden)).not.toContain("Đáp án đúng");
  const visible = ExamQuestions({ exam: { questions: [{ options: [{ key: "A", text: "Option", is_correct: true }] }] } });
  expect(text(visible)).toContain("Đáp án đúng (backend)");
  expect(text(visible)).not.toContain("Giải thích");
});
