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
jest.mock("@/theme/useAppTheme", () => ({ useAppTheme: () => ({ colors: {} }) }));
jest.mock("@/store/auth.store", () => ({ useAuthStore: () => 7 }));
jest.mock("../src/features/questionbank/selection.store", () => ({ questionBankScope: jest.fn(() => "scope") }));
jest.mock("../src/features/social/queries", () => ({ useComments: jest.fn(), useSocialWrite: jest.fn() }));
jest.mock("../src/features/social/components", () => ({ AuthorLine: "AuthorLine", SocialImage: "SocialImage" }));
jest.mock("../src/features/social/service", () => ({ socialError: (error: Error) => error.message }));
import { Alert } from "react-native";
import { router } from "expo-router";
import { questionBankScope } from "../src/features/questionbank/selection.store";
import { useComments, useSocialWrite } from "../src/features/social/queries";
import { CommentRow, CommentThread, CommentsPanel } from "../src/features/social/CommentsPanel";
const state = jest.requireMock<{ begin: () => void; resetState: () => void }>("react");
function elements(node: any): any[] { if (node == null || typeof node !== "object") return []; if (Array.isArray(node)) return node.flatMap(elements); return [node, ...elements(node.props?.children)]; }
function panel() { state.begin(); return CommentsPanel({ owner: "scope", postId: 11 }); }
const rowProps = { owner: "scope", postId: 11, comment: { comment_id: 31, content: "Original", author: { user_id: 7 } }, onReply: jest.fn() };
function row(props = rowProps) { state.begin(); return CommentRow(props); }
beforeEach(() => { state.resetState(); jest.clearAllMocks(); jest.mocked(questionBankScope).mockReturnValue("scope"); jest.mocked(useComments).mockReturnValue({ data: { pages: [{ items: [] }] }, refetch: jest.fn() } as any); jest.mocked(useSocialWrite).mockReturnValue({ mutate: jest.fn(), reset: jest.fn() } as any); });

test("reply navigation stays inside the panel and preserves the root draft", () => {
  const root = elements(panel()).find(n => n.type === CommentThread); root.props.onDraftChange("Draft on post"); root.props.onReply({ comment_id: 31, content: "Parent" });
  const reply = elements(panel()).find(n => n.type === CommentThread); expect(reply.props.parentId).toBe(31); expect(reply.props.draft).toBe(""); reply.props.onDraftChange("Reply draft");
  elements(panel()).find(n => n.props?.title === "Quay lại tất cả bình luận").props.onPress(); expect(elements(panel()).find(n => n.type === CommentThread).props.draft).toBe("Draft on post"); expect(router.push).not.toHaveBeenCalled();
});

test.each([undefined, 31])("comment submit uses the exact thread target %s and clears only after server success", parentId => {
  const mutate = jest.fn(), onDraftChange = jest.fn(); jest.mocked(useSocialWrite).mockReturnValue({ mutate, reset: jest.fn() } as any);
  const nodes = elements(CommentThread({ owner: "scope", postId: 11, parentId, onReply: jest.fn(), draft: "Reply", onDraftChange })); const send = nodes.find(n => n.props?.title === "Gửi bình luận"); send.props.onPress(); send.props.onPress();
  expect(mutate).toHaveBeenCalledTimes(1); expect(mutate).toHaveBeenCalledWith({ owner: "scope", action: { kind: "comment", postId: 11, parentId, content: "Reply" } }, expect.any(Object)); expect(onDraftChange).not.toHaveBeenCalled();
  mutate.mock.calls[0]![1].onSuccess(); expect(onDraftChange).toHaveBeenCalledWith(""); expect(router.push).not.toHaveBeenCalled();
});

test("overlong comments and callbacks from a prior session never submit", () => {
  const mutate = jest.fn(); jest.mocked(useSocialWrite).mockReturnValue({ mutate, reset: jest.fn() } as any);
  elements(CommentThread({ owner: "scope", postId: 11, onReply: jest.fn(), draft: Array(501).fill("word").join(" ") })).find(n => n.props?.title === "Gửi bình luận").props.onPress(); expect(mutate).not.toHaveBeenCalled();
  state.resetState(); jest.mocked(questionBankScope).mockReturnValue("other"); elements(CommentThread({ owner: "scope", postId: 11, onReply: jest.fn(), draft: "Content" })).find(n => n.props?.title === "Gửi bình luận").props.onPress(); expect(mutate).not.toHaveBeenCalled();
});

test("loading, empty, pagination retry and pull-to-refresh remain usable in the sheet", () => {
  for (const item of [{ isPending: true, type: "LoadingState" }, { isPending: false, type: "EmptyState" }, { isPending: false, error: new Error("Offline"), type: undefined }]) {
    state.resetState(); const refetch = jest.fn(), fetchNextPage = jest.fn(); jest.mocked(useComments).mockReturnValue({ ...item, isFetchNextPageError: true, hasNextPage: true, refetch, fetchNextPage, data: { pages: [{ items: [] }] } } as any);
    const list = elements(CommentThread({ owner: "scope", postId: 11, onReply: jest.fn() })).find(n => n.type === "FlatList"); expect(list.props.ListEmptyComponent?.type).toBe(item.type); list.props.refreshControl.props.onRefresh(); expect(refetch).toHaveBeenCalledTimes(1);
    if (item.error) { list.props.ListHeaderComponent.props.onRetry(); expect(fetchNextPage).toHaveBeenCalledTimes(1); }
  }
});

test("access-denied response hides previously cached comments and blocks posting", () => {
  jest.mocked(useComments).mockReturnValue({ error: Object.assign(new Error("Forbidden"), { status: 403 }), data: { pages: [{ items: [{ comment_id: 31, content: "Private" }] }] } } as any);
  const nodes = elements(CommentThread({ owner: "scope", postId: 11, onReply: jest.fn(), draft: "Reply" })); expect(nodes.find(n => n.type === "FlatList").props.data).toEqual([]); expect(nodes.find(n => n.props?.title === "Gửi bình luận").props.disabled).toBe(true);
});

test("own comment edit/delete live in the ellipsis menu and edits save inline", () => {
  const mutate = jest.fn(); jest.mocked(useSocialWrite).mockReturnValue({ mutate, reset: jest.fn() } as any);
  expect(elements(row()).some(n => n.props?.title === "Sửa bình luận")).toBe(false);
  elements(row()).find(n => n.props?.title === "Tùy chọn bình luận").props.onPress(); const menu = elements(row()); expect(menu.some(n => n.props?.title === "Xóa bình luận")).toBe(true);
  menu.find(n => n.props?.title === "Sửa bình luận").props.onPress(); elements(row()).find(n => n.props?.label === "Sửa bình luận").props.onChangeText("Edited");
  elements(row()).find(n => n.props?.title === "Lưu bình luận").props.onPress(); expect(mutate).toHaveBeenCalledWith({ owner: "scope", action: { kind: "updateComment", postId: 11, comment: rowProps.comment, content: "Edited", mediaUrl: "" } }, expect.any(Object));
  expect(elements(row()).some(n => n.props?.label === "Sửa bình luận")).toBe(true); mutate.mock.calls[0]![1].onSuccess(); expect(elements(row()).some(n => n.props?.label === "Sửa bình luận")).toBe(false); expect(router.push).not.toHaveBeenCalled();
});

test("other authors never get edit/delete while reply stays inline", () => {
  const onReply = jest.fn(); const props = { ...rowProps, comment: { ...rowProps.comment, author: { user_id: 99 } }, onReply };
  const nodes = elements(row(props)); expect(nodes.some(n => n.props?.title === "Tùy chọn bình luận")).toBe(false); nodes.find(n => n.props?.title === "Trả lời").props.onPress(); expect(onReply).toHaveBeenCalledWith(props.comment); expect(router.push).not.toHaveBeenCalled();
});

test("comment delete still requires confirmation and rejects a late action after logout", () => {
  const mutate = jest.fn(); jest.mocked(useSocialWrite).mockReturnValue({ mutate } as any);
  elements(row()).find(n => n.props?.title === "Tùy chọn bình luận").props.onPress(); elements(row()).find(n => n.props?.title === "Xóa bình luận").props.onPress(); expect(mutate).not.toHaveBeenCalled();
  jest.mocked(questionBankScope).mockReturnValue(null); jest.mocked(Alert.alert).mock.calls[0]![2]!.find(a => a.text === "Xóa")!.onPress!(); expect(mutate).not.toHaveBeenCalled();
});

