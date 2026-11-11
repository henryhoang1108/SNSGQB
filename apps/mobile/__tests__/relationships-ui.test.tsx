jest.mock("react-native", () => ({ FlatList: "FlatList", RefreshControl: "RefreshControl", Text: "Text", View: "View", Image: "Image", Pressable: "Pressable", Alert: { alert: jest.fn() } }));
jest.mock("react-native-safe-area-context", () => ({ SafeAreaView: "SafeAreaView" }));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), replace: jest.fn(), setParams: jest.fn() }, Redirect: "Redirect", useLocalSearchParams: jest.fn(() => ({ userId: "2", kind: "received" })) }));
jest.mock("@/components/ui", () => ({ AppButton: "AppButton", AppCard: "AppCard", Avatar: "Avatar", EmptyState: "EmptyState", ErrorState: "ErrorState", Feedback: "Feedback", LoadingState: "LoadingState", ScreenContainer: "ScreenContainer" }));
jest.mock("@/components/AnimatedPopover", () => ({ AnimatedPopover: "AnimatedPopover" }));
jest.mock("@/features/social/PostImageGallery", () => ({ PostImageGallery: "PostImageGallery" }));
jest.mock("@/theme/useAppTheme", () => ({ useAppTheme: () => ({ colors: {}, typography: {} }) }));
jest.mock("@/demo", () => ({ DEMO_MODE: false }));
jest.mock("@/store/auth.store", () => ({ useAuthStore: jest.fn(() => ({ userId: 1, role: "STUDENT" })) }));
jest.mock("../src/features/questionbank/selection.store", () => ({ questionBankScope: () => "scope" }));
jest.mock("../src/features/relationships/queries", () => ({ useRelationOwner: jest.fn(() => "scope"), usePublicUser: jest.fn(), useRelationList: jest.fn(), useRelationMutation: jest.fn() }));
jest.mock("../src/features/relationships/service", () => ({ relationshipError: (error: Error) => error.message }));
jest.mock("../src/features/chat/DirectChatButton", () => ({ DirectChatButton: "DirectChatButton" }));
import { Alert } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { usePublicUser, useRelationList, useRelationMutation, useRelationOwner } from "../src/features/relationships/queries";
import { RelationshipButtons } from "../src/features/relationships/components";
import PublicProfileScreen from "../src/features/relationships/PublicProfileScreen";
import RelationshipListsScreen from "../src/features/relationships/RelationshipListsScreen";
import { AuthorLine, PostBody, SocialPostText } from "../src/features/social/components";
import { illustrativePosts } from "../src/features/social/illustrations";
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
test("illustrative social cards never enable actions or use backend identities", () => {
  const onReaction = jest.fn(), onComments = jest.fn();
  const post = illustrativePosts[0]!;
  expect(post.post_id).toBeUndefined(); expect(post.author?.user_id).toBeUndefined();
  const actions = elements(PostBody({ post, preview: true, onReaction, onComments })).filter(n => n.type === "AppButton");
  expect(actions).toHaveLength(2);
  actions.forEach(action => { expect(action.props.disabled).toBe(true); action.props.onPress(); });
  expect(onReaction).not.toHaveBeenCalled(); expect(onComments).not.toHaveBeenCalled();
});
test("live social card actions invoke inline reaction and comment handlers", () => {
  const onReaction = jest.fn(), onComments = jest.fn();
  const actions = elements(PostBody({ post: { post_id: 10, visibility: "FRIENDS" }, onReaction, onComments })).filter(n => n.type === "AppButton");
  actions.find(n => n.props.title === "Thích").props.onPress();
  actions.find(n => n.props.title === "Bình luận").props.onPress();
  expect(onReaction).toHaveBeenCalledTimes(1); expect(onComments).toHaveBeenCalledTimes(1);
});

test("common post controls hide captions but retain accessible action labels and real counts", () => {
  const nodes = elements(PostBody({ post: { react_count: 7, comment_count: 9, my_reaction: "LOVE" }, reactionLabel: "Yêu thích", reactionSymbol: "❤️", onReaction: jest.fn(), onComments: jest.fn() }));
  const buttons = nodes.filter(n => n.type === "AppButton"); expect(buttons.every(n => n.props.iconOnly)).toBe(true); expect(buttons.find(n => n.props.title === "Yêu thích").props.symbol).toBe("❤️");
  const visible = text(PostBody({ post: { react_count: 7, comment_count: 9 }, onReaction: jest.fn(), onComments: jest.fn() })); expect(visible).toContain("7"); expect(visible).toContain("9"); expect(visible).not.toContain("cảm xúc"); expect(visible).not.toContain("bình luận");
});

test("holding the reaction icon opens selection without invoking the tap action", () => {
  const react = jest.fn(), choose = jest.fn();
  const button = elements(PostBody({ post: {}, onReaction: react, onChooseReaction: choose })).find(n => n.type === "AppButton" && n.props.title === "Thích");
  button.props.onLongPress(); expect(choose).toHaveBeenCalledTimes(1); expect(react).not.toHaveBeenCalled(); expect(button.props.iconOnly).toBe(true);
});

test("author line formats timestamps and does not leak raw ISO/invalid dates into the UI", () => {
  const valid = text(AuthorLine({ author: { full_name: "Author" }, date: "2026-11-11T18:30:00" })); expect(valid).toContain("11/11/2026 · 18:30"); expect(valid).not.toContain("T18:30:00");
  expect(text(AuthorLine({ author: { full_name: "Author" }, date: "invalid-server-date" }))).not.toContain("invalid-server-date");
});

test("composer preview shows full content and never navigates through its author", () => {
  const nodes = elements(PostBody({ post: { author: { user_id: 7, full_name: "Author" }, content: "Long draft" }, preview: true, collapse: false }));
  expect(nodes.find(node => node.type === SocialPostText).props.collapse).toBe(false);
  const author = nodes.find(node => node.type === AuthorLine); const line = AuthorLine(author.props);
  expect(line.props.disabled).toBe(true); line.props.onPress(); expect(router.push).not.toHaveBeenCalled();
});
beforeEach(() => { jest.clearAllMocks(); jest.mocked(useRelationOwner).mockReturnValue("scope"); jest.mocked(useRelationList).mockReturnValue({ data: { pages: [] }, hasNextPage: false } as any); jest.mocked(useLocalSearchParams).mockReturnValue({ userId: "2", kind: "received" } as any); });
test("profile displays outgoing/incoming follow directions correctly and never email/DOB", () => {
  jest.mocked(usePublicUser).mockReturnValue({ data: { user_id: 2, full_name: "User", role: "STUDENT", email: "private@example.invalid", date_of_birth: "2000-01-01", relationships: { is_friend: false, is_followed: false, is_following: true, friend_request_status: "PENDING" } } } as any);
  const result = PublicProfileScreen(); const content = text(result);
  expect(content).toContain("Bạn theo dõi người này: Không"); expect(content).toContain("Người này theo dõi bạn: Có"); expect(content).not.toContain("private@example.invalid"); expect(content).not.toContain("2000-01-01");
  const buttons = elements(result).find(n => n.type === RelationshipButtons); expect(buttons.props.actions).toEqual(["follow", "block"]);
  expect(elements(result).some(n => n.type === "Feedback" && n.props.message.includes("không chỉ ra chiều gửi"))).toBe(true);
});
test("self profile redirects to existing personal Profile", () => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ userId: "1" } as any); jest.mocked(usePublicUser).mockReturnValue({} as any);
  expect(PublicProfileScreen().props.href).toBe("/(tabs)/profile");
});

test("profile controls have distinct sibling keys and reset identity for another user or session", () => {
  for (const blocked of [false, true]) {
    let previousKeys: string[] | undefined;
    for (const [owner, userId] of [["scope", 2], ["scope", 3], ["another-session", 3]] as const) {
      jest.mocked(useRelationOwner).mockReturnValue(owner);
      jest.mocked(useLocalSearchParams).mockReturnValue({ userId: String(userId) } as any);
      jest.mocked(usePublicUser).mockReturnValue({ data: { user_id: userId, role: "STUDENT", relationships: { is_friend: false, is_followed: false, friend_request_status: "NONE" } } } as any);
      jest.mocked(useRelationList).mockReturnValue({ data: { pages: [{ kind: "blocked", data: { items: blocked ? [{ user_id: userId }] : [] } }] }, hasNextPage: false } as any);
      const controls = elements(PublicProfileScreen()).filter(node => node.type === RelationshipButtons || node.type === "DirectChatButton");
      expect(controls).toHaveLength(blocked ? 1 : 2);
      const keys = controls.map(node => node.key);
      expect(keys.every(key => key != null)).toBe(true);
      expect(new Set(keys).size).toBe(keys.length);
      if (previousKeys) keys.forEach((key, index) => expect(key).not.toBe(previousKeys![index]));
      previousKeys = keys;
    }
  }
});
test("known membership from backend block list allows only unblock, without guessing from profile403", () => {
  jest.mocked(usePublicUser).mockReturnValue({ data: { user_id: 2, role: "STUDENT", relationships: { is_friend: false, is_followed: false, friend_request_status: "NONE" } } } as any);
  jest.mocked(useRelationList).mockReturnValue({ data: { pages: [{ kind: "blocked", data: { items: [{ user_id: 2 }] } }] } } as any);
  const node = elements(PublicProfileScreen()).find(n => n.type === RelationshipButtons); expect(node.props.actions).toEqual(["unblock"]);
});
test("relationship list handles loading/empty/error with retry and pull-to-refresh", () => {
  for (const state of [{ isPending: true, expected: "LoadingState" }, { isPending: false, expected: "EmptyState" }, { isPending: false, error: new Error("Offline"), expected: undefined }]) {
    const refetch = jest.fn(); jest.mocked(useRelationList).mockReturnValue({ ...state, refetch, data: { pages: [] } } as any);
    const list = elements(RelationshipListsScreen()).find(n => n.type === "FlatList"); expect(list.props.ListEmptyComponent?.type).toBe(state.expected);
    list.props.refreshControl.props.onRefresh(); expect(refetch).toHaveBeenCalledTimes(1);
    if (state.error) { elements(list.props.ListHeaderComponent).find(n => n.type === "ErrorState").props.onRetry(); expect(refetch).toHaveBeenCalledTimes(2); }
  }
});
test("accept/decline/cancel actions carry peer user ID, not invented friendship IDs", () => {
  const mutate = jest.fn(); jest.mocked(useRelationMutation).mockReturnValue({ mutate } as any);
  const nodes = elements(RelationshipButtons({ owner: "scope", userId: 42, actions: ["accept", "decline", "cancel"] }));
  for (const title of ["Chấp nhận", "Từ chối", "Rút lời mời"]) nodes.find(n => n.props?.title === title).props.onPress();
  expect(mutate.mock.calls.map(call => call[0])).toEqual(["accept", "decline", "cancel"].map(action => ({ owner: "scope", userId: 42, action })));
});
test.each(["block", "unfriend"] as const)("%s requires confirmation and never optimistically changes state", action => {
  const mutate = jest.fn(); jest.mocked(useRelationMutation).mockReturnValue({ mutate } as any);
  const button = elements(RelationshipButtons({ owner: "scope", userId: 42, actions: [action] })).find(n => n.type === "AppButton");
  button.props.onPress(); expect(mutate).not.toHaveBeenCalled(); const buttons = jest.mocked(Alert.alert).mock.calls[0]![2]!;
  buttons.find(b => b.text === "Xác nhận")!.onPress!(); expect(mutate).toHaveBeenCalledWith({ owner: "scope", userId: 42, action });
});
test("pending mutation disables all relationship controls and errors do not show success", () => {
  jest.mocked(useRelationMutation).mockReturnValue({ isPending: true, variables: { owner: "scope", action: "follow" }, error: new Error("Denied") } as any);
  const nodes = elements(RelationshipButtons({ owner: "scope", userId: 2, actions: ["follow", "block"] }));
  expect(nodes.filter(n => n.type === "AppButton").every(n => n.props.disabled)).toBe(true); expect(nodes.some(n => n.props?.tone === "success")).toBe(false);
});
test("post/comment author navigation uses backend user ID and missing ID is disabled", () => {
  const author = AuthorLine({ author: { user_id: 42, full_name: "User" }, date: "2026-11-10" });
  author.props.onPress(); expect(router.push).toHaveBeenCalledWith({ pathname: "/social/user", params: { userId: "42" } });
  expect(AuthorLine({ author: null }).props.disabled).toBe(true);
});
jest.mock("../src/features/relationships/block-state", () => ({ useBlockState: () => false }));
jest.mock("react", () => ({ ...jest.requireActual("react"), useEffect: jest.fn() }));
jest.mock("@/components/design", () => ({ Icon: "Icon" }));
