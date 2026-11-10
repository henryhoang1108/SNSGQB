jest.mock("react-native", () => ({ FlatList: "FlatList", RefreshControl: "RefreshControl", Text: "Text", View: "View", Alert: { alert: jest.fn() } }));
jest.mock("react-native-safe-area-context", () => ({ SafeAreaView: "SafeAreaView" }));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), replace: jest.fn() }, useLocalSearchParams: () => ({ sessionId: "8101" }) }));
jest.mock("@/components/ui", () => ({ AppButton: "AppButton", AppCard: "AppCard", EmptyState: "EmptyState", ErrorState: "ErrorState", LoadingState: "LoadingState", Feedback: "Feedback", ScreenContainer: "ScreenContainer" }));
jest.mock("@/theme/useAppTheme", () => ({ useAppTheme: () => ({ colors: {}, typography: {} }) }));
jest.mock("@/demo", () => ({ DEMO_MODE: false }));
jest.mock("@/components/design", () => ({ Icon: "Icon" }));
jest.mock("../src/features/questionbank/components", () => ({ DemoNotice: "DemoNotice" }));
jest.mock("../src/features/questionbank/submissions.components", () => ({ SubmissionInfo: "SubmissionInfo", SubmissionQuestions: "SubmissionQuestions" }));
jest.mock("../src/features/questionbank/submissions.queries", () => ({ useMySubmissions: jest.fn(), useMySubmission: jest.fn(), useManageSubmission: jest.fn() }));
jest.mock("../src/features/questionbank/selection.store", () => ({ questionBankScope: () => "scope" }));
jest.mock("../src/features/questionbank/queries", () => ({ catalogErrorMessage: (e: Error) => e.message }));
jest.mock("../src/features/questionbank/submissions.service", () => ({ submissionMutationError: (e: Error) => e.message }));
jest.mock("../src/features/questionbank/submissions.edit.store", () => ({ useSubmissionEdit: { getState: () => ({}) } }));
import { Alert } from "react-native";
import { router } from "expo-router";
import { useMySubmissions, useMySubmission, useManageSubmission } from "../src/features/questionbank/submissions.queries";
import SubmissionsScreen from "../src/features/questionbank/SubmissionsScreen";
import SubmissionDetailScreen from "../src/features/questionbank/SubmissionDetailScreen";

// Inspect returned element trees without adding a native renderer dependency.
// These tests cover state/action wiring; native rendering remains a device check.
function elements(node: any): any[] {
  if (node == null || typeof node !== "object") return [];
  if (Array.isArray(node)) return node.flatMap(elements);
  return [node, ...elements(node.props?.children)];
}
const mode = jest.requireMock<{ DEMO_MODE: boolean }>("@/demo");
const listState = (overrides = {}) => ({ error: undefined as Error | undefined, isPending: false, isRefetching: false, isFetchingNextPage: false, hasNextPage: false, data: { pages: [{ contents: [] }] }, refetch: jest.fn(), fetchNextPage: jest.fn(), ...overrides });
beforeEach(() => { jest.clearAllMocks(); mode.DEMO_MODE = false; });
test("list distinguishes loading, empty and error/retry states", () => {
  const states = [listState({ isPending: true, data: undefined }), listState(), listState({ error: new Error("Offline") })];
  const types = ["LoadingState", "EmptyState", undefined];
  states.forEach((state, i) => {
    jest.mocked(useMySubmissions).mockReturnValue(state as any);
    const list = elements(SubmissionsScreen()).find(n => n.type === "FlatList");
    expect(list.props.ListEmptyComponent?.type).toBe(types[i]);
    if (state.error) {
      const retry = elements(list.props.ListHeaderComponent).find(n => n.type === "ErrorState");
      expect(retry.props.message).toBe("Offline"); retry.props.onRetry(); expect(state.refetch).toHaveBeenCalledTimes(1);
    }
  });
});
test("list keeps cached rows on next-page failure, retries next page and refreshes", () => {
  const state = listState({ data: { pages: [{ contents: [{ session_id: 1 }] }] }, error: new Error("Network"), isFetchNextPageError: true, hasNextPage: true });
  jest.mocked(useMySubmissions).mockReturnValue(state as any);
  const list = elements(SubmissionsScreen()).find(n => n.type === "FlatList");
  expect(list.props.data).toEqual([{ session_id: 1 }]);
  elements(list.props.ListHeaderComponent).find(n => n.type === "ErrorState").props.onRetry();
  expect(state.fetchNextPage).toHaveBeenCalledTimes(1);
  list.props.refreshControl.props.onRefresh(); expect(state.refetch).toHaveBeenCalledTimes(1);
  list.props.ListFooterComponent.props.onPress(); expect(state.fetchNextPage).toHaveBeenCalledTimes(2);
});

test("new proposal starts with a real enrolled-class selection", () => {
  jest.mocked(useMySubmissions).mockReturnValue(listState() as any);
  const list = elements(SubmissionsScreen()).find(n => n.type === "FlatList");
  elements(list.props.ListHeaderComponent).find(n => n.props?.title === "Tạo phiên đề xuất").props.onPress();
  expect(router.push).toHaveBeenCalledWith("/question/classes");
});
test.each(["PENDING", "REVIEWING", "RESOLVED", null])("detail management visibility follows %s", status => {
  jest.mocked(useMySubmission).mockReturnValue({ data: { session_id: 8101, status }, isPending: false, isFetching: false } as any);
  jest.mocked(useManageSubmission).mockReturnValue({ isPending: false } as any);
  const buttons = elements(SubmissionDetailScreen()).filter(n => n.type === "AppButton");
  expect(buttons.some(n => n.props.title === "Xóa phiên")).toBe(status === "PENDING");
  expect(buttons.some(n => n.props.title === "Chỉnh sửa phiên")).toBe(status === "PENDING");
});
test("delete opens confirmation first and navigates only after server success", () => {
  const mutate = jest.fn(); jest.mocked(useManageSubmission).mockReturnValue({ isPending: false, mutate } as any);
  jest.mocked(useMySubmission).mockReturnValue({ data: { session_id: 8101, status: "PENDING" }, isPending: false } as any);
  const remove = elements(SubmissionDetailScreen()).find(n => n.props?.title === "Xóa phiên");
  remove.props.onPress(); expect(mutate).not.toHaveBeenCalled(); expect(router.replace).not.toHaveBeenCalled();
  const actions = jest.mocked(Alert.alert).mock.calls[0]![2]!; actions.find(a => a.text === "Xóa phiên")!.onPress!();
  expect(mutate).toHaveBeenCalledWith({ owner: "scope", id: 8101 }, expect.any(Object));
  expect(router.replace).not.toHaveBeenCalled();
  mutate.mock.calls[0]![1].onSuccess(); expect(router.replace).toHaveBeenCalledWith("/question/submissions");
});
test("demo disables both destructive actions and even a direct callback cannot mutate", () => {
  mode.DEMO_MODE = true; const mutate = jest.fn();
  jest.mocked(useManageSubmission).mockReturnValue({ isPending: false, mutate } as any);
  jest.mocked(useMySubmission).mockReturnValue({ data: { status: "PENDING" }, isPending: false } as any);
  const buttons = elements(SubmissionDetailScreen()).filter(n => ["Xóa phiên", "Chỉnh sửa phiên"].includes(n.props?.title));
  expect(buttons).toHaveLength(2); expect(buttons.every(n => n.props.disabled)).toBe(true);
  buttons.find(n => n.props.title === "Xóa phiên").props.onPress(); expect(Alert.alert).not.toHaveBeenCalled(); expect(mutate).not.toHaveBeenCalled();
});
