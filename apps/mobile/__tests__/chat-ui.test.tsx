jest.mock("../src/components/BackToTop", () => ({ useBackToTop: () => ({ ref: { current: null }, onScroll: jest.fn(), show: false, scrollTop: jest.fn() }), BackToTopButton: "BackToTopButton" }));
jest.mock("react", () => {
  const cells: any[] = []; let cursor = 0;
  const cell = (value: any) => { const index = cursor++; if (!(index in cells)) cells[index] = typeof value === "function" ? value() : value; return index; };
  return { ...jest.requireActual("react"), begin: () => { cursor = 0; }, reset: () => { cursor = 0; cells.length = 0; }, useEffect: jest.fn(), useMemo: (compute: () => unknown) => compute(),
    useState: (initial: any) => { const index = cell(initial); return [cells[index], (value: any) => { cells[index] = typeof value === "function" ? value(cells[index]) : value; }]; }, useRef: (initial: any) => cells[cell({ current: initial })] };
});
jest.mock("react-native", () => ({ ActivityIndicator: "ActivityIndicator", FlatList: "FlatList", RefreshControl: "RefreshControl", ScrollView: "ScrollView", TextInput: "TextInput", Text: "Text", View: "View", Pressable: "Pressable", KeyboardAvoidingView: "KeyboardAvoidingView", Platform: { OS: "ios" }, AppState: { currentState: "active", addEventListener: jest.fn() }, Alert: { alert: jest.fn() },
  Modal: "Modal", AccessibilityInfo: { isReduceMotionEnabled: () => Promise.resolve(true) }, useWindowDimensions: () => ({ width: 390, height: 844 }), PanResponder: { create: () => ({ panHandlers: {} }) },
  Animated: { View: "AnimatedView", Value: class { setValue() {} stopAnimation() {} interpolate() { return 0; } }, spring: () => ({ start: () => {} }), timing: () => ({ start: (done?: () => void) => done?.() }) } }));
jest.mock("expo-image", () => ({ Image: "PrivateImage" }));
jest.mock("../src/features/chat/hidden-vault", () => ({ useHiddenVault: () => mockVault, isHiddenVaultOpen: () => false, leaveHiddenRoom: jest.fn() }));
const mockRoute: { conversationId: string; vault?: string } = { conversationId: "4" };
const mockVault = { owner: null as string | null, knownHidden: {} as Record<number, true> };
jest.mock("react-native-safe-area-context", () => ({ SafeAreaView: "SafeAreaView", useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }) }));
jest.mock("react-native-reanimated", () => ({
  __esModule: true,
  default: { View: "ReanimatedView" },
  useAnimatedKeyboard: () => ({ height: { value: 0 }, state: { value: 0 } }),
  useAnimatedStyle: (fn: () => unknown) => fn(),
}));
jest.mock("expo-router", () => ({ useScrollToTop: jest.fn(), Stack: { Screen: "StackScreen" }, router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) }, useLocalSearchParams: () => mockRoute, useIsFocused: () => true }));
jest.mock("@/components/ui", () => ({ AppButton: "AppButton", AppCard: "AppCard", AppTextInput: "AppTextInput", Avatar: "Avatar", EmptyState: "EmptyState", ErrorState: "ErrorState", Feedback: "Feedback", LoadingState: "LoadingState", ScreenContainer: "ScreenContainer" }));
jest.mock("@/components/AnimatedPopover", () => ({ AnimatedPopover: "AnimatedPopover" }));
jest.mock("@/features/social/PostImageGallery", () => ({ PostImageGallery: "PostImageGallery" }));
jest.mock("@/theme/useAppTheme", () => ({ useAppTheme: () => ({ colors: {}, typography: {} }) }));
jest.mock("@/components/design", () => ({ Brand: "Brand", Icon: "Icon" }));
jest.mock("@/store/auth.store", () => ({ useAuthStore: () => 1 }));
jest.mock("../src/features/questionbank/selection.store", () => ({ questionBankScope: () => "scope" }));
jest.mock("../src/features/chat/queries", () => ({ useChatOwner: () => "scope", useChatMutation: jest.fn(), useConversations: jest.fn(), useHiddenConversations: () => ({}), useChatPresence: jest.fn(), useGroupCandidates: jest.fn(), useGroupInvitations: jest.fn(), useVisibleConversation: jest.fn(), useMessages: jest.fn(), useMembers: jest.fn() }));
jest.mock("@/features/profile/hooks", () => ({ useMyProfile: jest.fn() }));
jest.mock("../src/features/chat/service", () => ({ chatError: (error: Error) => error.message }));
jest.mock("@/features/social/media", () => ({ pickAndUploadGroupAvatar: jest.fn() }));
jest.mock("@/api/query-client", () => ({ queryClient: { getQueryData: jest.fn() } }));
jest.mock("@/store/network.store", () => ({ useNetworkStore: (selector: any) => selector({ online: true }) }));
jest.mock("../src/features/chat/attachments", () => ({ MAX_CHAT_ATTACHMENTS: 10, pickChatAttachments: jest.fn() }));
jest.mock("../src/features/chat/useRoomActivity", () => ({ useRoomActivity: () => ({ stop: jest.fn(), typing: jest.fn() }) }));
const mockConnection = { owner: "scope", state: "connected" };
jest.mock("../src/features/chat/connection.store", () => ({ useChatConnection: (selector?: any) => selector ? selector(mockConnection) : mockConnection, useChatForeground: () => true }));
jest.mock("../src/features/chat/realtime.adapter", () => ({ chatRealtimeAdapter: { reconnect: jest.fn() } }));
jest.mock("../src/features/social/SocialSheet", () => ({ SocialSheet: "SocialSheet" }));
import { chatDayLabel } from "@/utils/date-time";
import { PostVideo } from "@/features/social/PostVideo";
import { Alert } from "react-native";
import { scheduleUndoable } from "@/store/undo.store";
import { useEffect } from "react";
import { router } from "expo-router";
import { useChatMutation, useChatPresence, useConversations, useGroupCandidates, useGroupInvitations, useMembers, useMessages, useVisibleConversation } from "../src/features/chat/queries";
import ConversationsScreen from "../src/features/chat/ConversationsScreen";
import HiddenChatsScreen from "../src/features/chat/HiddenChatsScreen";
import { useMyProfile } from "@/features/profile/hooks";
import RoomScreen from "../src/features/chat/RoomScreen";
import GroupInvitationsScreen from "../src/features/chat/GroupInvitationsScreen";
import GroupScreen from "../src/features/chat/GroupScreen";
import { ConnectionStatus, MessageBubble } from "../src/features/chat/components";
import { chatRealtimeAdapter } from "../src/features/chat/realtime.adapter";
import * as roomComposer from "../src/features/chat/useRoomComposer";
import * as outbox from "../src/features/chat/outbox";
import { DirectChatButton } from "../src/features/chat/DirectChatButton";
import { ComposerBar } from "../src/features/chat/ComposerBar";
import { MessageMenu, messageActions } from "../src/features/chat/MessageMenu";
import CreateGroupScreen from "../src/features/chat/CreateGroupScreen";
import { GroupInfoEditor } from "../src/features/chat/GroupInfoEditor";
import { UserPicker } from "../src/features/chat/UserPicker";
const hooks = jest.requireMock<{ begin: () => void; reset: () => void }>("react");
function elements(node: any): any[] { if (node == null || typeof node !== "object") return []; if (Array.isArray(node)) return node.flatMap(elements); return [node, ...elements(node.props?.children), ...(node.type === ComposerBar ? elements(ComposerBar(node.props)) : [])]; }
function expand(node: any) { hooks.begin(); const result = typeof node.type === "function" ? node.type(node.props) : node; if (typeof result.type === "function" && result.type.name === "Room") { hooks.begin(); return result.type(result.props); } return result; }
function text(node: any): string { if (node == null || typeof node === "boolean") return ""; if (typeof node !== "object") return String(node); if (Array.isArray(node)) return node.map(text).join(""); return text(node.props?.children); }
beforeEach(() => { hooks.reset(); jest.clearAllMocks(); delete mockRoute.vault; mockVault.owner = null; mockVault.knownHidden = {}; jest.mocked(useVisibleConversation).mockReturnValue({ data: true, isFetchedAfterMount: true } as any); mockConnection.state = "connected"; mockConnection.owner = "scope"; jest.mocked(router.canGoBack).mockReturnValue(true); jest.mocked(useChatMutation).mockReturnValue({ mutate: jest.fn() } as any); });

test.each([
  [false, ["Cài PIN"], ["PIN mới"]],
  [true, ["Mở khóa", "Đổi PIN"], ["PIN hiện tại"]],
  [undefined, [], []],
] as const)("the vault only offers actions that match PIN configuration %s", (configured, actions, fields) => {
  jest.mocked(useMyProfile).mockReturnValue({ data: { hidden_chat_pin_configured: configured } } as any);
  const tree = elements(expand(HiddenChatsScreen()));
  expect(tree.filter(node => node.type === "AppButton").map(node => node.props.title)).toEqual(actions);
  expect(tree.filter(node => node.type?.name === "PinDots").map(node => node.props.label)).toEqual(fields);
});

test("compact direct chat reports errors to its parent instead of squeezing feedback into the button column", () => {
  const onFeedback = jest.fn();
  jest.mocked(useChatMutation).mockReturnValue({ error: new Error("Server explanation"), variables: { owner: "scope", action: { kind: "direct", targetUserId: 2 } } } as any);
  const tree = DirectChatButton({ owner: "scope", userId: 2, compact: true, onFeedback });
  jest.mocked(useEffect).mock.calls.at(-1)![0]();
  expect(onFeedback).toHaveBeenCalledWith({ owner: "scope", userId: 2, tone: "error", message: "Server explanation" });
  expect(elements(tree).some(node => node.type === "Feedback")).toBe(false);
});

test.each([{ owner: "scope", targetUserId: 3 }, { owner: "other-session", targetUserId: 2 }])("direct chat does not show another target/session's error: %j", variables => {
  const onFeedback = jest.fn();
  jest.mocked(useChatMutation).mockReturnValue({ error: new Error("Old error"), variables: { owner: variables.owner, action: { kind: "direct", targetUserId: variables.targetUserId } } } as any);
  const tree = DirectChatButton({ owner: "scope", userId: 2, compact: true, onFeedback });
  jest.mocked(useEffect).mock.calls.at(-1)![0](); expect(onFeedback).toHaveBeenCalledWith(null);
  expect(elements(tree).some(node => node.props?.message === "Old error")).toBe(false);
});

test("direct chat still creates only once on tap and opens only a real returned conversation", () => {
  const mutate = jest.fn(), onFeedback = jest.fn(); jest.mocked(useChatMutation).mockReturnValue({ mutate } as any);
  const button = elements(DirectChatButton({ owner: "scope", userId: 2, compact: true, onFeedback })).find(node => node.type === "AppButton");
  button.props.onPress(); button.props.onPress(); expect(mutate).toHaveBeenCalledTimes(1); expect(onFeedback).toHaveBeenCalledWith(null); expect(router.push).not.toHaveBeenCalled();
  expect(mutate.mock.calls[0][0]).toEqual({ owner: "scope", action: { kind: "direct", targetUserId: 2 } });
  mutate.mock.calls[0][1].onSuccess({ kind: "direct", data: { conversation_id: 4 } });
  expect(router.push).toHaveBeenCalledWith({ pathname: "/chat/room", params: { conversationId: "4" } });
});
test("conversation list distinguishes loading/empty/error and wires refresh/retry", () => {
  for (const state of [{ isPending: true, expected: "LoadingState" }, { isPending: false, expected: "EmptyState" }, { isPending: false, error: new Error("Offline"), expected: undefined }]) {
    const refetch = jest.fn(); jest.mocked(useConversations).mockReturnValue({ ...state, refetch, data: { pages: [{ items: [] }] } } as any);
    const list = elements(ConversationsScreen()).find(n => n.type === "FlatList"); expect(list.props.ListEmptyComponent?.type).toBe(state.expected); list.props.refreshControl.props.onRefresh(); expect(refetch).toHaveBeenCalledTimes(1);
    if (state.error) { elements(list.props.ListHeaderComponent).find(n => n.type === "ErrorState").props.onRetry(); expect(refetch).toHaveBeenCalledTimes(2); }
  }
});
test("the inbox requests presence for visible direct chats and shows only confirmed active peers", () => {
  const items = [
    { conversation_id: 4, type: "DIRECT" }, { conversation_id: 5, type: "GROUP" },
    { conversation_id: 6, type: "DIRECT" }, { conversation_id: 7, type: "DIRECT" },
    { conversation_id: 8, type: "DIRECT", hidden_at: "2026-11-20T00:00:00Z" },
  ];
  jest.mocked(useConversations).mockReturnValue({ data: { pages: [{ items }] } } as any);
  jest.mocked(useChatPresence).mockReturnValue([{ conversation_id: 4, active: true }, { conversation_id: 6, active: false }]);
  const renderList = () => {
    hooks.begin();
    return elements(ConversationsScreen()).find(node => node.type === "FlatList");
  };
  const list = renderList();
  list.props.onViewableItemsChanged({ viewableItems: items.map(item => ({ item, isViewable: item.conversation_id !== 7 })) });
  const updated = renderList();
  expect(useChatPresence).toHaveBeenLastCalledWith([4, 6]);
  expect(updated.props.data.map((item: any) => updated.props.renderItem({ item }).props.accessibilityLabel.includes("Đang hoạt động"))).toEqual([true, false, false, false]);
});
test("the inbox stacks conversations by last message and displays only the time beside the name", () => {
  const last = { created_at: "2026-12-02T12:35:00", content: "Tin mới" };
  jest.mocked(useConversations).mockReturnValue({ data: { pages: [{ items: [
    { conversation_id: 3, updated_at: "2026-12-03T09:12:00", last_message: { created_at: "2026-11-27T08:00:00" } },
    { conversation_id: 4, display_name: "An", unread_count: 101, last_message: last },
  ] }] } } as any);
  const list = elements(ConversationsScreen()).find(n => n.type === "FlatList");
  expect(list.props.data.map((item: any) => item.conversation_id)).toEqual([4, 3]);
  const row = list.props.renderItem({ item: list.props.data[0] });
  expect(elements(row).some(node => node.type === "View" && Array.isArray(node.props.children)
    && node.props.children.map(text).join(" ") === "An 12:35")).toBe(true);
  expect(text(row)).toContain("Tin mới");
  expect(text(row)).toContain("99+");
  expect(text(row)).not.toContain("02/12/2026");
});

test("creating a group places the round avatar before the name and suggests eligible recent chat partners below search", () => {
  const draft = expand(CreateGroupScreen());
  const editor = elements(draft).find(node => node.type === GroupInfoEditor);
  hooks.reset();
  const form = elements(GroupInfoEditor(editor.props));
  const avatar = form.find(node => node.props?.accessibilityLabel === "Chọn ảnh đại diện nhóm");
  expect(elements(avatar).some(node => node.props?.style?.borderRadius === 42)).toBe(true);
  expect(form.indexOf(avatar)).toBeLessThan(form.findIndex(node => node.props?.label === "Tên nhóm"));
  const picker = form.find(node => node.type === UserPicker);
  expect(picker.props.showSuggestions).toBe(true);
  jest.mocked(useConversations).mockReturnValue({ data: { pages: [{ items: [
    { conversation_id: 8, type: "DIRECT", display_name: "Bình", display_avatar_url: "b", last_message: { created_at: "2026-12-01T09:00:00Z" } },
    { conversation_id: 7, type: "DIRECT", display_name: "An", display_avatar_url: "a", last_message: { created_at: "2026-12-02T09:00:00Z" } },
  ] }] } } as any);
  jest.mocked(useGroupCandidates).mockReturnValue({ data: { pages: [{ items: [
    { user_id: 4, full_name: "Chi", friend: true },
    { user_id: 5, full_name: "Bình", avatar_url: "b", following: true },
    { user_id: 6, full_name: "An", avatar_url: "a", friend: true },
    { user_id: 7, full_name: "Không đủ điều kiện" },
  ] }] } } as any);
  hooks.reset();
  const suggestions = UserPicker({ ...picker.props, onChange: jest.fn() });
  expect(text(suggestions)).toContain("Gợi ý thành viên");
  expect(elements(suggestions).filter(node => node.props.user).map(node => node.props.user.user_id)).toEqual([6, 5, 4]);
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
  const room = expand(RoomScreen()); expect(elements(room).some(n => n.props?.title === "Gửi tin nhắn")).toBe(false);
  expect(elements(room).some(n => n.props?.accessibilityLabel === "Gửi biểu tượng thích")).toBe(true);
  const list = elements(room).find(n => n.type === "FlatList"); expect(list.props.data).toHaveLength(1); expect(list.props.data[0].message_id).toBe(9);
});

test("the inverted room stacks adjacent bubbles from the same sender and separates distant messages", () => {
  jest.mocked(useMessages).mockReturnValue({ data: { pages: [{ conversation_type: "GROUP", messages: [
    { message_id: 44, sender_id: 2, created_at: "2026-12-02T10:32:00Z" },
    { message_id: 43, sender_id: 2, created_at: "2026-12-02T10:30:00Z" },
    { message_id: 42, sender_id: 2, created_at: "2026-12-02T08:00:00Z" },
    { message_id: 41, sender_id: 3, created_at: "2026-12-02T07:59:00Z" },
  ] }] } } as any);
  const list = elements(expand(RoomScreen())).find(node => node.type === "FlatList");
  expect(list.props.data.map((item: any, index: number) => {
    const { joinedAbove, joinedBelow } = list.props.renderItem({ item, index }).props;
    return [joinedAbove, joinedBelow];
  })).toEqual([[true, false], [false, true], [false, false], [false, false]]);
});

test("the room shows one shared date above each day, even when an older page extends it", () => {
  const latest = { message_id: 45, sender_id: 2, created_at: "2026-12-02T00:03:00", content: "Tin mới" };
  const sameDay = { message_id: 44, sender_id: 2, created_at: "2026-12-02T00:01:00" };
  const previousDay = { message_id: 42, sender_id: 2, created_at: "2026-12-01T23:59:00" };
  const render = (pages: object[]) => {
    jest.mocked(useMessages).mockReturnValue({ data: { pages } } as any);
    const list = elements(expand(RoomScreen())).find(node => node.type === "FlatList");
    return list.props.data.map((item: any, index: number) => list.props.renderItem({ item, index }).props);
  };
  const dec2 = chatDayLabel(latest.created_at), dec1 = chatDayLabel(previousDay.created_at);
  expect(dec2).not.toBe(dec1);
  expect(render([{ messages: [latest] }])[0].dayLabel).toBe(`${dec2} lúc 00:03`);
  const rows = render([{ messages: [latest] }, { messages: [sameDay, { message_id: 43 }, previousDay] }]);
  expect(rows.map((row: any) => row.dayLabel)).toEqual([undefined, `${dec2} lúc 00:01`, undefined, `${dec1} lúc 23:59`]);
  hooks.reset(); const bubble = elements(MessageBubble({ ...rows[1], joinedBelow: false, message: { ...sameDay, content: "Tin đầu ngày" } }));
  const heading = bubble.find(node => node.props?.accessibilityRole === "header");
  expect(text(heading)).toBe(`${dec2} lúc 00:01`);
  expect(bubble.indexOf(heading)).toBeLessThan(bubble.findIndex(node => node.type === "Pressable"));
  hooks.reset(); const midnight = render([{ messages: [sameDay, previousDay] }]);
  expect(midnight[0].joinedAbove).toBe(false);
  expect(midnight[1].joinedBelow).toBe(false);
});

test("empty/loading states remain upright while actual chat rows keep newest messages at the bottom", () => {
  for (const isPending of [true, false]) {
    jest.mocked(useMessages).mockReturnValue({ isPending, data: { pages: [{ conversation_type: "DIRECT", messages: [] }] } } as any);
    const list = elements(expand(RoomScreen())).find(node => node.type === "FlatList");
    expect(list.props.inverted).toBe(false); expect(list.props.ListEmptyComponent.type).toBe(isPending ? "LoadingState" : "EmptyState");
  }
  jest.mocked(useMessages).mockReturnValue({ data: { pages: [{ conversation_type: "DIRECT", messages: [{ message_id: 9, content: "Server" }] }] } } as any);
  expect(elements(expand(RoomScreen())).find(node => node.type === "FlatList").props.inverted).toBe(true);
});

test("send waits for the current owner's connected socket while preserving an editable draft", () => {
  const send = jest.fn(), change = jest.fn(), reply = jest.fn();
  const spy = jest.spyOn(roomComposer, "useRoomComposer").mockReturnValue({ draft: "Hello", attachments: [], send, change, reply } as any);
  const queue = jest.spyOn(outbox, "queueMessage").mockImplementation(() => {});
  jest.mocked(useMessages).mockReturnValue({ data: { pages: [{ conversation_type: "DIRECT", messages: [] }] } } as any);
  try {
    for (const state of ["connecting", "disconnected", "error"]) {
      mockConnection.state = state;
      const room = elements(expand(RoomScreen())); const button = room.find(node => node.props?.title === "Gửi tin nhắn");
      expect(button.props.disabled).toBe(true); button.props.onPress(); expect(send).not.toHaveBeenCalled();
      expect(room.find(node => node.type === "TextInput").props).toMatchObject({ value: "Hello", editable: true });
    }
    mockConnection.state = "connected"; mockConnection.owner = "other-session";
    expect(elements(expand(RoomScreen())).find(node => node.props?.title === "Gửi tin nhắn").props.disabled).toBe(true);
    mockConnection.owner = "scope";
    const button = elements(expand(RoomScreen())).find(node => node.props?.title === "Gửi tin nhắn"); expect(button.props.disabled).toBe(false); button.props.onPress();
    // Text shows at once (queued and confirmed in the background) and the box is cleared for the next message.
    expect(queue).toHaveBeenCalledWith(expect.any(Number), "Hello", undefined); expect(change).toHaveBeenCalledWith(""); expect(send).not.toHaveBeenCalled();
  } finally { spy.mockRestore(); queue.mockRestore(); }
});

test("reconnect is explicit and never submits or clears a draft", () => {
  mockConnection.state = "disconnected"; jest.mocked(useMessages).mockReturnValue({ data: { pages: [] } } as any);
  const connection = elements(expand(RoomScreen())).find(node => node.type === ConnectionStatus);
  const reconnect = elements(ConnectionStatus(connection.props)).find(node => node.props?.title === "Kết nối lại tin nhắn");
  expect(reconnect.props.disabled).toBe(false); reconnect.props.onPress(); expect(chatRealtimeAdapter.reconnect).toHaveBeenCalledTimes(1);
});

test("chat toolbar uses accessible icons and supplies a back arrow for a room entered from Profile", () => {
  jest.mocked(useMessages).mockReturnValue({ data: { pages: [{ conversation_type: "DIRECT", messages: [] }] } } as any);
  const nodes = elements(expand(RoomScreen()));
  expect(nodes.find(node => node.props?.title === "Tùy chọn hội thoại").props.iconOnly).toBe(true);
  expect(nodes.find(node => node.props?.title === "Đồng bộ lịch sử")).toBeUndefined();
  const back = nodes.find(node => node.type === "StackScreen").props.options.headerLeft(); expect(back.props.iconOnly).toBe(true); back.props.onPress(); expect(router.back).toHaveBeenCalledTimes(1);
  jest.mocked(router.canGoBack).mockReturnValue(false); back.props.onPress(); expect(router.replace).toHaveBeenCalledWith("/chat");
});
test("only sender sees EVERYONE recall; delete confirmation precedes mutation", async () => {
  const mutate = jest.fn(), mutateAsync = jest.fn(async () => ({})); jest.mocked(useChatMutation).mockReturnValue({ mutate, mutateAsync } as any); jest.mocked(useMessages).mockReturnValue({ data: { pages: [{ messages: [{ message_id: 9, sender_id: 1 }, { message_id: 10, sender_id: 2 }] }] } } as any);
  const list = elements(expand(RoomScreen())).find(n => n.type === "FlatList");
  const own = list.props.renderItem({ item: { message_id: 9, sender_id: 1 } });
  expect(elements(own).some(n => n.props?.title === "Thu hồi tin của tôi")).toBe(false);
  expect(messageActions({ message_id: 10, sender_id: 2 }, 1)).not.toContain("recall"); own.props.onMenu();
  const menu = elements(expand(RoomScreen())).find(node => node.type === MessageMenu); menu.props.onClose(); menu.props.onAction("recall"); expect(mutate).not.toHaveBeenCalled(); expect(mutateAsync).not.toHaveBeenCalled();
  const undoable = jest.mocked(scheduleUndoable).mock.calls[0]![0]; expect(undoable).toMatchObject({ key: "message:9:EVERYONE", label: "Đã thu hồi tin nhắn" });
  await undoable.commit(); expect((mutateAsync.mock.calls[0] as unknown[])[0]).toEqual({ owner: "scope", action: { kind: "deleteMessage", conversationId: 4, messageId: 9, scope: "EVERYONE" } });
});

test("message menu waits for sheet dismissal before running an action, without duplicate actions", () => {
  const onAction = jest.fn(), onClose = jest.fn();
  const render = () => { hooks.begin(); return MessageMenu({ message: { message_id: 9, sender_id: 1, content: "Hello" }, viewerId: 1, replyDisabled: false, onAction, onClose }); };
  hooks.reset(); expect(elements(render()).map(node => node.props?.label).filter(Boolean)).toEqual(["Trả lời", "Sao chép", "Gỡ"]);
  elements(render()).find(node => node.props?.label === "Gỡ").props.onPress();
  const menu = render(); const recall = elements(menu.props.children).find(node => node.type?.name === "RemoveChoices");
  const renderedChoices = recall.type(recall.props);
  expect(text(renderedChoices)).toContain("Thu hồi tin nhắn");
  expect(text(renderedChoices)).toContain("Gỡ ở phía bạn");
  expect(text(renderedChoices)).not.toContain("Bạn muốn gỡ tin nhắn này ở phía ai?");
  expect(text(renderedChoices)).not.toContain("Hủy");
  recall.props.onPick("recall"); recall.props.onPick("recall");
  expect(onAction).not.toHaveBeenCalled(); expect(onClose).not.toHaveBeenCalled(); menu.props.onClose(); menu.props.onClose();
  expect(onAction).toHaveBeenCalledTimes(1); expect(onAction).toHaveBeenCalledWith("recall");
});

test("revoked messages offer only local hiding; a changed server record cannot be recalled from an old confirmation", async () => {
  expect(messageActions({ message_id: 9, sender_id: 1, revoked: true, content: "Old private content" }, 1)).toEqual(["hide"]);
  const mutate = jest.fn(); jest.mocked(useChatMutation).mockReturnValue({ mutate } as any);
  jest.mocked(useMessages).mockReturnValue({ data: { pages: [{ messages: [{ message_id: 9, sender_id: 1 }] }] } } as any);
  elements(expand(RoomScreen())).find(node => node.type === "FlatList").props.renderItem({ item: { message_id: 9, sender_id: 1 } }).props.onMenu();
  elements(expand(RoomScreen())).find(node => node.type === MessageMenu).props.onAction("recall");
  jest.mocked(useMessages).mockReturnValue({ data: { pages: [{ messages: [{ message_id: 9, sender_id: 1, revoked: true }] }] } } as any); expand(RoomScreen());
  await expect(jest.mocked(scheduleUndoable).mock.calls[0]![0].commit()).resolves.toBe(false); expect(mutate).not.toHaveBeenCalled();
});

test("composer splits gallery (images/videos) and plus (other files like GIF) with icon-only send", () => {
  const attach = jest.fn(), send = jest.fn();
  const spy = jest.spyOn(roomComposer, "useRoomComposer").mockReturnValue({ draft: "Hello", attachments: [], attach, send, confirmed: true } as any);
  jest.mocked(useMessages).mockReturnValue({ data: { pages: [{ messages: [] }] } } as any);
  try {
    elements(expand(RoomScreen())).find(node => node.props?.title === "Hiện công cụ đính kèm").props.onPress();
    const nodes = elements(expand(RoomScreen()));
    const gallery = nodes.find(node => node.props?.title === "Chọn ảnh hoặc video");
    expect(gallery.props.iconOnly).toBe(true);
    expect(gallery.props.icon).toBe("image");
    gallery.props.onPress();
    expect(attach).toHaveBeenCalledWith("MEDIA");

    const other = nodes.find(node => node.props?.title === "Đính kèm tệp khác");
    expect(other.props.iconOnly).toBe(true);
    expect(other.props.icon).toBe("plus");
    other.props.onPress();
    const withSheet = elements(expand(RoomScreen()));
    const sheet = withSheet.find(node => node.type === "SocialSheet");
    expect(sheet.props.compact).toBe(true);
    const gifOption = withSheet.find(node => node.props?.accessibilityLabel === "Chọn GIF");
    gifOption.props.onPress();
    expect(attach).not.toHaveBeenCalledWith("GIF");
    elements(expand(RoomScreen())).find(node => node.type === "SocialSheet").props.onClose();
    expect(attach).toHaveBeenCalledWith("GIF");

    expect(nodes.find(node => node.props?.title === "Gửi tin nhắn").props.iconOnly).toBe(true);
    expect(nodes.some(node => node.props?.message === "Đã xác nhận tin nhắn trong lịch sử backend.")).toBe(false);
  } finally { spy.mockRestore(); }
});
test.each([["CHIEF", 2], ["VILLAGE_ELDER", 1], ["VILLAGER", 0]] as const)("%s removal controls match hierarchy", (role, count) => {
  jest.mocked(useMembers).mockReturnValue({ data: [{ user_id: 1, role }, { user_id: 2, role: "VILLAGE_ELDER" }, { user_id: 3, role: "VILLAGER" }] } as any);
  const group = () => elements(expand(GroupScreen()));
  const rows = () => group().filter(n => n.type === "Pressable" && n.props.accessibilityState?.expanded !== undefined);
  let removable = 0;
  rows().forEach((_, i) => { rows()[i]!.props.onPress(); if (group().some(n => n.props?.title === "Xóa khỏi nhóm")) removable++; });
  expect(removable).toBe(count);
  expect(group().some(n => n.props?.title === "Xóa khỏi nhóm")).toBe(count > 0);
});
test("revoked message hides old content/media and never invents read receipt", () => {
  const result = MessageBubble({ message: { message_id: 9, revoked: true, content: "Private old text", media_urls: ["https://example.invalid/private.png"] }, viewerId: 1 });
  expect(text(result)).toContain("đã thu hồi một tin nhắn"); expect(text(result)).not.toContain("Private old text"); expect(text(result)).not.toContain("Đã đọc");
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
test("an empty conversation response shows the empty state without sample rows", () => {
  jest.mocked(useConversations).mockReturnValue({ data: { pages: [{ items: [] }] } } as any);
  const list = elements(ConversationsScreen()).find(n => n.type === "FlatList");
  expect(list.props.data).toEqual([]);
  expect(list.props.ListEmptyComponent.props.title).toBe("Chưa có hội thoại");
});
jest.mock("../src/features/chat/send", () => ({ sendChatMessage: jest.fn(), confirmMessageAttempt: jest.fn(), storedMessageAttempt: () => null, UnconfirmedMessageError: class extends Error {} }));

test("invitation screen excludes expired rows and opens the conversation ID only after acceptance", () => {
  const mutate = jest.fn();
  jest.mocked(useChatMutation).mockReturnValue({ mutate } as any);
  jest.mocked(useGroupInvitations).mockReturnValue({ data: { pages: [{ items: [
    { invitation_id: 17, group_name: "Current group", expires_at: new Date(Date.now() + 60_000).toISOString() },
    { invitation_id: 19, group_name: "Expired group", expires_at: new Date(Date.now() - 60_000).toISOString() },
  ] }] } } as any);
  const tree = expand(GroupInvitationsScreen());
  expect(text(tree)).toContain("Current group"); expect(text(tree)).not.toContain("Expired group");
  elements(tree).find(node => node.props?.title === "Chấp nhận").props.onPress();
  expect(mutate.mock.calls[0]![0]).toEqual({ owner: "scope", action: { kind: "acceptInvitation", invitationId: 17 } });
  expect(router.replace).not.toHaveBeenCalled();
  mutate.mock.calls[0]![1].onSuccess({ kind: "acceptInvitation", data: { conversation_id: 42 } });
  expect(router.replace).toHaveBeenCalledWith({ pathname: "/chat/room", params: { conversationId: "42" } });
});

test("chief can choose a successor by user ID and members display Vietnamese roles", () => {
  const mutate = jest.fn();
  jest.mocked(useChatMutation).mockReturnValue({ mutate } as any);
  jest.mocked(useMembers).mockReturnValue({ data: [
    { user_id: 1, role: "CHIEF", full_name: "An" }, { user_id: 7, role: "VILLAGE_ELDER", full_name: "Bình" },
  ] } as any);
  const group = () => expand(GroupScreen());
  expect(text(group())).toContain("Tù trưởng"); expect(text(group())).toContain("Già làng");
  expect(elements(group()).some(node => node.props?.title === "Thêm thành viên")).toBe(false);
  elements(group()).find(node => node.props?.title === "Người kế nhiệm khi bạn rời nhóm").props.onPress();
  elements(group()).find(node => node.props?.accessibilityRole === "radio" && node.props.accessibilityLabel === "Bình").props.onPress();
  elements(group()).find(node => node.props?.title === "Rời nhóm").props.onPress();
  jest.mocked(Alert.alert).mock.calls.at(-1)![2]!.find(button => button.text === "Rời nhóm")!.onPress!();
  expect(mutate.mock.calls[0]![0]).toEqual({ owner: "scope", action: { kind: "leave", conversationId: 4, newChiefId: 7 } });
});

test("vault-tagged deep links cannot mount history without a current verified handoff", () => {
  mockRoute.vault = "1";
  jest.mocked(useMessages).mockReturnValue({ data: { pages: [{ messages: [{ message_id: 99, content: "Sensitive" }] }] } } as any);
  const tree = expand(RoomScreen());
  expect(elements(tree).find(node => node.type === "ErrorState").props.message).toContain("Kho hội thoại ẩn đã khóa");
  expect(useMessages).not.toHaveBeenCalled();
  expect(text(tree)).not.toContain("Sensitive");
});

test("normal deep links wait for fresh authorization and hide cached hidden conversations", () => {
  jest.mocked(useVisibleConversation).mockReturnValue({ data: true, isFetchedAfterMount: false } as any);
  expect(elements(expand(RoomScreen())).some(node => node.type === "LoadingState")).toBe(true);
  expect(useMessages).not.toHaveBeenCalled();

  mockVault.owner = "scope";
  mockVault.knownHidden = { 4: true };
  jest.mocked(useConversations).mockReturnValue({ data: { pages: [{ items: [
    { conversation_id: 4, display_name: "Sensitive", last_message: { content: "Private" } }, { conversation_id: 5, display_name: "Public" },
  ] }] } } as any);
  const list = elements(ConversationsScreen()).find(node => node.type === "FlatList");
  expect(list.props.data.map((row: { conversation_id: number }) => row.conversation_id)).toEqual([5]);
});

test("video uses the native player path and a private GIF animates without disk cache", () => {
  const uri = "https://example.invalid/chat-media";
  const video = { message_id: 1, message_type: "VIDEO" as const, media_urls: [uri] };
  const gif = { ...video, message_type: "GIF" as const };
  const allowed = () => true;
  expect(elements(MessageBubble({ message: video, privateAccess: allowed })).find(node => node.type === PostVideo)?.props)
    .toMatchObject({ media: { url: uri }, canAccess: allowed });
  expect(elements(MessageBubble({ message: gif, privateAccess: allowed })).find(node => node.type === "PrivateImage")?.props)
    .toMatchObject({ source: { uri }, autoplay: true, cachePolicy: "none" });
  for (const message of [video, gif]) {
    expect(elements(MessageBubble({ message, privateAccess: () => false })).some(node => node.type === PostVideo || node.type === "PrivateImage")).toBe(false);
  }
});

test("message search ignores accents, revoked and system messages, newest first", () => {
  const { searchMessages } = jest.requireActual<typeof import("../src/features/chat/MessageSearchScreen")>("../src/features/chat/MessageSearchScreen");
  const rows = [
    { message_id: 1, content: "Họp nhóm lúc 9h", created_at: "2026-12-01T09:00:00Z" },
    { message_id: 2, content: "hop lai nhe", created_at: "2026-12-02T09:00:00Z" },
    { message_id: 3, content: "Họp bí mật", revoked: true, created_at: "2026-12-03T09:00:00Z" },
    { message_id: 4, content: "Họp đã tạo", message_type: "SYSTEM", created_at: "2026-12-04T09:00:00Z" },
    { message_id: 5, content: "Không liên quan", created_at: "2026-12-05T09:00:00Z" },
  ] as any;
  expect(searchMessages(rows, "HOP").map(m => m.message_id)).toEqual([2, 1]);
  expect(searchMessages(rows, "   ")).toEqual([]);
});

test("photos without a caption offer no copy action", () => {
  const photo = { message_id: 3, sender_id: 1, content: null, message_type: "IMAGE", media_urls: ["https://cdn.example.com/a.png"] };
  expect(messageActions(photo as never, 1)).not.toContain("copy");
  expect(messageActions({ ...photo, content: "Ảnh" } as never, 1)).not.toContain("copy");
  expect(messageActions({ ...photo, content: "Xem slide" } as never, 1)).toContain("copy");
});


test("recalled photos and videos show the same line as recalled text, with no stand-in word or tile", () => {
  for (const message_type of ["IMAGE", "VIDEO", "GIF"] as const) {
    const result = MessageBubble({ message: { message_id: 10, sender_id: 1, revoked: true, message_type, content: "Ảnh", media_urls: ["https://cdn.example.com/a.png"] }, viewerId: 1 });
    expect(text(result)).toContain("Bạn đã thu hồi một tin nhắn");
    expect(text(result)).not.toContain("Ảnh"); expect(text(result)).not.toContain("không hiển thị được");
  }
});
test("a photo message hides a stand-in caption", () => {
  const result = MessageBubble({ message: { message_id: 11, sender_id: 1, message_type: "IMAGE", content: "Ảnh", media_urls: ["https://cdn.example.com/a.png"] }, viewerId: 1 });
  expect(text(result)).not.toContain("Ảnh");
});

test("photos sent together stay in one block while a single photo stands alone", () => {
  const names = (node: any): string[] => !node || typeof node !== "object" ? [] : Array.isArray(node) ? node.flatMap(names)
    : [typeof node.type === "function" ? node.type.name : String(node.type), ...names(node.props?.children)];
  const urls = ["https://cdn.example.com/1.png", "https://cdn.example.com/2.png", "https://cdn.example.com/3.png"];
  const batch = names(MessageBubble({ message: { message_id: 20, sender_id: 1, message_type: "IMAGE", content: null, media_urls: urls }, viewerId: 1 }));
  expect(batch.filter(n => n === "MediaBatch")).toHaveLength(1); expect(batch).not.toContain("SinglePhoto");
  const single = names(MessageBubble({ message: { message_id: 21, sender_id: 1, message_type: "IMAGE", content: null, media_urls: urls.slice(0, 1) }, viewerId: 1 }));
  expect(single).toContain("SinglePhoto"); expect(single).not.toContain("MediaBatch");
});

test("long-pressing a sent photo or media batch forwards to the message menu so it can be recalled", () => {
  const onMenu = jest.fn();
  const urls = ["https://cdn.example.com/1.png", "https://cdn.example.com/2.png"];
  const singleBubble = elements(MessageBubble({ message: { message_id: 30, sender_id: 1, message_type: "IMAGE", content: null, media_urls: [urls[0]!] }, viewerId: 1, onMenu }));
  const singlePhoto = singleBubble.find(node => node.type?.name === "SinglePhoto");
  singlePhoto.props.onLongPress();
  expect(onMenu).toHaveBeenCalledTimes(1);

  const batchBubble = elements(MessageBubble({ message: { message_id: 31, sender_id: 1, message_type: "IMAGE", content: null, media_urls: urls }, viewerId: 1, onMenu }));
  const mediaBatch = batchBubble.find(node => node.type?.name === "MediaBatch");
  mediaBatch.props.onLongPress();
  expect(onMenu).toHaveBeenCalledTimes(2);

  const videoBubble = elements(MessageBubble({ message: { message_id: 32, sender_id: 1, message_type: "VIDEO", content: null, media_urls: ["https://cdn.example.com/v.mp4"] }, viewerId: 1, onMenu }));
  const video = videoBubble.find(node => node.type === PostVideo);
  video.props.onLongPress();
  expect(onMenu).toHaveBeenCalledTimes(3);
});

test("pending undo masking does not prevent recall or hide from committing to the server", async () => {
  const { useUndoStore } = jest.requireMock<{ useUndoStore: { getState: () => { hidden: Record<string, true> } } }>("@/store/undo.store");
  const mutateAsync = jest.fn(async () => ({}));
  jest.mocked(useChatMutation).mockReturnValue({ mutate: jest.fn(), mutateAsync } as any);
  jest.mocked(useMessages).mockReturnValue({ data: { pages: [{ messages: [{ message_id: 50, sender_id: 1, content: "Xin chào" }] }] } } as any);
  try {
    elements(expand(RoomScreen())).find(node => node.type === "FlatList").props.renderItem({ item: { message_id: 50, sender_id: 1, content: "Xin chào" } }).props.onMenu();
    elements(expand(RoomScreen())).find(node => node.type === MessageMenu).props.onAction("recall");
    useUndoStore.getState().hidden["message:50:EVERYONE"] = true;
    expand(RoomScreen());
    await expect(jest.mocked(scheduleUndoable).mock.calls.at(-1)![0].commit()).resolves.toBe(true);
    expect(mutateAsync).toHaveBeenCalledWith({ owner: "scope", action: { kind: "deleteMessage", conversationId: 4, messageId: 50, scope: "EVERYONE" } });

    delete useUndoStore.getState().hidden["message:50:EVERYONE"];
    elements(expand(RoomScreen())).find(node => node.type === "FlatList").props.renderItem({ item: { message_id: 50, sender_id: 1, content: "Xin chào" } }).props.onMenu();
    elements(expand(RoomScreen())).find(node => node.type === MessageMenu).props.onAction("hide");
    useUndoStore.getState().hidden["message:50:ME"] = true;
    expand(RoomScreen());
    await expect(jest.mocked(scheduleUndoable).mock.calls.at(-1)![0].commit()).resolves.toBe(true);
    expect(mutateAsync).toHaveBeenCalledWith({ owner: "scope", action: { kind: "deleteMessage", conversationId: 4, messageId: 50, scope: "ME" } });
  } finally {
    delete useUndoStore.getState().hidden["message:50:EVERYONE"];
    delete useUndoStore.getState().hidden["message:50:ME"];
  }
});

test("pendingQueuedMessages hides queued bubbles already matched in server rows 1-to-1", () => {
  const { pendingQueuedMessages } = jest.requireActual<typeof import("../src/features/chat/RoomScreen")>("../src/features/chat/RoomScreen");
  const queued = [
    { localId: "q1", userId: 1, conversationId: 4, content: "ok", createdAt: "2026-12-28T15:00:00Z" },
    { localId: "q2", userId: 1, conversationId: 4, content: "ok", createdAt: "2026-12-28T15:00:05Z" },
  ];
  const rows = [
    { message_id: 100, sender_id: 1, content: "ok", message_type: "TEXT" as const, created_at: "2026-12-28T15:00:10Z" },
  ];
  expect(pendingQueuedMessages(queued, rows, 1).map((item: { localId: string }) => item.localId)).toEqual(["q2"]);
});
