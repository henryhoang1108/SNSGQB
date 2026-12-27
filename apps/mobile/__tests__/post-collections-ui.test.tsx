jest.mock("../src/components/BackToTop", () => ({ useBackToTop: () => ({ ref: { current: null }, onScroll: jest.fn(), show: false, scrollTop: jest.fn() }), useScrollTopState: () => ({ ref: { current: null }, onScroll: jest.fn(), show: false, scrollTop: jest.fn() }), BackToTopButton: "BackToTopButton" }));
jest.mock("react", () => {
  const cells: any[] = []; let cursor = 0;
  const cell = (initial: any) => { const index = cursor++; if (!(index in cells)) cells[index] = typeof initial === "function" ? initial() : initial; return index; };
  return { ...jest.requireActual("react"), begin: () => { cursor = 0; }, reset: () => { cursor = 0; cells.length = 0; }, useEffect: jest.fn(),
    useRef: (initial: any) => cells[cell({ current: initial })], useState: (initial: any) => { const index = cell(initial); return [cells[index], (value: any) => { cells[index] = typeof value === "function" ? value(cells[index]) : value; }]; } };
});
jest.mock("react-native", () => ({ View: "View", Text: "Text", Image: "Image", FlatList: "FlatList", RefreshControl: "RefreshControl", Pressable: "Pressable", ScrollView: "ScrollView", AppState: { currentState: "active", addEventListener: jest.fn(() => ({ remove: jest.fn() })) } }));
jest.mock("react-native-safe-area-context", () => ({ SafeAreaView: "SafeAreaView" }));
jest.mock("expo-router", () => ({ useIsFocused: jest.fn(() => true), useLocalSearchParams: jest.fn(() => ({})), router: { push: jest.fn() }, Stack: { Screen: "StackScreen" } }));
jest.mock("@/components/design", () => ({ Icon: "Icon" }));
jest.mock("@/components/Chip", () => ({ Chip: "Chip", SearchField: "SearchField" }));
jest.mock("@/components/ui", () => ({ Avatar: "Avatar", AppButton: "AppButton", AppTextInput: "AppTextInput", Feedback: "Feedback", LoadingState: "LoadingState", EmptyState: "EmptyState", ErrorState: "ErrorState", ScreenContainer: "ScreenContainer" }));
jest.mock("@/components/AnimatedPopover", () => ({ AnimatedPopover: "AnimatedPopover" }));
jest.mock("@/theme/useAppTheme", () => ({ useAppTheme: () => ({ colors: {} }) }));
jest.mock("@/store/auth.store", () => ({ useAuthStore: (selector: any) => selector({ user: { userId: 7, role: "LECTURER" } }) }));
jest.mock("@/store/network.store", () => ({ useNetworkStore: (selector: any) => selector({ online: true }) }));
jest.mock("../src/features/questionbank/selection.store", () => ({ questionBankScope: jest.fn(() => "scope") }));
jest.mock("../src/features/questionbank/queries", () => ({ useSubjects: jest.fn() }));
jest.mock("../src/features/social/queries", () => ({ useSocialOwner: () => "scope", usePostCollection: jest.fn(), usePost: jest.fn(), useSocialWrite: jest.fn() }));
jest.mock("../src/features/social/service", () => ({ socialError: (error: Error) => error.message }));
jest.mock("../src/features/social/PostCard", () => ({ PostCard: "PostCard" }));
jest.mock("../src/features/social/PostVideoPlayer", () => ({ PostVideoPlayer: "NativeVideoPlayer" }));
jest.mock("../src/features/social/video-thumbnail", () => ({ useVideoThumbnail: () => null }));
import { AppState } from "react-native";
import { useEffect } from "react";
import { router, useIsFocused, useLocalSearchParams } from "expo-router";
import { questionBankScope } from "../src/features/questionbank/selection.store";
import { useSubjects } from "../src/features/questionbank/queries";
import { usePostCollection, usePost, useSocialWrite } from "../src/features/social/queries";
import { MyPostsScreen, UserPostsScreen, VideoPostsScreen, PostList, videoTitle } from "../src/features/social/PostCollectionsScreen";
import { LecturerNoteForm } from "../src/features/social/LecturerNoteForm";
import { PostVideo, formatDuration, isVideoUrl } from "../src/features/social/PostVideo";
const hooks = jest.requireMock<{ begin: () => void; reset: () => void }>("react");
function nodes(node: any): any[] { if (!node || typeof node !== "object") return []; if (Array.isArray(node)) return node.flatMap(nodes); return [node, ...nodes(node.props?.children)]; }
const approved = { post_id: 11, post_type: "QUESTION_APPROVED_NOTIFICATION" as const, can_edit_lecturer_note: true, lecturer_note: "Old note" };
beforeEach(() => {
  hooks.reset(); jest.clearAllMocks(); jest.mocked(useIsFocused).mockReturnValue(true); jest.mocked(useLocalSearchParams).mockReturnValue({}); jest.mocked(questionBankScope).mockReturnValue("scope");
  jest.mocked(usePostCollection).mockReturnValue({ data: { pages: [{ items: [] }] } } as any);
  jest.mocked(useSocialWrite).mockReturnValue({ mutate: jest.fn() } as any);
  jest.mocked(useSubjects).mockReturnValue({ data: [{ subject_id: 3, code: "IT4788", name: "Ứng dụng đa nền tảng" }] } as any);
});
function list() { hooks.begin(); return nodes(PostList({ collection: { kind: "mine" }, title: "Mine" })).find(node => node.type === "FlatList"); }
test("list displays loading/empty/errors and wires refresh, pagination and retry", () => {
  for (const state of [{ isPending: true, type: "LoadingState" }, { isPending: false, type: "EmptyState" }, { error: new Error("Offline"), type: undefined }]) {
    const refetch = jest.fn(); jest.mocked(usePostCollection).mockReturnValue({ ...state, refetch } as any); const rendered = list();
    expect(rendered.props.ListEmptyComponent?.type).toBe(state.type); rendered.props.refreshControl.props.onRefresh(); expect(refetch).toHaveBeenCalled();
    if (state.error) { nodes(rendered.props.ListHeaderComponent).find(node => node.type === "ErrorState").props.onRetry(); expect(refetch).toHaveBeenCalledTimes(2); }
  }
  const next = jest.fn(); jest.mocked(usePostCollection).mockReturnValue({ data: { pages: [{ items: [{ post_id: 1 }] }, { items: [{ post_id: 1 }] }] }, hasNextPage: true, fetchNextPage: next } as any);
  expect(list().props.data).toHaveLength(1); list().props.onEndReached(); expect(next).toHaveBeenCalledTimes(1);
});
test("403 hides stale cached posts; pagination errors never trigger automatic replay", () => {
  const next = jest.fn(); jest.mocked(usePostCollection).mockReturnValue({ data: { pages: [{ items: [{ post_id: 11 }] }] }, error: Object.assign(new Error("Forbidden"), { status: 403 }), hasNextPage: true, fetchNextPage: next } as any);
  expect(list().props.data).toEqual([]); list().props.onEndReached(); expect(next).not.toHaveBeenCalled();
  jest.mocked(usePostCollection).mockReturnValue({ isFetchNextPageError: true, hasNextPage: true, fetchNextPage: next } as any);
  list().props.onEndReached(); expect(next).not.toHaveBeenCalled(); list().props.ListFooterComponent.props.onPress(); expect(next).toHaveBeenCalledTimes(1);
});
test("profile header and real posts share one virtualized scrolling list", () => {
  jest.mocked(usePostCollection).mockReturnValue({ data: { pages: [{ items: [{ post_id: 11, content: "Server post" }] }] } } as any);
  hooks.begin(); const tree = PostList({ collection: { kind: "user", userId: 99 }, title: "Bài viết", profileHeader: <header>Profile</header>, children: <aside>Menu</aside> });
  const lists = nodes(tree).filter(node => node.type === "FlatList"); expect(lists).toHaveLength(1); const list = lists[0];
  expect(nodes(list.props.ListHeaderComponent).some(node => node.type === "header")).toBe(true); expect(list.props.data).toEqual([{ post_id: 11, content: "Server post" }]);
  expect(nodes(list.props.ListHeaderComponent).some(node => node.type === "aside")).toBe(false); expect(nodes(tree).some(node => node.type === "aside")).toBe(true);
});
test("pull-to-refresh reloads both the profile and its post list", () => {
  const profileRefresh = jest.fn(), postsRefresh = jest.fn(); jest.mocked(usePostCollection).mockReturnValue({ refetch: postsRefresh } as any);
  hooks.begin(); const rendered = nodes(PostList({ collection: { kind: "user", userId: 99 }, title: "Posts", onRefresh: profileRefresh, refreshing: true })).find(node => node.type === "FlatList");
  expect(rendered.props.refreshControl.props.refreshing).toBe(true); rendered.props.refreshControl.props.onRefresh(); expect(profileRefresh).toHaveBeenCalledTimes(1); expect(postsRefresh).toHaveBeenCalledTimes(1);
});
test("pending or denied profile access hides cached posts and prevents refetch/pagination", () => {
  const fetchNextPage = jest.fn(), refetch = jest.fn(), profileRefresh = jest.fn();
  jest.mocked(usePostCollection).mockReturnValue({ isPending: true, data: { pages: [{ items: [{ post_id: 11 }] }] }, hasNextPage: true, fetchNextPage, refetch } as any);
  hooks.begin(); const rendered = nodes(PostList({ collection: { kind: "user", userId: 99 }, title: "Posts", profileHeader: <header>Profile unavailable</header>, enabled: false, onRefresh: profileRefresh })).find(node => node.type === "FlatList");
  expect(usePostCollection).toHaveBeenLastCalledWith({ kind: "user", userId: 99 }, false); expect(rendered.props.data).toEqual([]); expect(rendered.props.ListEmptyComponent).toBeUndefined(); expect(rendered.props.ListFooterComponent).toBeUndefined();
  rendered.props.onEndReached(); rendered.props.refreshControl.props.onRefresh(); expect(fetchNextPage).not.toHaveBeenCalled(); expect(refetch).not.toHaveBeenCalled(); expect(profileRefresh).toHaveBeenCalledTimes(1);
});
test("self/user routes choose the correct collection and invalid IDs disable loading", () => {
  expect(MyPostsScreen().props.collection).toEqual({ kind: "mine" });
  jest.mocked(useLocalSearchParams).mockReturnValue({ userId: "99" }); expect(UserPostsScreen().props.collection).toEqual({ kind: "user", userId: 99 });
  jest.mocked(useLocalSearchParams).mockReturnValue({ userId: "7" }); expect(UserPostsScreen().props.collection).toEqual({ kind: "mine" });
  jest.mocked(useLocalSearchParams).mockReturnValue({ userId: "invalid" }); const invalid = UserPostsScreen(); expect(invalid.props.valid).toBe(false);
  hooks.begin(); expect(nodes(PostList(invalid.props)).some(node => node.type === "FlatList")).toBe(false);
});
test("video subject dropdown selects only backend IDs and can clear the filter", () => {
  function renderLibrary() { hooks.begin(); const outer = VideoPostsScreen(); return (outer.type as any)(outer.props); }
  let library = renderLibrary(); expect(library.props.collection).toEqual({ kind: "videos" });
  expect(nodes(library.props.header).filter(node => node.type === "Chip").map(node => node.props.label ?? node.props.title)).toEqual(["Tất cả", "IT4788"]);
  nodes(library.props.header).find(node => node.type === "SearchField").props.onChangeText("4788"); library = renderLibrary();
  const dropdown = nodes(library.props.header).find(node => node.type === "FlatList"); const choice = dropdown.props.renderItem({ item: dropdown.props.data[0] }); expect(choice.props.code).toBe("IT4788"); choice.props.onPress();
  library = renderLibrary(); expect(library.props.collection).toEqual({ kind: "videos", subjectId: 3 });
  expect(nodes(library.props.header).find(node => node.type === "Chip" && node.props.title === "IT4788 · Ứng dụng đa nền tảng").props.selected).toBe(true);
  nodes(library.props.header).find(node => node.type === "StackScreen").props.options.headerRight().props.onPress();
  expect(router.push).toHaveBeenCalledWith({ pathname: "/social/compose", params: { subjectId: "3" } });
  nodes(library.props.header).find(node => node.type === "Chip" && node.props.title === "Tất cả").props.onPress(); expect(renderLibrary().props.collection).toEqual({ kind: "videos" });
  jest.mocked(router.push).mockClear();
  nodes(renderLibrary().props.header).find(node => node.type === "StackScreen").props.options.headerRight().props.onPress();
  expect(router.push).not.toHaveBeenCalled();
  expect(nodes(renderLibrary().props.header).some(node => node.type === "Feedback" && /Chọn môn/.test(node.props.message))).toBe(true);
});
test("empty own-post results stay empty and the write entry opens the composer", () => {
  const props = list().props;
  expect(props.data).toEqual([]);
  nodes(props.ListHeaderComponent).find(node => node.props?.title === "Viết bài mới").props.onPress(); expect(router.push).toHaveBeenCalledWith("/social/compose");
});
test("note prefills server content, submits once, and closes only after successful response", () => {
  const mutate = jest.fn(); const saved = jest.fn(); jest.mocked(useSocialWrite).mockReturnValue({ mutate } as any);
  function renderNote() { hooks.begin(); return nodes(LecturerNoteForm({ post: approved, owner: "scope", postId: 11, onSaved: saved })); }
  let form = renderNote(); expect(form.find(node => node.type === "AppTextInput").props.value).toBe("Old note");
  form.find(node => node.type === "AppTextInput").props.onChangeText("New note"); form = renderNote();
  form.find(node => node.props?.title === "Lưu ghi chú").props.onPress(); form.find(node => node.props?.title === "Lưu ghi chú").props.onPress();
  expect(mutate).toHaveBeenCalledTimes(1); expect(mutate.mock.calls[0][0]).toEqual({ owner: "scope", action: { kind: "lecturerNote", postId: 11, content: "New note" } });
  expect(saved).not.toHaveBeenCalled(); mutate.mock.calls[0][1].onSuccess(); expect(saved).toHaveBeenCalledTimes(1);
});
test("note never submits empty content, denied permissions or stale-account callbacks", () => {
  const mutate = jest.fn(); jest.mocked(useSocialWrite).mockReturnValue({ mutate } as any);
  const renderNote = (allowed = true) => { hooks.begin(); return nodes(LecturerNoteForm({ post: { ...approved, can_edit_lecturer_note: allowed }, owner: "scope", postId: 11, onSaved: jest.fn() })); };
  renderNote().find(node => node.type === "AppTextInput").props.onChangeText(" "); const empty = renderNote().find(node => node.props?.title === "Lưu ghi chú"); expect(empty.props.disabled).toBe(true); empty.props.onPress(); expect(mutate).not.toHaveBeenCalled();
  expect(renderNote(false).find(node => node.props?.title === "Lưu ghi chú").props.disabled).toBe(true);
  renderNote().find(node => node.type === "AppTextInput").props.onChangeText("Valid"); const old = renderNote().find(node => node.props?.title === "Lưu ghi chú"); jest.mocked(questionBankScope).mockReturnValue("other"); old.props.onPress(); expect(mutate).not.toHaveBeenCalled();
});
test("video playback is opt-in, validates HTTPS, and never sends the API bearer to media", () => {
  const media = { type: "VIDEO" as const, url: "https://example.invalid/video.mp4" };
  const renderVideo = (active = true) => { hooks.begin(); return PostVideo({ media, active }); };
  const first = renderVideo(); expect(nodes(first).some(node => node.type === "NativeVideoPlayer")).toBe(false);
  nodes(first).find(node => node.props?.accessibilityLabel?.startsWith("Phát")).props.onPress(); const player = renderVideo(); expect(player.type).toBe("NativeVideoPlayer"); expect(player.props).not.toHaveProperty("headers");
  expect(nodes(renderVideo(false)).some(node => node.type === "NativeVideoPlayer")).toBe(false);
  expect(isVideoUrl("javascript:alert(1)")).toBe(false); expect(isVideoUrl("http://example.invalid/file")).toBe(false); expect(isVideoUrl("https://name:secret@example.invalid/file")).toBe(false);
});
test("background, blur and account changes immediately remove the video player", () => {
  const media = { url: "https://example.invalid/lecture.mp4" }; const renderVideo = () => { hooks.begin(); return PostVideo({ media }); };
  nodes(renderVideo()).find(node => node.props?.accessibilityLabel?.startsWith("Phát")).props.onPress(); expect(renderVideo().type).toBe("NativeVideoPlayer");
  jest.mocked(useIsFocused).mockReturnValue(false); expect(renderVideo().type).not.toBe("NativeVideoPlayer");
  jest.mocked(useIsFocused).mockReturnValue(true); jest.mocked(questionBankScope).mockReturnValue("other"); expect(renderVideo().type).not.toBe("NativeVideoPlayer");
  jest.mocked(useEffect).mock.calls[0]![0](); jest.mocked(AppState.addEventListener).mock.calls[0]![1]("background"); expect(renderVideo().type).not.toBe("NativeVideoPlayer");
});
test("video rows resolve details before enabling reactions or note permissions", () => {
  hooks.begin(); jest.mocked(usePostCollection).mockReturnValue({ data: { pages: [{ items: [{ post_id: 11 }] }] } } as any);
  const rendered = nodes(PostList({ collection: { kind: "videos" }, title: "Videos" })).find(node => node.type === "FlatList");
  const row = rendered.props.renderItem({ item: rendered.props.data[0] });
  jest.mocked(usePost).mockReturnValue({ isPending: true } as any); expect(nodes(row.type(row.props)).some(node => node.type === "PostCard")).toBe(false);
  jest.mocked(usePost).mockReturnValue({ data: { post_id: 11, my_reaction: "LOVE" } } as any);
  expect(nodes(row.type(row.props)).find(node => node.type === "PostCard").props.post.my_reaction).toBe("LOVE");
  const withReaction = { post_id: 12, my_reaction: "WOW", reacted_by_me: true };
  const currentRow = rendered.props.renderItem({ item: withReaction });
  expect(nodes(currentRow.type(currentRow.props)).find(node => node.type === "PostCard").props.post).toEqual(withReaction);
  expect(usePost).toHaveBeenLastCalledWith(12, false);
  jest.mocked(usePost).mockReturnValue({ error: { status: 403 } } as any);
  expect(nodes(currentRow.type(currentRow.props)).some(node => node.type === "PostCard")).toBe(false);
});
test("lecture videos use a video-site card: thumbnail first, then title and one line of details", () => {
  hooks.begin(); jest.mocked(usePost).mockReturnValue({} as any);
  const post = { post_id: 21, my_reaction: null, content: "Bài 3: REST API\nChi tiết", react_count: 4, comment_count: 2, author: { full_name: "TS. Hải" }, subject_code: "IT4409",
    media_urls: [{ type: "VIDEO", url: "https://example.invalid/a.mp4", name: "v14044g50000cu2decvog65tiivkf80g.mp4", duration: 125 }] };
  const rendered = nodes(PostList({ collection: { kind: "videos" }, title: "Videos" })).find(node => node.type === "FlatList");
  const row = rendered.props.renderItem({ item: post }); const card = row.type(row.props); const tree = nodes(card.type(card.props));
  expect(tree.find(node => node.props?.cover === true).props.media.duration).toBe(125);
  const info = tree.find(node => node.type === "Pressable");
  expect(info.props.accessibilityLabel).toContain("Bài 3: REST API"); expect(info.props.accessibilityLabel).toContain("TS. Hải · IT4409");
  expect(info.props.accessibilityLabel).toContain("4 lượt thích · 2 bình luận");
  info.props.onPress(); expect(router.push).toHaveBeenCalledWith({ pathname: "/social/post", params: { postId: "21" } });
  expect(videoTitle({ content: "" } as any, post.media_urls[0] as any)).toBe("Video bài giảng");
  expect(formatDuration(125)).toBe("2:05"); expect(formatDuration(3725)).toBe("1:02:05"); expect(formatDuration(0)).toBeNull();
});
