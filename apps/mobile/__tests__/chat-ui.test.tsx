jest.mock("react", () => ({ ...jest.requireActual("react"), useEffect: jest.fn(), useState: jest.fn((initial: unknown) => [typeof initial === "function" ? initial() : initial, jest.fn()]), useRef: (initial: unknown) => ({ current: initial }) }));
jest.mock("react-native", () => ({ FlatList: "FlatList", RefreshControl: "RefreshControl", Text: "Text", View: "View", Pressable: "Pressable", KeyboardAvoidingView: "KeyboardAvoidingView", Platform: { OS: "ios" }, AppState: { currentState: "active", addEventListener: jest.fn() }, Alert: { alert: jest.fn() } }));
jest.mock("react-native-safe-area-context", () => ({ SafeAreaView: "SafeAreaView" }));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), replace: jest.fn() }, useLocalSearchParams: () => ({ conversationId: "4" }), useIsFocused: () => true }));
jest.mock("@/components/ui", () => ({ AppButton: "AppButton", AppCard: "AppCard", AppTextInput: "AppTextInput", Avatar: "Avatar", EmptyState: "EmptyState", ErrorState: "ErrorState", Feedback: "Feedback", LoadingState: "LoadingState", ScreenContainer: "ScreenContainer" }));
jest.mock("@/components/AnimatedPopover", () => ({ AnimatedPopover: "AnimatedPopover" }));
jest.mock("@/features/social/PostImageGallery", () => ({ PostImageGallery: "PostImageGallery" }));
jest.mock("@/theme/useAppTheme", () => ({ useAppTheme: () => ({ colors: {}, typography: {} }) }));
jest.mock("@/demo", () => ({ DEMO_MODE: false }));
jest.mock("@/components/design", () => ({ Brand: "Brand", Icon: "Icon" }));
jest.mock("@/store/auth.store", () => ({ useAuthStore: () => 1 }));
jest.mock("../src/features/questionbank/selection.store", () => ({ questionBankScope: () => "scope" }));
jest.mock("../src/features/chat/queries", () => ({ useChatOwner: () => "scope", useChatMutation: jest.fn(), useConversations: jest.fn(), useMessages: jest.fn(), useMembers: jest.fn() }));
jest.mock("../src/features/chat/service", () => ({ chatError: (error: Error) => error.message }));
jest.mock("../src/features/chat/UserPicker", () => ({ UserPicker: "UserPicker" }));
jest.mock("@/store/network.store", () => ({ useNetworkStore: (selector: any) => selector({ online: true }) }));
jest.mock("../src/features/chat/attachments", () => ({ MAX_CHAT_ATTACHMENTS: 10, pickChatAttachments: jest.fn() }));
jest.mock("../src/features/chat/useRoomActivity", () => ({ useRoomActivity: () => ({ stop: jest.fn(), typing: jest.fn() }) }));
import { Alert } from "react-native";
import { router } from "expo-router";
import { useChatMutation, useConversations, useMembers, useMessages } from "../src/features/chat/queries";
import ConversationsScreen from "../src/features/chat/ConversationsScreen";
import RoomScreen from "../src/features/chat/RoomScreen";
import GroupScreen from "../src/features/chat/GroupScreen";
import { MessageBubble } from "../src/features/chat/components";
const mode = jest.requireMock<{ DEMO_MODE: boolean }>("@/demo");
function elements(node: any): any[] { if (node == null || typeof node !== "object") return []; if (Array.isArray(node)) return node.flatMap(elements); return [node, ...elements(node.props?.children)]; }
function expand(node: any) { return typeof node.type === "function" ? node.type(node.props) : node; }
function text(node: any): string { if (node == null || typeof node === "boolean") return ""; if (typeof node !== "object") return String(node); if (Array.isArray(node)) return node.map(text).join(""); return text(node.props?.children); }
beforeEach(() => { jest.clearAllMocks(); mode.DEMO_MODE = false; jest.mocked(useChatMutation).mockReturnValue({ mutate: jest.fn() } as any); });
test("conversation list distinguishes loading/empty/error and wires refresh/retry", () => {
  for (const state of [{ isPending: true, expected: "LoadingState" }, { isPending: false, expected: "EmptyState" }, { isPending: false, error: new Error("Offline"), expected: undefined }]) {
    const refetch = jest.fn(); jest.mocked(useConversations).mockReturnValue({ ...state, refetch, data: { pages: [{ items: [] }] } } as any);
    const list = elements(ConversationsScreen()).find(n => n.type === "FlatList"); expect(list.props.ListEmptyComponent?.type).toBe(state.expected); list.props.refreshControl.props.onRefresh(); expect(refetch).toHaveBeenCalledTimes(1);
    if (state.error) { elements(list.props.ListHeaderComponent).find(n => n.type === "ErrorState").props.onRetry(); expect(refetch).toHaveBeenCalledTimes(2); }
  }
});
test("conversation opening uses server conversation ID and next page is explicit", () => {
  const fetchNextPage = jest.fn(); jest.mocked(useConversations).mockReturnValue({ hasNextPage: true, fetchNextPage, data: { pages: [{ items: [{ conversation_id: 4, display_name: "Group", unread_count: 0, type: "GROUP" }] }] } } as any);
  const list = elements(ConversationsScreen()).find(n => n.type === "FlatList"); const row = list.props.renderItem({ item: list.props.data[0] });
  row.props.onPress(); expect(router.push).toHaveBeenCalledWith({ pathname: "/chat/room", params: { conversationId: "4" } });
  list.props.ListFooterComponent.props.onPress(); expect(fetchNextPage).toHaveBeenCalledTimes(1); expect(list.props.data[0].unread_count).toBe(0); expect(text(row)).not.toContain("chưa đọc");
});

test("chat shortcuts use icons only and preserve their real navigation destinations", () => {
  jest.mocked(useConversations).mockReturnValue({ data: { pages: [] } } as any);
  const list = elements(ConversationsScreen()).find(n => n.type === "FlatList"); const actions = elements(list.props.ListHeaderComponent);
  for (const [title, path] of [["Tạo nhóm chat", "/chat/create-group"], ["Tìm người để nhắn tin", "/social/people"], ["Kho trò chuyện ẩn / PIN", "/chat/hidden"]]) {
    const button = actions.find(n => n.props?.title === title); expect(button.props.iconOnly).toBe(true); button.props.onPress(); expect(router.push).toHaveBeenLastCalledWith(path);
  }
});
test("room does not send an empty draft or fabricate a delivered message", () => {
  jest.mocked(useMessages).mockReturnValue({ data: { pages: [{ conversation_id: 4, messages: [{ message_id: 9, sender_id: 2, content: "Server text" }] }] } } as any);
  const room = expand(RoomScreen()); const button = elements(room).find(n => n.props?.title === "Gửi tin nhắn"); expect(button.props.disabled).toBe(true);
  const list = elements(room).find(n => n.type === "FlatList"); expect(list.props.data).toHaveLength(1); expect(list.props.data[0].message_id).toBe(9);
});
test("only sender sees EVERYONE recall; delete confirmation precedes mutation", () => {
  const mutate = jest.fn(); jest.mocked(useChatMutation).mockReturnValue({ mutate } as any); jest.mocked(useMessages).mockReturnValue({ data: { pages: [] } } as any);
  const list = elements(expand(RoomScreen())).find(n => n.type === "FlatList");
  const own = elements(list.props.renderItem({ item: { message_id: 9, sender_id: 1 } })); const other = elements(list.props.renderItem({ item: { message_id: 10, sender_id: 2 } }));
  expect(other.some(n => n.props?.title === "Thu hồi tin của tôi")).toBe(false); own.find(n => n.props?.title === "Thu hồi tin của tôi").props.onPress(); expect(mutate).not.toHaveBeenCalled();
  jest.mocked(Alert.alert).mock.calls[0]![2]!.find(a => a.text === "Thu hồi")!.onPress!(); expect(mutate).toHaveBeenCalledWith({ owner: "scope", action: { kind: "deleteMessage", conversationId: 4, messageId: 9, scope: "EVERYONE" } });
});
test.each([["CHIEF", 2], ["VILLAGE_ELDER", 1], ["VILLAGER", 0]] as const)("%s removal controls match hierarchy", (role, count) => {
  jest.mocked(useMembers).mockReturnValue({ data: [{ user_id: 1, role }, { user_id: 2, role: "VILLAGE_ELDER" }, { user_id: 3, role: "VILLAGER" }] } as any);
  expect(elements(expand(GroupScreen())).filter(n => n.props?.title === "Xóa khỏi nhóm")).toHaveLength(count);
});
test("revoked message hides old content/media and never invents read receipt", () => {
  const result = MessageBubble({ message: { message_id: 9, revoked: true, content: "Private old text", media_urls: ["https://example.invalid/private.png"] }, viewerId: 1 });
  expect(text(result)).toContain("đã được thu hồi"); expect(text(result)).not.toContain("Private old text"); expect(text(result)).not.toContain("Đã đọc");
});
test("unavailable original cannot leak its cached preview through the quote UI", () => {
  const message = { message_id: 10, content: "Reply", reply_to_message: { message_id: 9, unavailable: true, sender_name: "Person", content_preview: "Private old text" } };
  const result = MessageBubble({ message, viewerId: 1 }); expect(text(result)).toContain("Tin gốc không còn khả dụng"); expect(text(result)).not.toContain("Private old text");
});
test("conversation preview respects a revoked last message even if server still sends old content", () => {
  jest.mocked(useConversations).mockReturnValue({ data: { pages: [{ items: [{ conversation_id: 4, last_message: { revoked: true, content: "Private old text" } }] }] } } as any);
  const list = elements(ConversationsScreen()).find(n => n.type === "FlatList"); const row = list.props.renderItem({ item: list.props.data[0] });
  expect(text(row)).toContain("Tin nhắn đã được thu hồi"); expect(text(row)).not.toContain("Private old text");
});
test("Demo list never renders fabricated conversations", () => {
  mode.DEMO_MODE = true; jest.mocked(useConversations).mockReturnValue({} as any); expect(elements(ConversationsScreen()).some(n => n.type === "FlatList")).toBe(false);
});
jest.mock("../src/features/chat/send", () => ({ sendChatMessage: jest.fn(), confirmMessageAttempt: jest.fn(), storedMessageAttempt: () => null, UnconfirmedMessageError: class extends Error {} }));
