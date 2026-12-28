jest.mock("expo-image-picker", () => ({ launchImageLibraryAsync: jest.fn(async () => ({ canceled: true })) }));
jest.mock("expo-constants", () => ({ __esModule: true, default: { expoConfig: { extra: {} } } }));
jest.mock("@/store/network.store", () => ({ assertOnline: jest.fn(), useNetworkStore: jest.fn(() => true) }));
jest.mock("react-native", () => ({ FlatList: "FlatList", RefreshControl: "RefreshControl", Text: "Text", View: "View", Pressable: "Pressable", ScrollView: "ScrollView", Alert: { alert: jest.fn() } }));
jest.mock("react-native-safe-area-context", () => ({ SafeAreaView: "SafeAreaView" }));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), replace: jest.fn() }, useLocalSearchParams: () => ({ postId: "11" }), useIsFocused: jest.fn(() => true) }));
jest.mock("@/components/ui", () => ({ AppButton: "AppButton", AppCard: "AppCard", AppTextInput: "AppTextInput", EmptyState: "EmptyState", ErrorState: "ErrorState", Feedback: "Feedback", LoadingState: "LoadingState", ScreenContainer: "ScreenContainer" }));
jest.mock("@/components/design", () => ({ Brand: "Brand", Icon: "Icon", MotionView: "MotionView" }));
jest.mock("@/theme/useAppTheme", () => ({ useAppTheme: () => ({ colors: {}, typography: {} }) }));
jest.mock("@/store/auth.store", () => ({ useAuthStore: jest.fn(() => 7) }));
jest.mock("../src/features/questionbank/selection.store", () => ({ questionBankScope: jest.fn(() => "scope") }));
jest.mock("../src/features/social/queries", () => ({ usePost: jest.fn(), useSocialFeed: jest.fn(), useNewFeedCount: jest.fn(), prefetchPosts: jest.fn(), useSocialOwner: jest.fn(() => "scope"), useReactionState: jest.fn(), useSocialWrite: jest.fn(), recordReaction: jest.fn() }));
jest.mock("../src/features/social/service", () => ({ socialError: (error: Error) => error.message }));
jest.mock("../src/features/social/components", () => ({ PostBody: "PostBody", AuthorLine: "AuthorLine" }));
import { TargetReactions } from "../src/features/social/TargetReactions";
import { ReactionBadge, ReactionPicker, ReactionTotals } from "../src/features/social/ReactionPicker";
import { PostSkeleton } from "../src/features/social/PostSkeleton";
import { Alert } from "react-native";
import { router, useIsFocused } from "expo-router";
import { useNewFeedCount, useReactionState, usePost, useSocialFeed, useSocialWrite, useSocialOwner } from "../src/features/social/queries";
import { questionBankScope } from "../src/features/questionbank/selection.store";
import FeedScreen from "../src/features/social/FeedScreen";
import PostScreen from "../src/features/social/PostScreen";
import { PostCard } from "../src/features/social/PostCard";
import { useAuthStore } from "@/store/auth.store";
import { useNetworkStore } from "@/store/network.store";
import { ApiError } from "@/api/client";
import { reportPost } from "../src/features/social/report";
import { scheduleUndoable } from "@/store/undo.store";
function elements(node: any): any[] {
  if (node == null || typeof node !== "object") return [];
  if (Array.isArray(node)) return node.flatMap(elements);
  return [node, ...elements(node.type === ReactionPicker ? ReactionPicker(node.props) : node.props?.children), ...elements(node.props?.reactionPicker)];
}
const reactState = jest.requireMock<{ begin: () => void; resetState: () => void }>("react");
function renderPost(props: Parameters<typeof PostCard>[0] = { post: { post_id: 11, author: { user_id: 7 } }, postId: 11 }) { reactState.begin(); return PostCard(props); }
beforeEach(() => { jest.clearAllMocks(); reactState.resetState(); jest.mocked(useIsFocused).mockReturnValue(true); jest.mocked(useSocialOwner).mockReturnValue("scope"); jest.mocked(questionBankScope).mockReturnValue("scope"); jest.mocked(useSocialWrite).mockReturnValue({ mutate: jest.fn(), isPending: false } as any); });
test("feed distinguishes loading/empty/error and wires retry without sample fallback", () => {
  for (const state of [{ isPending: true, expected: PostSkeleton }, { isPending: false, expected: "EmptyState" }, { isPending: false, error: new Error("Offline"), expected: undefined }]) {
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
test("an empty backend feed displays the empty state and no sample posts", () => {
  jest.mocked(useSocialFeed).mockReturnValue({ data: { pages: [{ items: [] }] } } as any);
  const list = elements(FeedScreen()).find(n => n.type === "FlatList");
  expect(list.props.data).toEqual([]);
  expect(list.props.ListEmptyComponent.props.title).toBe("Chưa có hoạt động");
});
test("the new-activity button keeps the first page baseline when older pages load", () => {
  const refetch = jest.fn();
  jest.mocked(useSocialFeed).mockReturnValue({ refetch, data: { pages: [{ items: [], checkedAt: 1000 }, { items: [], checkedAt: 2000 }] } } as any);
  jest.mocked(useNewFeedCount).mockReturnValue({ data: { new_count: 3 } } as any);
  const badge = elements(FeedScreen()).find(n => n.props?.since != null);
  const button = badge.type(badge.props);
  expect(useNewFeedCount).toHaveBeenCalledWith(1000);
  expect(button.props.accessibilityLabel).toBe("Xem 3 hoạt động mới");
  button.props.onPress();
  expect(refetch).toHaveBeenCalledTimes(1); expect(mockScrollTop).toHaveBeenCalled();
  jest.mocked(useNewFeedCount).mockReturnValue({ data: { new_count: 0 } } as any);
  expect(badge.type(badge.props)).toBeNull();
});
test("a denied feed refresh clears visible cached rows", () => {
  jest.mocked(useSocialFeed).mockReturnValue({ data: { pages: [{ items: [{ feed_id: 42 }] }] }, error: { status: 403 } } as any);
  expect(elements(FeedScreen()).find(n => n.type === "FlatList").props.data).toEqual([]);
});
test.each([7, 99])("ellipsis menu only reveals permitted actions for author %s", userId => {
  const props = { post: { post_id: 11, author: { user_id: userId } }, postId: 11 };
  const initial = elements(renderPost(props)); expect(initial.some(n => n.type === "SocialSheet")).toBe(false);
  initial.find(n => n.type === "PostBody").props.onMenu();
  const nodes = elements(renderPost(props));
  expect(nodes.some(n => n.props?.accessibilityLabel === "Sửa bài viết")).toBe(userId === 7);
  expect(nodes.some(n => n.props?.accessibilityLabel === "Xóa bài viết")).toBe(userId === 7);
  expect(nodes.some(n => n.props?.accessibilityLabel === "Báo cáo bài viết")).toBe(userId !== 7);
  expect(router.push).not.toHaveBeenCalled();
});
test("eligible lecturer opens the note form from ellipsis without a route or mutation", () => {
  const props = { post: { post_id: 11, post_type: "QUESTION_APPROVED_NOTIFICATION" as const, can_edit_lecturer_note: true, author: { user_id: 99 } }, postId: 11 };
  jest.mocked(useAuthStore).mockImplementation(((selector: any) => selector({ user: { userId: 7, role: "LECTURER" } })) as any);
  try {
    elements(renderPost(props)).find(node => node.type === "PostBody").props.onMenu();
    elements(renderPost(props)).find(node => node.props?.accessibilityLabel === "Ghi chú giảng viên").props.onPress();
    expect(elements(renderPost(props)).find(node => node.type === "SocialSheet").props.title).toBe("Ghi chú giảng viên");
    expect(router.push).not.toHaveBeenCalled(); expect(jest.mocked(useSocialWrite)().mutate).not.toHaveBeenCalled();
  } finally { jest.mocked(useAuthStore).mockImplementation((() => 7) as any); }
});

test("reaction tap toggles current server reaction without a route or optimistic data", () => {
  const mutate = jest.fn(); jest.mocked(useSocialWrite).mockReturnValue({ mutate } as any);
  const post = { post_id: 11, my_reaction: "LOVE" as const, react_count: 8 }; const props = { post, postId: 11 };
  const body = elements(renderPost(props)).find(n => n.type === "PostBody"); expect(body.props.reactionLabel).toBe("Yêu thích"); body.props.onReaction(); body.props.onReaction();
  expect(mutate).toHaveBeenCalledTimes(1); expect(mutate).toHaveBeenCalledWith({ owner: "scope", action: { kind: "reaction", target: { type: "POST", id: 11 }, reaction: "LOVE" } }, expect.any(Object));
  expect(post).toEqual({ post_id: 11, my_reaction: "LOVE", react_count: 8 }); expect(router.push).not.toHaveBeenCalled();
});

test("reaction chooser provides all three backend reaction types inline", () => {
  const mutate = jest.fn(); jest.mocked(useSocialWrite).mockReturnValue({ mutate } as any);
  elements(renderPost()).find(n => n.type === "PostBody").props.onChooseReaction();
  const nodes = elements(renderPost()); const choices = nodes.filter(n => ["Thích", "Yêu thích", "Wow"].includes(n.props?.accessibilityLabel)); expect(choices).toHaveLength(3);
  choices.find(n => n.props.accessibilityLabel === "Wow").props.onPress(); expect(mutate).toHaveBeenCalledWith({ owner: "scope", action: { kind: "reaction", target: { type: "POST", id: 11 }, reaction: "WOW" } }, expect.any(Object)); expect(router.push).not.toHaveBeenCalled();
});

test("holding only opens the popup and the confirmed reaction becomes its own icon", () => {
  const mutate = jest.fn(); jest.mocked(useSocialWrite).mockReturnValue({ mutate } as any);
  elements(renderPost()).find(n => n.type === "PostBody").props.onChooseReaction(); expect(mutate).not.toHaveBeenCalled();
  const picker = elements(renderPost()).find(n => n.type === "PostBody").props.reactionPicker;
  expect(elements(picker).filter(n => n.type === ReactionBadge).map(n => n.props.value)).toEqual(["LIKE", "LOVE", "WOW"]);
  elements(picker).find(n => n.props?.accessibilityLabel === "Wow").props.onPress();
  expect(mutate).toHaveBeenCalledWith({ owner: "scope", action: { kind: "reaction", target: { type: "POST", id: 11 }, reaction: "WOW" } }, expect.any(Object));
  const confirmed = elements(renderPost({ post: { my_reaction: "WOW" }, postId: 11 })).find(n => n.type === "PostBody"); expect(confirmed.props.reactionIcon).toBe("wow"); expect(confirmed.props.reactionLabel).toBe("Wow");
});

test("touching outside the picker closes it without a mutation", () => {
  elements(renderPost()).find(n => n.type === "PostBody").props.onChooseReaction();
  elements(renderPost()).find(n => n.type === "PostBody").props.onDismissReactions();
  expect(elements(renderPost()).find(n => n.type === "PostBody").props.reactionPicker).toBeUndefined();
  expect(jest.mocked(useSocialWrite).mock.results[0]!.value.mutate).not.toHaveBeenCalled();
});

test("comments open a panel over the same post and closing never routes away", () => {
  elements(renderPost()).find(n => n.type === "PostBody").props.onComments();
  const nodes = elements(renderPost()); const sheet = nodes.find(n => n.type === "SocialSheet"); expect(sheet.props.title).toBe("Bình luận"); expect(nodes.find(n => n.type === "CommentsPanel").props).toMatchObject({ owner: "scope", target: { type: "POST", id: 11 } });
  sheet.props.onClose(); expect(elements(renderPost()).some(n => n.type === "SocialSheet")).toBe(false); expect(router.push).not.toHaveBeenCalled();
});

test("report opens inside the same sheet without a report-route push", () => {
  const props = { post: { author: { user_id: 99 } }, postId: 11 };
  elements(renderPost(props)).find(n => n.type === "PostBody").props.onMenu(); elements(renderPost(props)).find(n => n.props?.accessibilityLabel === "Báo cáo bài viết").props.onPress();
  const nodes = elements(renderPost(props)); expect(nodes.find(n => n.type === "ReportForm").props).toMatchObject({ owner: "scope", postId: 11, embedded: true }); expect(router.push).not.toHaveBeenCalled();
});

test("edit opens the existing composer with the real post ID from the menu", () => {
  elements(renderPost()).find(n => n.type === "PostBody").props.onMenu(); elements(renderPost()).find(n => n.props?.accessibilityLabel === "Sửa bài viết").props.onPress(); expect(router.push).toHaveBeenCalledWith({ pathname: "/social/compose", params: { postId: "11" } });
});

test("post delete requires confirmation, then waits out the undo window before the request", async () => {
  const mutate = jest.fn(), mutateAsync = jest.fn(async () => ({})), onDeleted = jest.fn(); jest.mocked(useSocialWrite).mockReturnValue({ mutate, mutateAsync } as any);
  const props = { post: { author: { user_id: 7 } }, postId: 11, onDeleted };
  elements(renderPost(props)).find(n => n.type === "PostBody").props.onMenu(); elements(renderPost(props)).find(n => n.props?.accessibilityLabel === "Xóa bài viết").props.onPress();
  expect(scheduleUndoable).not.toHaveBeenCalled();
  const actions = jest.mocked(Alert.alert).mock.calls[0]![2]!; actions.find(a => a.text === "Xóa")!.onPress!(); expect(router.replace).not.toHaveBeenCalled();
  const undoable = jest.mocked(scheduleUndoable).mock.calls[0]![0];
  expect(undoable).toMatchObject({ key: "post:11", label: "Đã xóa bài viết" }); expect(mutateAsync).not.toHaveBeenCalled(); expect(onDeleted).toHaveBeenCalledTimes(1);
  await expect(undoable.commit()).resolves.toBe(true);
  expect(mutateAsync).toHaveBeenCalledWith({ owner: "scope", action: { kind: "deletePost", postId: 11 } }); expect(mutate).not.toHaveBeenCalled();
});

test("post detail uses the same card and has no separate edit/delete/report buttons", () => {
  jest.mocked(usePost).mockReturnValue({ data: { post_id: 11, author: { user_id: 7 } } } as any);
  const nodes = elements(PostScreen()); expect(nodes.find(n => n.type === PostCard).props.detail).toBe(true); expect(nodes.some(n => ["Sửa bài viết", "Xóa bài viết", "Báo cáo bài viết"].includes(n.props?.title))).toBe(false);
});

test("account changes hide an old comment sheet and reject callbacks captured by the old session", () => {
  const mutate = jest.fn(); jest.mocked(useSocialWrite).mockReturnValue({ mutate } as any);
  const body = elements(renderPost()).find(n => n.type === "PostBody"); body.props.onComments();
  jest.mocked(useSocialOwner).mockReturnValue("new-scope"); jest.mocked(questionBankScope).mockReturnValue("new-scope");
  expect(elements(renderPost()).some(n => n.type === "SocialSheet")).toBe(false); body.props.onReaction(); expect(mutate).not.toHaveBeenCalled();
});

test("a sheet does not cover a profile or another route once the feed loses focus", () => {
  elements(renderPost()).find(n => n.type === "PostBody").props.onComments(); jest.mocked(useIsFocused).mockReturnValue(false);
  expect(elements(renderPost()).some(n => n.type === "SocialSheet")).toBe(false);
});

test("a late delete result does not redirect after the user has left that route", async () => {
  const mutateAsync = jest.fn(async () => ({})), onDeleted = jest.fn(); jest.mocked(useSocialWrite).mockReturnValue({ mutate: jest.fn(), mutateAsync } as any);
  const props = { post: { author: { user_id: 7 } }, postId: 11, onDeleted };
  elements(renderPost(props)).find(n => n.type === "PostBody").props.onMenu(); elements(renderPost(props)).find(n => n.props?.accessibilityLabel === "Xóa bài viết").props.onPress();
  jest.mocked(Alert.alert).mock.calls[0]![2]!.find(a => a.text === "Xóa")!.onPress!(); expect(onDeleted).toHaveBeenCalledTimes(1);
  jest.mocked(useIsFocused).mockReturnValue(false); renderPost(props); await jest.mocked(scheduleUndoable).mock.calls[0]![0].commit();
  expect(onDeleted).toHaveBeenCalledTimes(1); expect(router.replace).not.toHaveBeenCalled();
});

jest.mock("../src/features/social/CommentsPanel", () => ({ CommentsPanel: "CommentsPanel" }));
jest.mock("../src/features/social/ReportScreen", () => ({ ReportForm: "ReportForm" }));
jest.mock("../src/features/social/report", () => ({ reportPost: jest.fn() }));
jest.mock("../src/features/social/SocialSheet", () => ({ SocialSheet: "SocialSheet" }));
jest.mock("@/features/discovery/NotificationsScreen", () => ({ NotificationEntry: "NotificationEntry" }));
jest.mock("../src/features/social/FeedHeader", () => ({ FeedHeader: "FeedHeader", FeedTopBar: "FeedTopBar" }));
jest.mock("@/components/CollapsingHeader", () => ({ CollapsingList: "FlatList", CollapsingHeader: "CollapsingHeader", useCollapsingHeader: () => ({ onScroll: jest.fn(), height: 0, translateY: 0, onHeaderLayout: jest.fn() }), FollowHeader: "FollowHeader" }));
const mockScrollTop = jest.fn();
jest.mock("@/components/BackToTop", () => ({ BackToTopButton: "BackToTopButton", useBackToTop: () => ({ ref: { current: null }, onScroll: jest.fn(), show: false, scrollTop: mockScrollTop }) }));
jest.mock("react", () => {
  const cells: any[] = []; let cursor = 0;
  function cell(initial: any) { const i = cursor++; if (!(i in cells)) cells[i] = typeof initial === "function" ? initial() : initial; return i; }
  return { ...jest.requireActual("react"), useEffect: jest.fn(), useMemo: (make: () => unknown) => make(), useCallback: (fn: unknown) => fn, begin: () => { cursor = 0; }, resetState: () => { cells.length = 0; cursor = 0; },
    useState: (initial: any) => { const i = cell(initial); return [cells[i], (value: any) => { cells[i] = typeof value === "function" ? value(cells[i]) : value; }]; },
    useRef: (initial: any) => { const i = cell({ current: initial }); return cells[i]; } };
});

test("report retains the draft offline and permits retry after an unsent report", async () => {
  const { ReportForm } = jest.requireActual<typeof import("../src/features/social/ReportScreen")>("../src/features/social/ReportScreen");
  const render = () => { reactState.begin(); return elements(ReportForm({ owner: "scope", postId: 11 })); };
  const button = (title: string) => render().find(node => node.props?.title === title).props;
  const field = () => render().find(node => node.type === "AppTextInput").props;
  jest.mocked(useNetworkStore).mockReturnValue(false);
  button("Quấy rối").onPress();
  field().onChangeText("Nội dung báo cáo");
  expect(button("Gửi báo cáo").disabled).toBe(true);
  button("Gửi báo cáo").onPress();
  expect(reportPost).not.toHaveBeenCalled();
  jest.mocked(useNetworkStore).mockReturnValue(true);
  jest.mocked(reportPost).mockRejectedValueOnce(new ApiError("NETWORK", "Offline", 0)).mockResolvedValueOnce({ report_id: 3 });
  button("Gửi báo cáo").onPress();
  await Promise.resolve();
  expect(button("Thử gửi lại").disabled).toBe(false);
  expect(field().value).toBe("Nội dung báo cáo");
  button("Thử gửi lại").onPress();
  await Promise.resolve();
  expect(reportPost).toHaveBeenLastCalledWith("scope", { target_type: "POST", target_id: 11, violation_type: "HARASSMENT", description: "Nội dung báo cáo" }, undefined);
  expect(button("Gửi báo cáo").disabled).toBe(true);
});

test.each(["SESSION", "QUESTION"] as const)("the shared %s controls tap, choose and display server counts", type => {
  const target = { type, id: 11 };
  const mutate = jest.fn();
  jest.mocked(useSocialWrite).mockReturnValue({ mutate, isPending: false } as any);
  const render = () => { reactState.begin(); return elements(TargetReactions({ target, initial: { total_count: 5 } })); };
  render().find(node => node.props?.title === "Thích").props.onPress();
  expect(mutate.mock.calls[0]![0]).toEqual({ owner: "scope", action: { kind: "reaction", target, reaction: "LIKE" } });
  mutate.mock.calls[0]![1].onSettled();
  jest.mocked(useReactionState).mockReturnValue({ my_reaction: "LIKE", total_count: 6, reaction_counts: { LIKE: 3, LOVE: 2, WOW: 1 } });
  const selected = render();
  expect(selected.find(node => node.props?.title === "Thích").props.selected).toBe(true);
  const totals = selected.find(node => node.type === ReactionTotals);
  expect(elements(ReactionTotals(totals.props)).map(node => node.props?.accessibilityLabel)).toEqual(expect.arrayContaining(["6 cảm xúc", "3 lượt Thích", "2 lượt Yêu thích", "1 lượt Wow"]));
  selected.find(node => node.props?.title === "Thích").props.onLongPress();
  render().find(node => node.props?.accessibilityLabel === "Wow").props.onPress();
  expect(mutate.mock.calls[1]![0].action.reaction).toBe("WOW");
  mutate.mock.calls[1]![1].onSettled();
  jest.mocked(useReactionState).mockReturnValue({ my_reaction: "WOW", total_count: 6 });
  render().find(node => node.props?.title === "Wow").props.onPress();
  expect(mutate.mock.calls[2]![0].action.reaction).toBe("WOW");
  jest.mocked(useReactionState).mockReturnValue(undefined);
});

test("a failed feed refresh retains posts already loaded from the backend", () => {
  const backendRow = { feed_id: 55, target_type: "POST", target_id: 11, action_type: "CREATED_POST" };
  jest.mocked(useSocialFeed).mockReturnValue({
    data: { pages: [{ items: [backendRow] }] }, error: new Error("Máy chủ tạm thời gián đoạn"),
  } as any);
  const list = elements(FeedScreen()).find(n => n.type === "FlatList");
  expect(list.props.data).toEqual([backendRow]);
  expect(elements(list.props.ListHeaderComponent).some(n => n.type === "ErrorState")).toBe(true);
});
test("compact reactions are a single icon with its count, no boxed button or second reaction icon", () => {
  const target = { type: "QUESTION" as const, id: 11 };
  const mutate = jest.fn();
  jest.mocked(useSocialWrite).mockReturnValue({ mutate, isPending: false } as any);
  jest.mocked(useReactionState).mockReturnValue({ my_reaction: null, total_count: 3 });
  reactState.begin();
  const nodes = elements(TargetReactions({ target, initial: { total_count: 3 }, compact: true }));
  expect(nodes.some(node => node.type === ReactionTotals)).toBe(false);
  expect(nodes.some(node => node.type === "AppButton")).toBe(false);
  const like = nodes.find(node => typeof node.props?.accessibilityLabel === "string" && node.props.accessibilityLabel.startsWith("Cảm xúc"));
  expect(like.props.accessibilityLabel).toContain("3 lượt");
  like.props.onPress();
  expect(mutate.mock.calls[0]![0].action.reaction).toBe("LIKE");
});
