jest.mock("../src/components/BackToTop", () => ({ useBackToTop: () => ({ ref: { current: null }, onScroll: jest.fn(), show: false, scrollTop: jest.fn() }), useScrollTopState: () => ({ ref: { current: null }, onScroll: jest.fn(), show: false, scrollTop: jest.fn() }), BackToTopButton: "BackToTopButton" }));
// Screens are called as plain functions here, so the network store is read without React hooks.
jest.mock("@/store/network.store", () => ({ ...jest.requireActual("@/store/network.store"),
  useNetworkStore: Object.assign((selector: (s: { online: boolean }) => unknown) => selector({ online: true }), { getState: () => ({ online: true }), setState: () => {} }) }));
jest.mock("react", () => {
  const cells: any[] = []; let cursor = 0;
  function cell(initial: any) { const i = cursor++; if (!(i in cells)) cells[i] = typeof initial === "function" ? initial() : initial; return i; }
  return { ...jest.requireActual("react"), begin: () => { cursor = 0; }, resetState: () => { cells.length = 0; cursor = 0; },
    useState: (initial: any) => { const i = cell(initial); return [cells[i], (value: any) => { cells[i] = typeof value === "function" ? value(cells[i]) : value; }]; },
    useRef: (initial: any) => { const i = cell({ current: initial }); return cells[i]; } };
});
jest.mock("react-native", () => ({ View: "View", Text: "Text", Pressable: "Pressable", FlatList: "FlatList", RefreshControl: "RefreshControl", Modal: "Modal", KeyboardAvoidingView: "KeyboardAvoidingView", Platform: { OS: "ios" }, Alert: { alert: jest.fn() } }));
jest.mock("react-native-safe-area-context", () => ({ SafeAreaView: "SafeAreaView" }));
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("@/components/ui", () => ({ AppButton: "AppButton", AppTextInput: "AppTextInput", Feedback: "Feedback", EmptyState: "EmptyState", LoadingState: "LoadingState", ErrorState: "ErrorState" }));
jest.mock("@/components/design", () => ({ Icon: "Icon" }));
jest.mock("@/components/actionSheet", () => ({ showActionSheet: jest.fn() }));
import { showActionSheet } from "@/components/actionSheet";
const openMenu = (nodes: any[]) => { nodes.find(n => n.props?.accessibilityLabel === "Tùy chọn bình luận").props.onPress(); return jest.mocked(showActionSheet).mock.calls.at(-1)![1]; };
const pick = (options: { label: string; onPress: () => void }[], label: string) => options.find(o => o.label === label)!.onPress();
jest.mock("@/theme/useAppTheme", () => ({ useAppTheme: () => ({ colors: {} }) }));
jest.mock("@/store/auth.store", () => ({ useAuthStore: () => 7 }));
jest.mock("../src/features/questionbank/selection.store", () => ({ questionBankScope: jest.fn(() => "scope") }));
jest.mock("../src/features/social/queries", () => ({ resetCommentSort: jest.fn(), useLinkedCommentParent: () => ({}), useComments: jest.fn(), useSocialWrite: jest.fn() }));
jest.mock("../src/features/social/components", () => ({ AuthorLine: "AuthorLine", SocialImage: "SocialImage" }));
jest.mock("../src/features/social/service", () => ({ socialError: (error: Error) => error.message }));
jest.mock("../src/features/social/CommentAttachment", () => ({
  CommentAttachment: "CommentAttachment", CommentImagePreview: "CommentImagePreview", CommentImageButton: "CommentImageButton",
  useCommentUpload: jest.fn(() => ({ choose: jest.fn(), uploading: false, pending: { current: null } })),
}));
import { useCommentUpload } from "../src/features/social/CommentAttachment";
import { Alert } from "react-native";
import { router } from "expo-router";
import { questionBankScope } from "../src/features/questionbank/selection.store";
import { resetCommentSort, useComments, useSocialWrite } from "../src/features/social/queries";
import { CommentRow, CommentThread, CommentsPanel } from "../src/features/social/CommentsPanel";
const state = jest.requireMock<{ begin: () => void; resetState: () => void }>("react");
function elements(node: any): any[] { if (node == null || typeof node !== "object") return []; if (Array.isArray(node)) return node.flatMap(elements); return [node, ...elements(node.props?.children)]; }
const target = { type: "POST", id: 11 } as const;
const parent = { comment_id: 31, target_type: "POST", target_id: 11 };
function panel() { state.begin(); return CommentsPanel({ owner: "scope", target }); }
const rowProps = { owner: "scope", target, comment: { comment_id: 31, content: "Original", author: { user_id: 7 } }, onReply: jest.fn() };
function row(props: Parameters<typeof CommentRow>[0] = rowProps) { state.begin(); return CommentRow(props); }
beforeEach(() => { state.resetState(); jest.clearAllMocks(); jest.mocked(questionBankScope).mockReturnValue("scope"); jest.mocked(useComments).mockReturnValue({ data: { pages: [{ items: [] }] }, refetch: jest.fn() } as any); jest.mocked(useSocialWrite).mockReturnValue({ mutate: jest.fn(), reset: jest.fn() } as any); });

test("replying points the one composer at the comment, keeps the draft and opens its replies inline", () => {
  const root = elements(panel()).find(n => n.type === CommentThread); root.props.onDraftChange("Draft on post"); root.props.onReply({ ...parent, content: "Parent", author: { full_name: "An" } });
  const replying = elements(panel()).find(n => n.type === CommentThread);
  expect(replying.props.parentId).toBeUndefined(); expect(replying.props.replyTo.comment_id).toBe(31); expect(replying.props.draft).toBe("Draft on post");
  replying.props.onReplied(replying.props.replyTo);
  const after = elements(panel()).find(n => n.type === CommentThread);
  expect(after.props.replyTo).toBeUndefined(); expect(after.props.expandedIds.has(31)).toBe(true); expect(router.push).not.toHaveBeenCalled();
  root.props.onReply({ ...parent, deleted: true }); expect(elements(panel()).find(n => n.type === CommentThread).props.replyTo).toBeUndefined();
});

test("a reply is sent to the chosen comment and the banner can cancel it", () => {
  const mutate = jest.fn(), onCancelReply = jest.fn(), onReplied = jest.fn(); jest.mocked(useSocialWrite).mockReturnValue({ mutate, reset: jest.fn() } as any);
  const replyTo = { ...parent, author: { full_name: "An" } };
  const nodes = elements(CommentThread({ owner: "scope", target, onReply: jest.fn(), draft: "Hi", replyTo, onCancelReply, onReplied }));
  nodes.find(n => n.props?.title === "Hủy").props.onPress(); expect(onCancelReply).toHaveBeenCalled();
  expect(nodes.find(n => n.type === "AppTextInput").props.placeholder).toBe("Trả lời An…");
  nodes.find(n => n.props?.title === "Gửi bình luận").props.onPress();
  expect(mutate.mock.calls[0]![0].action).toMatchObject({ kind: "comment", parent: replyTo, content: "Hi" });
  mutate.mock.calls[0]![1].onSuccess(); expect(onReplied).toHaveBeenCalledWith(replyTo);
});

test("view replies opens them inline under the comment instead of a new page", () => {
  const onToggleReplies = jest.fn(); const props = { ...rowProps, comment: { ...rowProps.comment, reply_count: 2 }, onToggleReplies, expandedIds: new Set<number>() };
  const closed = elements(row(props)); closed.find(n => n.props?.accessibilityLabel === "Xem 2 phản hồi").props.onPress(); expect(onToggleReplies).toHaveBeenCalledWith(31);
  const open = elements(row({ ...props, expandedIds: new Set([31]) }));
  const inline = open.find(n => n.type?.name === "InlineReplies"); expect(inline.props.parent.comment_id).toBe(31); expect(inline.props.depth).toBe(1);
  expect(rowProps.onReply).not.toHaveBeenCalled();
  const hideLinks = (depth: number) => { state.begin(); return elements(inline.type({ ...inline.props, depth })).filter(n => n.props?.title === "Ẩn phản hồi").length; };
  expect(hideLinks(1)).toBe(1); expect(hideLinks(2)).toBe(0);
});

test.each([undefined, 31])("comment submit uses the exact thread target %s and clears only after server success", parentId => {
  const mutate = jest.fn(), onDraftChange = jest.fn(); jest.mocked(useSocialWrite).mockReturnValue({ mutate, reset: jest.fn() } as any);
  const nodes = elements(CommentThread({ owner: "scope", target, parentId, parent: parentId == null ? undefined : parent, onReply: jest.fn(), draft: "Reply", onDraftChange })); const send = nodes.find(n => n.props?.title === "Gửi bình luận"); send.props.onPress(); send.props.onPress();
  expect(mutate).toHaveBeenCalledTimes(1); expect(mutate).toHaveBeenCalledWith({ owner: "scope", action: { kind: "comment", target, parent: parentId == null ? undefined : parent, content: "Reply" } }, expect.any(Object)); expect(onDraftChange).not.toHaveBeenCalled();
  mutate.mock.calls[0]![1].onSuccess(); expect(onDraftChange).toHaveBeenCalledWith(""); expect(router.push).not.toHaveBeenCalled();
});

test("overlong comments and callbacks from a prior session never submit", () => {
  const mutate = jest.fn(); jest.mocked(useSocialWrite).mockReturnValue({ mutate, reset: jest.fn() } as any);
  elements(CommentThread({ owner: "scope", target, onReply: jest.fn(), draft: Array(501).fill("word").join(" ") })).find(n => n.props?.title === "Gửi bình luận").props.onPress(); expect(mutate).not.toHaveBeenCalled();
  state.resetState(); jest.mocked(questionBankScope).mockReturnValue("other"); elements(CommentThread({ owner: "scope", target, onReply: jest.fn(), draft: "Content" })).find(n => n.props?.title === "Gửi bình luận").props.onPress(); expect(mutate).not.toHaveBeenCalled();
});

test("loading, empty, pagination retry and pull-to-refresh remain usable in the sheet", () => {
  for (const item of [{ isPending: true, type: "LoadingState" }, { isPending: false, type: "EmptyState" }, { isPending: false, error: new Error("Offline"), type: undefined }]) {
    state.resetState(); const refetch = jest.fn(), fetchNextPage = jest.fn(); jest.mocked(useComments).mockReturnValue({ ...item, isFetchNextPageError: true, hasNextPage: true, refetch, fetchNextPage, data: { pages: [{ items: [] }] } } as any);
    const list = elements(CommentThread({ owner: "scope", target, onReply: jest.fn() })).find(n => n.type === "FlatList"); expect(list.props.ListEmptyComponent?.type).toBe(item.type); list.props.refreshControl.props.onRefresh(); expect(refetch).toHaveBeenCalledTimes(1);
    if (item.error) { list.props.ListHeaderComponent.props.onRetry(); expect(fetchNextPage).toHaveBeenCalledTimes(1); }
  }
});

test("access-denied response hides previously cached comments and blocks posting", () => {
  jest.mocked(useComments).mockReturnValue({ error: Object.assign(new Error("Forbidden"), { status: 403 }), data: { pages: [{ items: [{ comment_id: 31, content: "Private" }] }] } } as any);
  const nodes = elements(CommentThread({ owner: "scope", target, onReply: jest.fn(), draft: "Reply" })); expect(nodes.find(n => n.type === "FlatList").props.data).toEqual([]); expect(nodes.find(n => n.props?.title === "Gửi bình luận").props.disabled).toBe(true);
});

test("own comment edit/delete live in the ellipsis menu and edits save inline", () => {
  const mutate = jest.fn(); jest.mocked(useSocialWrite).mockReturnValue({ mutate, reset: jest.fn() } as any);
  expect(elements(row()).some(n => n.props?.title === "Sửa bình luận")).toBe(false);
  const menu = openMenu(elements(row())); expect(menu.map(o => o.label)).toEqual(["Chỉnh sửa bình luận", "Xóa bình luận"]); expect(menu[1]!.destructive).toBe(true);
  pick(menu, "Chỉnh sửa bình luận"); elements(row()).find(n => n.props?.label === "Sửa bình luận").props.onChangeText("Edited");
  elements(row()).find(n => n.props?.title === "Lưu bình luận").props.onPress(); expect(mutate).toHaveBeenCalledWith({ owner: "scope", action: { kind: "updateComment", target, comment: rowProps.comment, content: "Edited" } }, expect.any(Object));
  expect(elements(row()).some(n => n.props?.label === "Sửa bình luận")).toBe(true); mutate.mock.calls[0]![1].onSuccess(); expect(elements(row()).some(n => n.props?.label === "Sửa bình luận")).toBe(false); expect(router.push).not.toHaveBeenCalled();
});

test("other authors never get edit/delete while reply stays inline", () => {
  const onReply = jest.fn(); const props = { ...rowProps, comment: { ...rowProps.comment, author: { user_id: 99 } }, onReply };
  const nodes = elements(row(props)); expect(openMenu(nodes).map(o => o.label)).toEqual(["Báo cáo bình luận"]); nodes.find(n => n.props?.label === "Trả lời").props.onPress(); expect(onReply).toHaveBeenCalledWith(props.comment); expect(router.push).not.toHaveBeenCalled();
});

test("comment delete still requires confirmation and rejects a late action after logout", () => {
  const mutate = jest.fn(); jest.mocked(useSocialWrite).mockReturnValue({ mutate } as any);
  pick(openMenu(elements(row())), "Xóa bình luận"); expect(mutate).not.toHaveBeenCalled();
  jest.mocked(questionBankScope).mockReturnValue(null); jest.mocked(Alert.alert).mock.calls[0]![2]!.find(a => a.text === "Xóa")!.onPress!(); expect(mutate).not.toHaveBeenCalled();
});


test("switching sort resets the destination query and pagination dedupes by comment ID", () => {
  const sorter = () => elements(panel()).find(n => /^Đang xếp/.test(n.props?.accessibilityLabel ?? ""));
  expect(sorter().props.accessibilityLabel).toContain("mới nhất trước");
  sorter().props.onPress();
  expect(resetCommentSort).toHaveBeenLastCalledWith("scope", target, undefined, "oldest");
  expect(elements(panel()).find(n => n.type === CommentThread).props.sort).toBe("oldest");
  sorter().props.onPress();
  expect(resetCommentSort).toHaveBeenLastCalledWith("scope", target, undefined, "newest");

  state.resetState();
  jest.mocked(useComments).mockReturnValue({ data: { pages: [{ items: [{ comment_id: 1 }, { comment_id: 2 }] }, { items: [{ comment_id: 2 }, { comment_id: 3 }] }] } } as any);
  const thread = CommentThread({ owner: "scope", target, sort: "oldest", onReply: jest.fn() });
  expect(useComments).toHaveBeenLastCalledWith(target, undefined, "oldest", undefined, true);
  expect(elements(thread).find(n => n.type === "FlatList").props.data.map((item: any) => item.comment_id)).toEqual([1, 2, 3]);
});

test.each([false, true])("supports image-only root comments and replies, reply=%s", reply => {
  const mutate = jest.fn(), onDraftMediaChange = jest.fn();
  const url = "https://example.org/comment.png";
  jest.mocked(useSocialWrite).mockReturnValue({ mutate, reset: jest.fn() } as any);
  const nodes = elements(CommentThread({
    owner: "scope", target, parentId: reply ? 31 : undefined, parent: reply ? parent : undefined,
    onReply: jest.fn(), draftMedia: url, onDraftMediaChange,
  }));
  const attachment = nodes.find(n => n.type === "CommentImagePreview");
  expect(attachment.props.uri).toBe(url);
  attachment.props.onRemove();
  expect(onDraftMediaChange).toHaveBeenCalledWith("");
  const send = nodes.find(n => n.props?.title === "Gửi bình luận");
  expect(send.props.disabled).toBe(false);
  send.props.onPress();
  expect(mutate.mock.calls[0]![0].action).toMatchObject({ mediaUrl: url, content: "" });
});

test.each(["hidden", "deleted"] as const)("a %s row hides its media and text while keeping replies accessible", flag => {
  const props = { ...rowProps, comment: { ...rowProps.comment, [flag]: true, media_url: "https://example.org/private.png", reply_count: 1 } };
  const nodes = elements(row(props));
  expect(nodes.some(n => n.props?.children === "Original" || n.props?.uri === props.comment.media_url)).toBe(false);
  expect(nodes.some(n => n.props?.accessibilityLabel === "Tùy chọn bình luận")).toBe(false);
  expect(nodes.some(n => n.props?.accessibilityLabel === "Xem phản hồi (1)")).toBe(true);
});

test.each(["keep", "replace", "remove"] as const)("editing can %s the existing image", action => {
  const mutate = jest.fn();
  jest.mocked(useSocialWrite).mockReturnValue({ mutate, reset: jest.fn() } as any);
  const oldUrl = "https://example.org/old.png", newUrl = "https://example.org/new.png";
  const props = { ...rowProps, comment: { ...rowProps.comment, media_url: oldUrl } };
  pick(openMenu(elements(row(props))), "Chỉnh sửa bình luận");
  const attachment = elements(row(props)).find(n => n.type === "CommentAttachment");
  expect(attachment.props.uri).toBe(oldUrl);
  if (action === "replace") jest.mocked(useCommentUpload).mock.calls.at(-1)![1](newUrl);
  if (action === "remove") attachment.props.onRemove();
  elements(row(props)).find(n => n.props?.title === "Lưu bình luận").props.onPress();
  expect(mutate.mock.calls[0]![0].action.mediaUrl).toBe(action === "replace" ? newUrl : action === "remove" ? "" : undefined);
});

test("deleted and hidden comments disappear instead of leaving a placeholder line", () => {
  jest.mocked(useComments).mockReturnValue({ data: { pages: [{ items: [{ comment_id: 1, deleted: true }, { comment_id: 2, hidden: true }, { comment_id: 3, content: "Còn" }] }] } } as any);
  const list = elements(CommentThread({ owner: "scope", target, sort: "newest", onReply: jest.fn() })).find(n => n.type === "FlatList");
  expect(list.props.data.map((c: { comment_id: number }) => c.comment_id)).toEqual([3]);
});
