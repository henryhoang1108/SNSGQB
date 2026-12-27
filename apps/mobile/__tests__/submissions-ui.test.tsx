jest.mock("../src/features/social/TargetReactions", () => ({ TargetReactions: "TargetReactions" }));
jest.mock("react-native", () => ({ FlatList: "FlatList", RefreshControl: "RefreshControl", Text: "Text", View: "View", Alert: { alert: jest.fn() } }));
jest.mock("react-native-safe-area-context", () => ({ SafeAreaView: "SafeAreaView" }));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), replace: jest.fn() }, useLocalSearchParams: () => ({ sessionId: "8101" }) }));
jest.mock("@/components/ui", () => ({ AppButton: "AppButton", AppCard: "AppCard", EmptyState: "EmptyState", ErrorState: "ErrorState", LoadingState: "LoadingState", Feedback: "Feedback", ScreenContainer: "ScreenContainer" }));
jest.mock("@/theme/useAppTheme", () => ({ useAppTheme: () => ({ colors: {}, typography: {} }) }));
jest.mock("@/components/design", () => ({ Icon: "Icon" }));
jest.mock("@/components/BackToTop", () => ({ BackToTopButton: "BackToTopButton", useBackToTop: () => ({ ref: { current: null }, onScroll: () => undefined, show: false, scrollTop: () => undefined }) }));
jest.mock("@/features/social/PostSkeleton", () => ({ PostSkeleton: "PostSkeleton" }));
jest.mock("../src/features/questionbank/components", () => ({ DemoNotice: "DemoNotice" }));
jest.mock("../src/features/questionbank/submissions.components", () => ({ SubmissionInfo: "SubmissionInfo", SubmissionQuestions: "SubmissionQuestions", FilterableSubmissionQuestions: "FilterableSubmissionQuestions" }));
jest.mock("@/components/StickyQuestionHeader", () => ({ useStickyQuestions: () => ({ onScroll: undefined, overlay: null, track: () => ({}) }) }));
jest.mock("../src/features/questionbank/submissions.queries", () => ({ useMySubmissions: jest.fn(), useMySubmission: jest.fn(), useManageSubmission: jest.fn() }));
jest.mock("../src/features/questionbank/selection.store", () => ({ questionBankScope: () => "scope" }));
jest.mock("../src/features/questionbank/queries", () => ({ catalogErrorMessage: (e: Error) => e.message }));
jest.mock("../src/features/questionbank/submissions.service", () => ({ submissionMutationError: (e: Error) => e.message }));
jest.mock("../src/features/questionbank/submissions.edit.store", () => ({ useSubmissionEdit: { getState: () => ({}) } }));
jest.mock("../src/features/practice/queries", () => ({ usePracticeCatalog: jest.fn() }));
import { act, type ReactElement } from "react";
import { createRoot } from "test-renderer";
import { Alert } from "react-native";
import { router } from "expo-router";
import { useMySubmissions, useMySubmission, useManageSubmission } from "../src/features/questionbank/submissions.queries";
import SubmissionsScreen from "../src/features/questionbank/SubmissionsScreen";
import SubmissionDetailScreen from "../src/features/questionbank/SubmissionDetailScreen";
import PracticeEntryScreen from "../src/features/practice/PracticeEntryScreen";
import { usePracticeCatalog } from "../src/features/practice/queries";
import { SessionSearchFields } from "../src/features/questionbank/SessionSearchFields";

// Inspect returned element trees without adding a native renderer dependency.
// These tests cover state/action wiring; native rendering remains a device check.
function elements(node: any): any[] {
  if (node == null || typeof node !== "object") return [];
  if (Array.isArray(node)) return node.flatMap(elements);
  return [node, ...elements(node.props?.children)];
}
const listState = (overrides = {}) => ({ error: undefined as Error | undefined, isPending: false, isRefetching: false, isFetchingNextPage: false, hasNextPage: false, data: { pages: [{ contents: [] }] }, refetch: jest.fn(), fetchNextPage: jest.fn(), ...overrides });
let root: ReturnType<typeof createRoot>;
beforeEach(() => { jest.clearAllMocks(); root = createRoot(); });
afterEach(async () => { await act(async () => root.unmount()); });
async function renderList(screen: ReactElement) {
  await act(async () => root.render(screen));
  return root.container.queryAll(n => n.type === "FlatList")[0]!;
}
test("list distinguishes loading, empty and error/retry states", async () => {
  const states = [listState({ isPending: true, data: undefined }), listState(), listState({ error: new Error("Offline") })];
  const types = ["PostSkeleton", "AppCard", undefined];
  for (const [i, state] of states.entries()) {
    jest.mocked(useMySubmissions).mockReturnValue(state as any);
    const list = await renderList(<SubmissionsScreen />);
    expect(list.props.ListEmptyComponent?.type).toBe(types[i]);
    if (state.error) {
      const retry = elements(list.props.ListHeaderComponent).find(n => n.type === "ErrorState");
      expect(retry.props.message).toBe("Offline"); retry.props.onRetry(); expect(state.refetch).toHaveBeenCalledTimes(1);
    }
  }
});
test("list keeps cached rows on next-page failure, retries next page and refreshes", async () => {
  const state = listState({ data: { pages: [{ contents: [{ session_id: 1 }] }] }, error: new Error("Network"), isFetchNextPageError: true, hasNextPage: true });
  jest.mocked(useMySubmissions).mockReturnValue(state as any);
  const list = await renderList(<SubmissionsScreen />);
  expect(list.props.data).toEqual([{ session_id: 1 }]);
  elements(list.props.ListHeaderComponent).find(n => n.type === "ErrorState").props.onRetry();
  expect(state.fetchNextPage).toHaveBeenCalledTimes(1);
  list.props.refreshControl.props.onRefresh(); expect(state.refetch).toHaveBeenCalledTimes(1);
  list.props.ListFooterComponent.props.onPress(); expect(state.fetchNextPage).toHaveBeenCalledTimes(2);
});

test("new proposal starts with a real enrolled-class selection", async () => {
  jest.mocked(useMySubmissions).mockReturnValue(listState() as any);
  const list = await renderList(<SubmissionsScreen />);
  elements(list.props.ListHeaderComponent).find(n => n.props?.title === "Tạo đề xuất").props.onPress();
  expect(router.push).toHaveBeenCalledWith("/question/classes");
});
test("status and subject selections reach the submissions query", async () => {
  jest.mocked(useMySubmissions).mockReturnValue(listState() as any);
  const list = await renderList(<SubmissionsScreen />);
  const header = elements(list.props.ListHeaderComponent);
  await act(async () => {
    header.find(n => n.props.title === "Đang duyệt").props.onPress();
    header.find(n => n.type === SessionSearchFields).props.onSubject(10);
  });
  expect(useMySubmissions).toHaveBeenLastCalledWith(expect.objectContaining({ subject_id: 10, status: "REVIEWING" }));
});
test("a practice catalog entry opens the returned session and can request another page", async () => {
  const item = { session_id: 58, title: "Systems" };
  const state = listState({ data: { pages: [{ contents: [item] }] }, hasNextPage: true });
  jest.mocked(usePracticeCatalog).mockReturnValue(state as any);
  const list = await renderList(<PracticeEntryScreen />);
  const card = list.props.renderItem({ item: list.props.data[0] });
  const pressable = card.type(card.props);
  expect(pressable.props.accessibilityLabel).toBe("Mở bộ câu hỏi Systems");
  pressable.props.onPress();
  expect(router.push).toHaveBeenCalledWith({ pathname: "/question/practice-session", params: { sessionId: "58" } });
  list.props.ListFooterComponent.props.onPress();
  expect(state.fetchNextPage).toHaveBeenCalled();
});
test.each(["PENDING", "REVIEWING", "RESOLVED", null])("detail management visibility follows %s", status => {
  jest.mocked(useMySubmission).mockReturnValue({ data: { session_id: 8101, status }, isPending: false, isFetching: false } as any);
  jest.mocked(useManageSubmission).mockReturnValue({ isPending: false } as any);
  const buttons = elements(SubmissionDetailScreen()).filter(n => n.type === "AppButton");
  expect(buttons.some(n => n.props.title === "Xóa đề xuất")).toBe(status === "PENDING");
  expect(buttons.some(n => n.props.title === "Chỉnh sửa đề xuất")).toBe(status === "PENDING");
});
test("delete opens confirmation first and navigates only after server success", () => {
  const mutate = jest.fn(); jest.mocked(useManageSubmission).mockReturnValue({ isPending: false, mutate } as any);
  jest.mocked(useMySubmission).mockReturnValue({ data: { session_id: 8101, status: "PENDING" }, isPending: false } as any);
  const remove = elements(SubmissionDetailScreen()).find(n => n.props?.title === "Xóa đề xuất");
  remove.props.onPress(); expect(mutate).not.toHaveBeenCalled(); expect(router.replace).not.toHaveBeenCalled();
  const actions = jest.mocked(Alert.alert).mock.calls[0]![2]!; actions.find(a => a.text === "Xóa đề xuất")!.onPress!();
  expect(mutate).toHaveBeenCalledWith({ owner: "scope", id: 8101 }, expect.any(Object));
  expect(router.replace).not.toHaveBeenCalled();
  mutate.mock.calls[0]![1].onSuccess(); expect(router.replace).toHaveBeenCalledWith("/question/submissions");
});
test("a resolved submission offers no edit or delete action", () => {
  const mutate = jest.fn();
  jest.mocked(useManageSubmission).mockReturnValue({ isPending: false, mutate } as any);
  jest.mocked(useMySubmission).mockReturnValue({ data: { status: "RESOLVED" }, isPending: false } as any);
  const buttons = elements(SubmissionDetailScreen()).filter(n => ["Xóa đề xuất", "Chỉnh sửa đề xuất"].includes(n.props?.title));
  expect(buttons).toEqual([]); expect(mutate).not.toHaveBeenCalled();
});
