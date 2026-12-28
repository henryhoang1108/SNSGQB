jest.mock("../src/components/BackToTop", () => ({ useBackToTop: () => ({ ref: { current: null }, onScroll: jest.fn(), show: false, scrollTop: jest.fn() }), BackToTopButton: "BackToTopButton" }));
jest.mock("react-native", () => ({ FlatList: "FlatList", RefreshControl: "RefreshControl", ScrollView: "ScrollView", Text: "Text", View: "View", Image: "Image", Pressable: "Pressable", Alert: { alert: jest.fn() } }));
jest.mock("../src/features/social/PostVideo", () => ({ PostVideo: "PostVideo" }));
jest.mock("react-native-safe-area-context", () => ({ SafeAreaView: "SafeAreaView" }));
jest.mock("expo-router", () => ({ useScrollToTop: jest.fn(), router: { push: jest.fn(), replace: jest.fn(), setParams: jest.fn() }, Stack: { Screen: "StackScreen" }, Redirect: "Redirect", useIsFocused: jest.fn(() => true), useLocalSearchParams: jest.fn(() => ({ userId: "2", kind: "received" })) }));
jest.mock("../src/features/social/SocialSheet", () => ({ SocialSheet: "SocialSheet" }));
jest.mock("../src/features/social/PostCollectionsScreen", () => ({ PostList: "PostList" }));
jest.mock("@/components/ui", () => ({ AppButton: "AppButton", AppCard: "AppCard", Avatar: "Avatar", EmptyState: "EmptyState", ErrorState: "ErrorState", Feedback: "Feedback", LoadingState: "LoadingState", ScreenContainer: "ScreenContainer" }));
jest.mock("@/components/AnimatedPopover", () => ({ AnimatedPopover: "AnimatedPopover" }));
jest.mock("@/features/social/PostImageGallery", () => ({ PostImageGallery: "PostImageGallery" }));
jest.mock("@/theme/useAppTheme", () => ({ useAppTheme: () => ({ colors: {}, typography: {} }) }));
jest.mock("@/store/auth.store", () => ({ useAuthStore: jest.fn(() => ({ userId: 1, role: "STUDENT" })) }));
jest.mock("@/store/network.store", () => ({ useNetworkStore: (selector: any) => selector({ online: true }) }));
jest.mock("../src/features/questionbank/selection.store", () => ({ questionBankScope: () => "scope" }));
jest.mock("../src/features/relationships/queries", () => ({ useRelationOwner: jest.fn(() => "scope"), usePublicUser: jest.fn(), useRelationList: jest.fn(), useRelationMutation: jest.fn() }));
jest.mock("../src/features/relationships/service", () => ({ relationshipError: (error: Error) => error.message }));
jest.mock("../src/features/chat/DirectChatButton", () => ({ DirectChatButton: "DirectChatButton" }));
jest.mock("@/features/badges/components", () => ({ BadgePreview: "BadgePreview" }));
import { ReactionTotals } from "../src/features/social/ReactionPicker";
import { Alert } from "react-native";
import { router, useIsFocused, useLocalSearchParams } from "expo-router";
import { usePublicUser, useRelationList, useRelationMutation, useRelationOwner } from "../src/features/relationships/queries";
import { PersonCard, RelationshipButtons } from "../src/features/relationships/components";
import PublicProfileScreen from "../src/features/relationships/PublicProfileScreen";
import { useBlockState } from "../src/features/relationships/block-state";
import RelationshipListsScreen from "../src/features/relationships/RelationshipListsScreen";
import { AuthorLine, PostBody, SocialPostText } from "../src/features/social/components";
import { illustrativePosts } from "./fixtures/illustrations";
const profileHooks = jest.requireMock<{ begin: () => void; reset: () => void }>("react");
function renderRelationships() { profileHooks.begin(); return RelationshipListsScreen(); }
function renderProfile() {
  profileHooks.begin(); const screen = PublicProfileScreen();
  return (screen.type as unknown) === "PostList" ? { ...screen, props: { ...screen.props, children: [screen.props.profileHeader, screen.props.children] } } : screen;
}
function elements(node: any): any[] {
  if (node == null || typeof node !== "object") return [];
  if (Array.isArray(node)) return node.flatMap(elements);
  return [node, ...elements(node.type === ReactionTotals ? ReactionTotals(node.props) : node.props?.children)];
}
function text(node: any): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node !== "object") return String(node);
  if (Array.isArray(node)) return node.map(text).join("");
  return text(node.type === ReactionTotals ? ReactionTotals(node.props) : node.props?.children);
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

test("post actions are labelled like common social apps and show real counts", () => {
  const nodes = elements(PostBody({ post: { react_count: 7, comment_count: 9, my_reaction: "LOVE" }, reactionLabel: "Yêu thích", reactionIcon: "heartFill", reactionTint: "#A43E3E", onReaction: jest.fn(), onComments: jest.fn() }));
  const buttons = nodes.filter(n => n.type === "AppButton"); expect(buttons.some(n => n.props.iconOnly)).toBe(false);
  const love = buttons.find(n => n.props.title === "Yêu thích"); expect(love.props.icon).toBe("heartFill"); expect(love.props.tint).toBe("#A43E3E"); expect(love.props.selected).toBe(true);
  expect(buttons.map(n => n.props.title)).toContain("Bình luận");
  const visible = text(PostBody({ post: { react_count: 7, comment_count: 9 }, onReaction: jest.fn(), onComments: jest.fn() })); expect(visible).toContain("7"); expect(visible).toContain("9 bình luận");
  // Nothing to summarise when a post has no reactions or comments yet.
  expect(text(PostBody({ post: { react_count: 0, comment_count: 0 }, onReaction: jest.fn(), onComments: jest.fn() }))).not.toContain("bình luận");
});

test("holding the reaction icon opens selection without invoking the tap action", () => {
  const react = jest.fn(), choose = jest.fn();
  const button = elements(PostBody({ post: {}, onReaction: react, onChooseReaction: choose })).find(n => n.type === "AppButton" && n.props.title === "Thích");
  button.props.onLongPress(); expect(choose).toHaveBeenCalledTimes(1); expect(react).not.toHaveBeenCalled();
});

test("author line formats timestamps and does not leak raw ISO/invalid dates into the UI", () => {
  jest.useFakeTimers({ now: new Date("2026-12-11T12:00:00") });
  try {
    const old = AuthorLine({ author: { full_name: "Author" }, date: "2026-11-11T18:30:00" });
    expect(text(old)).toContain("11/11/2026"); expect(text(old)).not.toContain("T18:30:00");
    expect(old.props.accessibilityLabel).toContain("11/11/2026 · 18:30");
    expect(text(AuthorLine({ author: { full_name: "Author" }, date: "2026-12-11T09:00:00" }))).toContain("3 giờ");
  } finally { jest.useRealTimers(); }
  expect(text(AuthorLine({ author: { full_name: "Author" }, date: "invalid-server-date" }))).not.toContain("invalid-server-date");
});

test("composer preview shows full content and never navigates through its author", () => {
  const nodes = elements(PostBody({ post: { author: { user_id: 7, full_name: "Author" }, content: "Long draft" }, preview: true, collapse: false }));
  expect(nodes.find(node => node.type === SocialPostText).props.collapse).toBe(false);
  const author = nodes.find(node => node.type === AuthorLine); const line = AuthorLine(author.props);
  expect(line.props.disabled).toBe(true); line.props.onPress(); expect(router.push).not.toHaveBeenCalled();
});
beforeEach(() => { profileHooks.reset(); jest.clearAllMocks(); useBlockState.setState({ owner: null, blocked: {}, revision: 1 }); jest.mocked(useIsFocused).mockReturnValue(true); jest.mocked(useRelationOwner).mockReturnValue("scope"); jest.mocked(useRelationList).mockReturnValue({ data: { pages: [] }, hasNextPage: false } as any); jest.mocked(useLocalSearchParams).mockReturnValue({ userId: "2", kind: "received" } as any); });
test("profile displays outgoing/incoming follow directions correctly and never email/DOB", () => {
  jest.mocked(usePublicUser).mockReturnValue({ data: { user_id: 2, full_name: "User", role: "STUDENT", email: "private@example.invalid", date_of_birth: "2000-01-01", relationships: { is_friend: false, is_followed: false, is_following: true, friend_request_status: "PENDING" } } } as any);
  const result = renderProfile(); const content = text(result);
  expect(content).toContain("Theo dõi bạn"); expect(content).toContain("Sinh viên"); expect(content).not.toContain("STUDENT"); expect(content).not.toContain("private@example.invalid"); expect(content).not.toContain("2000-01-01");
  const buttons = elements(result).find(n => n.type === RelationshipButtons); expect(buttons.props.actions).toEqual(["follow"]);
  expect(elements(result).some(n => n.props?.title === "Lời mời đang chờ")).toBe(true);
  expect(content).not.toContain("DTO"); expect(content).not.toContain("PENDING"); expect(elements(result).some(n => n.type === "Feedback")).toBe(false);
});
test("self profile redirects to existing personal Profile", () => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ userId: "1" } as any); jest.mocked(usePublicUser).mockReturnValue({} as any);
  expect(renderProfile().props.href).toBe("/(tabs)/profile");
});

test("an old block-list page cannot hide a profile again after a newer unblock acknowledgement", () => {
  jest.mocked(usePublicUser).mockReturnValue({ data: { user_id: 2, full_name: "User", role: "STUDENT" } } as any);
  jest.mocked(useRelationList).mockReturnValue({ data: { pages: [{ kind: "blocked", blockRevision: 1, data: { items: [{ user_id: 2 }] } }] }, hasNextPage: false } as any);
  expect(text(renderProfile())).toContain("Bạn đã chặn tài khoản này");
  useBlockState.setState({ owner: "scope", blocked: {}, revision: 2 });
  const profile = renderProfile();
  expect(text(profile)).not.toContain("Bạn đã chặn tài khoản này");
  expect(profile.props.enabled).toBe(true);
  expect(elements(profile).find(node => node.type === "BadgePreview")?.props.userId).toBe(2);
  // A subsequent, authoritative block still hides the profile immediately.
  useBlockState.setState({ owner: "scope", blocked: { 2: true }, revision: 3 });
  const blockedProfile = renderProfile();
  expect(blockedProfile.props.enabled).toBe(false);
  expect(elements(blockedProfile).some(node => node.type === "BadgePreview")).toBe(false);
});

test("profile controls have distinct sibling keys and reset identity for another user or session", () => {
  for (const blocked of [false, true]) {
    let previousKeys: string[] | undefined;
    for (const [owner, userId] of [["scope", 2], ["scope", 3], ["another-session", 3]] as const) {
      jest.mocked(useRelationOwner).mockReturnValue(owner);
      jest.mocked(useLocalSearchParams).mockReturnValue({ userId: String(userId) } as any);
      jest.mocked(usePublicUser).mockReturnValue({ data: { user_id: userId, role: "STUDENT", relationships: { is_friend: false, is_followed: false, friend_request_status: "NONE" } } } as any);
      jest.mocked(useRelationList).mockReturnValue({ data: { pages: [{ kind: "blocked", blockRevision: 1, data: { items: blocked ? [{ user_id: userId }] : [] } }] }, hasNextPage: false } as any);
      const controls = elements(renderProfile()).filter(node => node.type === RelationshipButtons || node.type === "DirectChatButton");
      expect(controls).toHaveLength(blocked ? 1 : 3);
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
  jest.mocked(useRelationList).mockReturnValue({ data: { pages: [{ kind: "blocked", blockRevision: 1, data: { items: [{ user_id: 2 }] } }] } } as any);
  const node = elements(renderProfile()).find(n => n.type === RelationshipButtons); expect(node.props.actions).toEqual(["unblock"]);
});
test("profile keeps management controls in an ellipsis menu, not the main action rows", () => {
  jest.mocked(usePublicUser).mockReturnValue({ data: { user_id: 2, full_name: "User", role: "STUDENT", relationships: { is_friend: true, is_followed: true } } } as any);
  let nodes = elements(renderProfile());
  expect(nodes.some(node => node.type === "SocialSheet")).toBe(false);
  expect(nodes.filter(node => node.type === RelationshipButtons).flatMap(node => node.props.actions)).toEqual(["unfollow"]);
  expect(nodes.find(node => node.type === "DirectChatButton").props.compact).toBe(true);
  nodes.find(node => node.props?.title === "Tùy chọn hồ sơ").props.onPress(); nodes = elements(renderProfile());
  const menu = nodes.find(node => node.type === "SocialSheet"); expect(menu.props.compact).toBe(true);
  const actions = elements(menu).find(node => node.type === RelationshipButtons); expect(actions.props.appearance).toBe("menu"); expect(actions.props.actions).toEqual(["unfriend", "block"]);
  // Another person's menu never shows the viewer's own lists.
  for (const title of ["Lời mời đã nhận", "Lời mời đã gửi", "Danh sách đã chặn"]) expect(elements(menu).some(node => node.props?.title === title)).toBe(false);
});
test("pending invitation remains direction-neutral and opens real invitation lists", () => {
  jest.mocked(usePublicUser).mockReturnValue({ data: { user_id: 2, role: "STUDENT", relationships: { is_friend: false, friend_request_status: "PENDING" } } } as any);
  for (const [title, kind] of [["Lời mời đã nhận", "received"], ["Lời mời đã gửi", "sent"]]) {
    elements(renderProfile()).find(node => node.props?.title === "Lời mời đang chờ").props.onPress();
    const link = elements(renderProfile()).find(node => node.props?.title === title); link.props.onPress();
    expect(router.push).toHaveBeenLastCalledWith({ pathname: "/social/relationships", params: { kind } });
  }
  const visible = text(renderProfile()); expect(visible).not.toContain("PENDING"); expect(visible).not.toContain("DTO");
  expect(elements(renderProfile()).some(node => node.props?.title === "Đã gửi lời mời")).toBe(false);
});
test("real statistics stay compact and missing counts are not invented as zero", () => {
  jest.mocked(usePublicUser).mockReturnValue({ data: { user_id: 2, role: "STUDENT", full_name: "User", student_lecturer_code: "20230000", friends_count: 0, followers_count: 3, following_count: null } } as any);
  const nodes = elements(renderProfile()); expect(nodes.some(node => node.props?.accessibilityLabel === "0 Bạn bè")).toBe(true); expect(nodes.some(node => node.props?.accessibilityLabel === "3 Người theo dõi")).toBe(true);
  expect(nodes.some(node => node.props?.accessibilityLabel === "0 Đang theo dõi")).toBe(false); expect(text(renderProfile())).toContain("Mã sinh viên");
});

test("public profile displays direct-chat feedback below the action row and scopes it to the current target", () => {
  jest.mocked(usePublicUser).mockReturnValue({ data: { user_id: 2, full_name: "User", role: "STUDENT", relationships: { is_friend: false } } } as any);
  const direct = elements(renderProfile()).find(node => node.type === "DirectChatButton");
  direct.props.onFeedback({ owner: "scope", userId: 2, tone: "error", message: "Server explanation" });
  const nodes = elements(renderProfile()); const feedback = nodes.find(node => node.type === "Feedback" && node.props.message === "Server explanation"); expect(feedback).toBeDefined();
  const feedbackParent = nodes.find(node => Array.isArray(node.props?.children) && node.props.children.includes(feedback));
  expect(feedbackParent.props.style.flexDirection).not.toBe("row");
  direct.props.onFeedback({ owner: "other-session", userId: 2, tone: "error", message: "Old session error" });
  expect(elements(renderProfile()).some(node => node.props?.message === "Old session error")).toBe(false);
  direct.props.onFeedback({ owner: "scope", userId: 3, tone: "error", message: "Other target error" });
  expect(elements(renderProfile()).some(node => node.props?.message === "Other target error")).toBe(false);
});
test("profile embeds the user's post collection under its header without a posts navigation button", () => {
  jest.mocked(usePublicUser).mockReturnValue({ data: { user_id: 2, full_name: "User", role: "STUDENT" } } as any);
  const screen = renderProfile(); expect(screen.type).toBe("PostList"); expect(screen.props.collection).toEqual({ kind: "user", userId: 2 }); expect(screen.props.enabled).toBe(true);
  expect(elements(screen).some(node => node.type === "AppButton" && node.props.accessibilityLabel === "Xem bài viết")).toBe(false);
  jest.mocked(useRelationList).mockReturnValue({ data: { pages: [] }, hasNextPage: true } as any); expect(renderProfile().props.enabled).toBe(false);
  jest.mocked(useRelationList).mockReturnValue({ data: { pages: [{ kind: "blocked", blockRevision: 1, data: { items: [{ user_id: 2 }] } }] } } as any); expect(renderProfile().props.enabled).toBe(false);
});
test("incomplete/failed block verification and forbidden profiles do not display cached personal content", () => {
  jest.mocked(usePublicUser).mockReturnValue({ data: { user_id: 2, full_name: "Private cached profile" } } as any);
  jest.mocked(useRelationList).mockReturnValue({ data: { pages: [] }, hasNextPage: true } as any);
  expect(text(renderProfile())).not.toContain("Private cached profile"); expect(elements(renderProfile()).some(node => node.type === "LoadingState")).toBe(true);
  jest.mocked(useRelationList).mockReturnValue({ data: { pages: [] }, error: new Error("Offline") } as any);
  expect(text(renderProfile())).not.toContain("Private cached profile");
  jest.mocked(useRelationList).mockReturnValue({ data: { pages: [] }, hasNextPage: false } as any);
  jest.mocked(usePublicUser).mockReturnValue({ data: { user_id: 2, full_name: "Private cached profile" }, error: Object.assign(new Error("Backend DTO details"), { status: 403 }) } as any);
  expect(text(renderProfile())).not.toContain("Private cached profile"); expect(elements(renderProfile()).find(node => node.type === "ErrorState").props.message).toBe("Hồ sơ này hiện không khả dụng.");
});
test("open menu cannot survive a profile, session or focus change", () => {
  jest.mocked(usePublicUser).mockReturnValue({ data: { user_id: 2, role: "STUDENT" } } as any);
  elements(renderProfile()).find(node => node.props?.title === "Tùy chọn hồ sơ").props.onPress(); expect(elements(renderProfile()).some(node => node.type === "SocialSheet")).toBe(true);
  jest.mocked(useRelationOwner).mockReturnValue("other-session"); expect(elements(renderProfile()).some(node => node.type === "SocialSheet")).toBe(false);
  jest.mocked(useRelationOwner).mockReturnValue("scope"); jest.mocked(useLocalSearchParams).mockReturnValue({ userId: "3" } as any); expect(elements(renderProfile()).some(node => node.type === "SocialSheet")).toBe(false);
  jest.mocked(useLocalSearchParams).mockReturnValue({ userId: "2" } as any); jest.mocked(useIsFocused).mockReturnValue(false); expect(elements(renderProfile()).some(node => node.type === "SocialSheet")).toBe(false);
});
test("compact follow keeps the real unfollow action and no success explanation", () => {
  const mutate = jest.fn(); jest.mocked(useRelationMutation).mockReturnValue({ mutate, isSuccess: true, variables: { owner: "scope" } } as any);
  const nodes = elements(RelationshipButtons({ owner: "scope", userId: 2, compact: true, actions: ["unfollow"] }));
  const button = nodes.find(node => node.type === "AppButton"); expect(button.props.title).toBe("Đang theo dõi"); expect(button.props.selected).toBe(true); button.props.onPress();
  expect(mutate).not.toHaveBeenCalled();
  jest.mocked(Alert.alert).mock.calls.at(-1)![2]!.find(b => b.text === "Xác nhận")!.onPress!();
  expect(mutate).toHaveBeenCalledWith({ owner: "scope", userId: 2, action: "unfollow" }); expect(nodes.some(node => node.props?.tone === "success")).toBe(false);
});
test("menu block still confirms, waits for server success and retains a readable error", () => {
  const mutate = jest.fn(), done = jest.fn(); jest.mocked(useRelationMutation).mockReturnValue({ mutate } as any);
  const nodes = elements(RelationshipButtons({ owner: "scope", userId: 2, actions: ["block"], appearance: "menu", onSuccess: done }));
  nodes.find(node => node.type === "Pressable").props.onPress(); expect(mutate).not.toHaveBeenCalled(); expect(done).not.toHaveBeenCalled();
  jest.mocked(Alert.alert).mock.calls[0]![2]!.find(button => button.text === "Xác nhận")!.onPress!();
  expect(mutate.mock.calls[0][0]).toEqual({ owner: "scope", userId: 2, action: "block" }); expect(done).not.toHaveBeenCalled(); mutate.mock.calls[0][1].onSuccess(); expect(done).toHaveBeenCalledTimes(1);
  jest.mocked(useRelationMutation).mockReturnValue({ error: new Error("Không đủ quyền"), variables: { owner: "scope" } } as any);
  expect(elements(RelationshipButtons({ owner: "scope", userId: 2, actions: ["block"], appearance: "menu" })).some(node => node.props?.message === "Không đủ quyền")).toBe(true);
});
test("relationship list handles loading/empty/error with retry and pull-to-refresh", () => {
  for (const state of [{ isPending: true, expected: "LoadingState" }, { isPending: false, expected: "EmptyState" }, { isPending: false, error: new Error("Offline"), expected: undefined }]) {
    const refetch = jest.fn(); jest.mocked(useRelationList).mockReturnValue({ ...state, refetch, data: { pages: [] } } as any);
    const list = elements(renderRelationships()).find(n => n.type === "FlatList"); expect(list.props.ListEmptyComponent?.type).toBe(state.expected);
    list.props.refreshControl.props.onRefresh(); expect(refetch).toHaveBeenCalledTimes(1);
    if (state.error) { elements(list.props.ListHeaderComponent).find(n => n.type === "ErrorState").props.onRetry(); expect(refetch).toHaveBeenCalledTimes(2); }
  }
});
test("relationship categories live in one selector and navigate using the existing kind param", () => {
  let nodes = elements(renderRelationships());
  expect(nodes.find(node => node.type === "StackScreen").props.options.title).toBe("Lời mời đã nhận");
  expect(nodes.some(node => node.type === "SocialSheet")).toBe(false);
  const list = nodes.find(node => node.type === "FlatList");
  const header = elements(list.props.ListHeaderComponent);
  const tabs = header.filter(node => node.props?.accessibilityRole === "tab");
  expect(tabs.map(node => node.props.accessibilityLabel)).toEqual(["Lời mời kết bạn", "Bạn bè"]);
  expect(header.filter(node => node.props?.accessibilityRole === "button")).toHaveLength(2);
  header.find(node => node.props.accessibilityLabel === "Tìm kiếm người dùng").props.onPress();
  expect(router.push).toHaveBeenCalledWith("/social/people");
  header.find(node => node.props.accessibilityState?.expanded === false).props.onPress();
  nodes = elements(renderRelationships());
  const sheet = nodes.find(node => node.type === "SocialSheet");
  const choices = elements(sheet).filter(node => node.type === "Pressable"); expect(choices).toHaveLength(6);
  expect(choices.find(node => node.props.accessibilityLabel === "Lời mời đã nhận").props.accessibilityState.selected).toBe(true);
  choices.find(node => node.props.accessibilityLabel === "Đã chặn").props.onPress();
  expect(router.setParams).toHaveBeenCalledWith({ kind: "blocked" });
  expect(elements(renderRelationships()).some(node => node.type === "SocialSheet")).toBe(false);
});
test("relationship selector disappears on category, account or focus changes", () => {
  const list = elements(renderRelationships()).find(node => node.type === "FlatList");
  elements(list.props.ListHeaderComponent).find(node => node.props?.accessibilityState?.expanded === false).props.onPress();
  expect(elements(renderRelationships()).some(node => node.type === "SocialSheet")).toBe(true);
  jest.mocked(useLocalSearchParams).mockReturnValue({ kind: "sent" }); expect(elements(renderRelationships()).some(node => node.type === "SocialSheet")).toBe(false);
  jest.mocked(useLocalSearchParams).mockReturnValue({ kind: "received" }); jest.mocked(useRelationOwner).mockReturnValue("other");
  expect(elements(renderRelationships()).some(node => node.type === "SocialSheet")).toBe(false);
  jest.mocked(useRelationOwner).mockReturnValue("scope"); jest.mocked(useIsFocused).mockReturnValue(false);
  expect(elements(renderRelationships()).some(node => node.type === "SocialSheet")).toBe(false);
});
test("forbidden lists hide cached people and do not expose load-more controls", () => {
  jest.mocked(useRelationList).mockReturnValue({ data: { pages: [{ kind: "friends", data: { items: [{ user_id: 2 }] } }] }, error: Object.assign(new Error("Forbidden"), { status: 403 }), hasNextPage: true } as any);
  const list = elements(renderRelationships()).find(node => node.type === "FlatList"); expect(list.props.data).toEqual([]); expect(list.props.ListFooterComponent).toBeUndefined();
});
test("person rows open profiles from the avatar/name and keep unfriend in the menu", () => {
  const render = () => { profileHooks.begin(); return PersonCard({ owner: "scope", person: { user_id: 42, full_name: "User" }, actions: ["unfriend"] }); };
  let nodes = elements(render());
  expect(nodes.some(node => node.props?.title === "Xem hồ sơ")).toBe(false);
  nodes.find(node => node.props?.accessibilityLabel === "Xem hồ sơ User").props.onPress();
  expect(router.push).toHaveBeenCalledWith({ pathname: "/social/user", params: { userId: "42" } });
  expect(nodes.some(node => node.type === RelationshipButtons)).toBe(false);
  nodes.find(node => node.props?.title === "Tùy chọn người dùng").props.onPress(); nodes = elements(render());
  const actions = nodes.find(node => node.type === RelationshipButtons); expect(actions.props.actions).toEqual(["unfriend"]); expect(actions.props.appearance).toBe("menu");
  jest.mocked(useRelationOwner).mockReturnValue("other"); jest.mocked(useIsFocused).mockReturnValue(false);
  expect(elements(render()).some(node => node.type === "SocialSheet")).toBe(false);
});
test("accept/decline/cancel actions carry peer user ID, not invented friendship IDs", () => {
  const mutate = jest.fn(); jest.mocked(useRelationMutation).mockReturnValue({ mutate } as any);
  const nodes = elements(RelationshipButtons({ owner: "scope", userId: 42, actions: ["accept", "decline", "cancel"] }));
  for (const title of ["Chấp nhận", "Từ chối", "Rút lời mời"]) {
    nodes.find(n => n.props?.title === title).props.onPress();
    // Declining and withdrawing ask first; accepting runs straight away.
    if (title !== "Chấp nhận") jest.mocked(Alert.alert).mock.calls.at(-1)![2]!.find(b => b.text === "Xác nhận")!.onPress!();
  }
  expect(jest.mocked(Alert.alert).mock.calls.map(call => call[0]).slice(-2)).toEqual(["Từ chối?", "Rút lời mời?"]);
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
jest.mock("../src/features/relationships/block-state", () => {
  const { createStore } = jest.requireActual<typeof import("zustand/vanilla")>("zustand/vanilla");
  const store = createStore(() => ({ owner: null, blocked: {}, revision: 1 }));
  return { useBlockState: Object.assign((selector: (state: ReturnType<typeof store.getState>) => unknown) => selector(store.getState()), store) };
});
jest.mock("react", () => {
  const cells: any[] = []; let cursor = 0;
  return { ...jest.requireActual("react"), begin: () => { cursor = 0; }, reset: () => { cursor = 0; cells.length = 0; }, useEffect: jest.fn(),
    useState: (initial: any) => { const index = cursor++; if (!(index in cells)) cells[index] = initial; return [cells[index], (value: any) => { cells[index] = typeof value === "function" ? value(cells[index]) : value; }]; } };
});
jest.mock("@/components/design", () => ({ Icon: "Icon" }));

test("a stopped block scan with an incomplete cursor shows an error instead of enabling profile actions", () => {
  jest.mocked(useRelationList).mockReturnValue({ data: { pages: [] }, hasNextPage: false, blockListIncomplete: true } as any);
  jest.mocked(usePublicUser).mockReturnValue({ data: { user_id: 2, full_name: "Unverified profile" } } as any);
  const tree = renderProfile();
  expect(text(tree)).not.toContain("Unverified profile");
  expect(elements(tree).find(node => node.type === "ErrorState").props.message).toContain("Chưa xác minh được danh sách chặn");
});
