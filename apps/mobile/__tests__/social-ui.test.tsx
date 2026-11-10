jest.mock("react-native", () => ({ FlatList: "FlatList", RefreshControl: "RefreshControl", Text: "Text", View: "View", Alert: { alert: jest.fn() } }));
jest.mock("react-native-safe-area-context", () => ({ SafeAreaView: "SafeAreaView" }));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), replace: jest.fn() }, useLocalSearchParams: () => ({ postId: "11" }) }));
jest.mock("@/components/ui", () => ({ AppButton: "AppButton", AppCard: "AppCard", EmptyState: "EmptyState", ErrorState: "ErrorState", Feedback: "Feedback", LoadingState: "LoadingState", ScreenContainer: "ScreenContainer" }));
jest.mock("@/components/design", () => ({ Brand: "Brand" }));
jest.mock("@/theme/useAppTheme", () => ({ useAppTheme: () => ({ colors: {}, typography: {} }) }));
jest.mock("@/demo", () => ({ DEMO_MODE: false }));
jest.mock("@/store/auth.store", () => ({ useAuthStore: jest.fn(() => 7) }));
jest.mock("../src/features/questionbank/selection.store", () => ({ questionBankScope: () => "scope" }));
jest.mock("../src/features/social/queries", () => ({ usePost: jest.fn(), useSocialFeed: jest.fn(), useSocialOwner: () => "scope", useSocialWrite: jest.fn() }));
jest.mock("../src/features/social/service", () => ({ socialError: (error: Error) => error.message }));
jest.mock("../src/features/social/components", () => ({ PostBody: "PostBody", AuthorLine: "AuthorLine" }));
import { Alert } from "react-native";
import { router } from "expo-router";
import { usePost, useSocialFeed, useSocialWrite } from "../src/features/social/queries";
import FeedScreen from "../src/features/social/FeedScreen";
import PostScreen from "../src/features/social/PostScreen";
const mode = jest.requireMock<{ DEMO_MODE: boolean }>("@/demo");
function elements(node: any): any[] {
  if (node == null || typeof node !== "object") return [];
  if (Array.isArray(node)) return node.flatMap(elements);
  return [node, ...elements(node.props?.children)];
}
beforeEach(() => { jest.clearAllMocks(); mode.DEMO_MODE = false; });
test("feed distinguishes loading/empty/error and wires retry without sample fallback", () => {
  for (const state of [{ isPending: true, expected: "LoadingState" }, { isPending: false, expected: "EmptyState" }, { isPending: false, error: new Error("Offline"), expected: undefined }]) {
    const refetch = jest.fn(); jest.mocked(useSocialFeed).mockReturnValue({ ...state, refetch, data: { pages: [{ items: [] }] } } as any);
    const list = elements(FeedScreen()).find(n => n.type === "FlatList"); expect(list.props.data).toEqual([]); expect(list.props.ListEmptyComponent?.type).toBe(state.expected);
    if (state.error) { elements(list.props.ListHeaderComponent).find(n => n.type === "ErrorState").props.onRetry(); expect(refetch).toHaveBeenCalledTimes(1); }
  }
});
test("feed pagination uses real rows and avoids automatic next-page retries after error", () => {
  const fetchNextPage = jest.fn(); const refetch = jest.fn();
  jest.mocked(useSocialFeed).mockReturnValue({ hasNextPage: true, isFetchNextPageError: true, fetchNextPage, refetch, data: { pages: [{ items: [{ feed_id: 1, target_type: "POST", target_id: 11 }] }] } } as any);
  const list = elements(FeedScreen()).find(n => n.type === "FlatList"); expect(list.props.data).toHaveLength(1);
  list.props.onEndReached(); expect(fetchNextPage).not.toHaveBeenCalled(); list.props.ListFooterComponent.props.onPress(); expect(fetchNextPage).toHaveBeenCalledTimes(1);
  list.props.refreshControl.props.onRefresh(); expect(refetch).toHaveBeenCalledTimes(1);
});
test("demo Feed renders an explicit Live requirement and never a sample list", () => {
  mode.DEMO_MODE = true; jest.mocked(useSocialFeed).mockReturnValue({} as any);
  expect(elements(FeedScreen()).some(n => n.type === "FlatList")).toBe(false);
  expect(elements(FeedScreen()).some(n => n.type === "Feedback" && n.props.message.includes("không có dữ liệu demo"))).toBe(true);
});
test.each([7, 99])("post author %s controls edit/delete action visibility", userId => {
  jest.mocked(usePost).mockReturnValue({ data: { post_id: 11, author: { user_id: userId } } } as any); jest.mocked(useSocialWrite).mockReturnValue({} as any);
  const nodes = elements(PostScreen()); expect(nodes.some(n => n.props?.title === "Sửa bài viết")).toBe(userId === 7); expect(nodes.some(n => n.props?.title === "Xóa bài viết")).toBe(userId === 7);
});
test("all three reactions are exposed, selected toggle label uses server and sends exact action", () => {
  jest.mocked(usePost).mockReturnValue({ data: { post_id: 11, my_reaction: "LOVE" } } as any); const mutate = jest.fn(); jest.mocked(useSocialWrite).mockReturnValue({ mutate } as any);
  const nodes = elements(PostScreen()); const selected = nodes.find(n => n.props?.title === "✓ LOVE · Bấm để gỡ"); expect(selected).toBeDefined(); selected.props.onPress();
  expect(mutate).toHaveBeenCalledWith({ owner: "scope", action: { kind: "reaction", postId: 11, reaction: "LOVE" } });
  expect(nodes.some(n => n.props?.title === "LIKE")).toBe(true); expect(nodes.some(n => n.props?.title === "WOW")).toBe(true);
});
test("post delete requires confirmation and navigates only on server success", () => {
  const mutate = jest.fn(); jest.mocked(useSocialWrite).mockReturnValue({ mutate } as any); jest.mocked(usePost).mockReturnValue({ data: { author: { user_id: 7 } } } as any);
  elements(PostScreen()).find(n => n.props?.title === "Xóa bài viết").props.onPress(); expect(mutate).not.toHaveBeenCalled();
  const actions = jest.mocked(Alert.alert).mock.calls[0]![2]!; actions.find(a => a.text === "Xóa")!.onPress!(); expect(router.replace).not.toHaveBeenCalled();
  mutate.mock.calls[0]![1].onSuccess(); expect(router.replace).toHaveBeenCalledWith("/(tabs)");
});
jest.mock("@/features/discovery/NotificationsScreen", () => ({ NotificationEntry: "NotificationEntry" }));
jest.mock("react", () => ({ ...jest.requireActual("react"), useState: jest.fn((initial: unknown) => [initial, jest.fn()]) }));
jest.mock("../src/features/social/FeedHeader", () => ({ FeedHeader: "FeedHeader" }));
