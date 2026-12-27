jest.mock("../src/components/BackToTop", () => ({ useBackToTop: () => ({ ref: { current: null }, onScroll: jest.fn(), show: false, scrollTop: jest.fn() }), BackToTopButton: "BackToTopButton" }));
jest.mock("react", () => ({ ...jest.requireActual("react"), useState: jest.fn((initial: unknown) => [initial, jest.fn()]) }));
jest.mock("react-native", () => ({ FlatList: "FlatList", RefreshControl: "RefreshControl", Pressable: "Pressable", Switch: "Switch", Text: "Text", View: "View", Keyboard: { dismiss: jest.fn() } }));
jest.mock("@/components/Chip", () => ({ SearchField: "SearchField", Chip: "Chip" }));
jest.mock("@tanstack/react-query", () => ({ useQuery: jest.fn(), useMutation: jest.fn(), useQueryClient: jest.fn() }));
jest.mock("@/api/client", () => ({ api: {}, request: jest.fn() }));
jest.mock("@/features/questionbank/queries", () => ({ retryCatalog: jest.fn() }));
jest.mock("react-native-safe-area-context", () => ({ SafeAreaView: "SafeAreaView" }));
jest.mock("expo-router", () => ({ useScrollToTop: jest.fn(), router: { push: jest.fn(), replace: jest.fn() }, useLocalSearchParams: jest.fn(() => ({ notificationId: "8" })) }));
jest.mock("@/components/Access", () => ({ ProtectedLayout: "ProtectedLayout" }));
jest.mock("@/components/ui", () => ({ AppButton: "AppButton", AppCard: "AppCard", AppTextInput: "AppTextInput", Avatar: "Avatar", EmptyState: "EmptyState", ErrorState: "ErrorState", Feedback: "Feedback", LoadingState: "LoadingState", ScreenContainer: "ScreenContainer" }));
jest.mock("@/theme/useAppTheme", () => ({ useAppTheme: () => ({ colors: {}, typography: {} }) }));
jest.mock("@/components/design", () => ({ Icon: "Icon" }));
jest.mock("@/components/AnimatedPopover", () => ({ AnimatedPopover: "AnimatedPopover", AnimatedSymbol: "AnimatedSymbol" }));
jest.mock("@/store/network.store", () => ({ useNetworkStore: jest.fn(() => true) }));
jest.mock("@/features/questionbank/selection.store", () => ({ questionBankScope: jest.fn(() => "owner") }));
jest.mock("@/features/discovery/service", () => ({ discoveryError: (error: Error) => error.message }));
jest.mock("@/features/discovery/queries", () => ({ useDiscoveryOwner: jest.fn(() => "owner"), useNotifications: jest.fn(), useReadNotifications: jest.fn(), useSystemSearch: jest.fn(), useDebouncedSearch: jest.fn(() => "java"), useSavedSearches: jest.fn(() => ({ data: undefined })), useRecordSearch: jest.fn(() => ({ mutate: jest.fn() })), useDeleteSavedSearch: jest.fn(() => ({ mutate: jest.fn() })) }));
import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import PushPreferences from "../src/features/push/PushPreferences";
import type { PushSettings } from "../src/features/push/settings";
import { Keyboard } from "react-native";
import { router } from "expo-router";
import { useNetworkStore } from "@/store/network.store";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { useNotifications, useReadNotifications, useSystemSearch } from "../src/features/discovery/queries";
import NotificationsScreen, { NotificationEntry, NotificationDetailScreen } from "../src/features/discovery/NotificationsScreen";
import SearchScreen, { SearchResultCard, groupResults } from "../src/features/discovery/SearchScreen";
import { SearchFilter } from "../src/features/discovery/SearchFilter";
import { searchType, searchLabels } from "../src/features/discovery/model";
function elements(node: any): any[] { if (node == null || typeof node !== "object") return []; if (Array.isArray(node)) return node.flatMap(elements); return [node, ...elements(node.props?.children)]; }
function expand(node: any): any { return typeof node.type === "function" ? node.type(node.props) : node; }
const item = { notification_id: 8, title: "Backend title", body: "Backend body", type: "NEW_COMMENT", read_at: null, target: { type: "POST", target_id: 9 } };
beforeEach(() => {
  jest.clearAllMocks(); jest.mocked(useState).mockImplementation((v?: any) => [v === "" ? "java" : v, jest.fn()] as any);
  jest.mocked(useNetworkStore).mockReturnValue(true); jest.mocked(questionBankScope).mockReturnValue("owner");
  jest.mocked(useReadNotifications).mockReturnValue({ mutate: jest.fn(), isPending: false } as any);
  jest.mocked(useNotifications).mockReturnValue({ data: { pages: [{ items: [item], unread_count: 3 }] } } as any);
  jest.mocked(useSystemSearch).mockReturnValue({ data: { pages: [{ items: [], total_hits: 0 }] } } as any);
});
test("notification badge is exclusively real server unread_count and disappears when unknown/error", () => {
  expect(NotificationEntry().props.accessibilityLabel).toBe("Thông báo, 3 chưa đọc");
  jest.mocked(useNotifications).mockReturnValue({ isError: true, data: { pages: [{ unread_count: 3 }] } } as any);
  expect(NotificationEntry().props.accessibilityLabel).toBe("Thông báo");
  NotificationEntry().props.onPress(); expect(router.push).toHaveBeenCalledWith("/notifications");
});
test("notification states distinguish loading, empty, error and offline without mock results", () => {
  for (const state of [{ isPending: true, expected: "LoadingState" }, { isPending: false, expected: "EmptyState" }, { isPending: false, error: new Error("Network"), expected: undefined }]) {
    const refetch = jest.fn(); jest.mocked(useNotifications).mockReturnValue({ ...state, refetch } as any);
    const list = elements(expand(NotificationsScreen())).find(n => n.type === "FlatList"); expect(list.props.ListEmptyComponent?.type).toBe(state.expected);
    list.props.refreshControl.props.onRefresh(); expect(refetch).toHaveBeenCalledTimes(1);
  }
  jest.mocked(useNetworkStore).mockReturnValue(false); jest.mocked(useNotifications).mockReturnValue({ isPending: true } as any);
  const list = elements(expand(NotificationsScreen())).find(n => n.type === "FlatList"); expect(list.props.ListEmptyComponent.props.title).toContain("kết nối mạng");
});
test("disabling quiet hours saves the other edits even after an invalid time was entered", () => {
  const mutate = jest.fn();
  jest.mocked(useQuery).mockReturnValue({ data: { sound_enabled: true, quiet_hours: { enabled: true, start_time: "22:00" } } } as any);
  jest.mocked(useMutation).mockReturnValue({ mutate } as any);
  let draft: PushSettings = {};
  const setDraft = (change: (value: PushSettings) => PushSettings) => { draft = change(draft); };
  jest.mocked(useState).mockImplementation(() => [draft, setDraft] as any);
  const controls = () => elements(PushPreferences({ owner: "owner" }));
  const save = () => controls().find(node => node.props?.title === "Lưu cài đặt").props;
  controls().find(node => node.props?.accessibilityLabel === "Âm thanh").props.onValueChange(false);
  controls().find(node => node.props?.label === "Giờ bắt đầu").props.onChangeText("25:00");
  expect(save().disabled).toBe(true);
  controls().find(node => node.props?.accessibilityLabel === "Giờ yên tĩnh").props.onValueChange(false);
  expect(save().disabled).toBe(false);
  save().onPress();
  expect(mutate).toHaveBeenCalledWith({ sound_enabled: false, quiet_hours: { enabled: false } });
});
test("opening an unread notification navigates immediately and marks it independently", () => {
  const mutate = jest.fn(); jest.mocked(useReadNotifications).mockReturnValue({ mutate } as any);
  const list = elements(expand(NotificationsScreen())).find(n => n.type === "FlatList"); const row = list.props.renderItem({ item });
  elements(row).find(n => n.props?.title === "Mở thông báo").props.onPress();
  expect(router.push).toHaveBeenCalledWith({ pathname: "/social/post", params: { postId: "9" } });
  expect(mutate).toHaveBeenCalledWith({ notificationId: 8 });
  elements(list.props.ListHeaderComponent).find(n => n.props?.title === "Đánh dấu tất cả đã đọc").props.onPress(); expect(mutate).toHaveBeenLastCalledWith({});
});
test.each([
  [4, { pathname: "/badges/detail", params: { badgeId: "4" } }],
  [undefined, { pathname: "/notifications/detail", params: { notificationId: "8" } }],
])("badge notification uses the explicit ID or keeps the notification details", (badgeId, destination) => {
  const list = elements(expand(NotificationsScreen())).find(n => n.type === "FlatList");
  const row = list.props.renderItem({ item: { ...item, type: "EARNED_BADGE", target: { type: "BADGE", target_id: badgeId } } });
  elements(row).find(n => n.props?.title === "Mở thông báo").props.onPress();
  expect(router.push).toHaveBeenCalledWith(destination);
});
test("a notification with no supported route opens details and a stale tap after logout does nothing", () => {
  const mutate = jest.fn(); jest.mocked(useReadNotifications).mockReturnValue({ mutate } as any);
  const list = elements(expand(NotificationsScreen())).find(n => n.type === "FlatList");
  const row = list.props.renderItem({ item: { ...item, target: { type: "QUESTION", target_id: 9 }, read_at: "2026-11-10" } });
  elements(row).find(n => n.props?.title === "Mở thông báo").props.onPress(); expect(router.push).toHaveBeenCalledWith({ pathname: "/notifications/detail", params: { notificationId: "8" } });
  jest.mocked(router.push).mockClear();
  jest.mocked(questionBankScope).mockReturnValue(null);
  const unread = list.props.renderItem({ item }); elements(unread).find(n => n.props?.title === "Mở thông báo").props.onPress();
  expect(router.push).not.toHaveBeenCalled();
  expect(mutate).not.toHaveBeenCalled();
});
test("offline notification opens cached detail while another read is queued", () => {
  jest.mocked(useNetworkStore).mockReturnValue(false);
  const mutate = jest.fn();
  jest.mocked(useReadNotifications).mockReturnValue({ mutate, isPending: true, isPaused: true, variables: { notificationId: 7 } } as any);
  const list = elements(expand(NotificationsScreen())).find(n => n.type === "FlatList");
  const row = elements(list.props.renderItem({ item }));
  const open = row.find(n => n.props?.title === "Mở thông báo");
  expect(open.props.disabled).toBeFalsy();
  open.props.onPress();
  expect(router.push).toHaveBeenCalledWith({ pathname: "/notifications/detail", params: { notificationId: "8" } });
  expect(mutate).toHaveBeenCalledWith({ notificationId: 8 });
  const detail = elements(expand(NotificationDetailScreen()));
  expect(detail.some(n => n.props?.item === item)).toBe(true);
  expect(detail.find(n => n.props?.title === "Đánh dấu đã đọc").props.disabled).toBe(true);
});
test("notification pagination cannot overlap a current fetch", () => {
  const fetchNextPage = jest.fn(); jest.mocked(useNotifications).mockReturnValue({ hasNextPage: true, isFetching: true, fetchNextPage } as any);
  elements(expand(NotificationsScreen())).find(n => n.type === "FlatList").props.onEndReached(); expect(fetchNextPage).not.toHaveBeenCalled();
  jest.mocked(useNotifications).mockReturnValue({ hasNextPage: true, isFetching: false, fetchNextPage } as any);
  elements(expand(NotificationsScreen())).find(n => n.type === "FlatList").props.onEndReached(); expect(fetchNextPage).toHaveBeenCalledTimes(1);
});
test("unknown detail ID shows an honest missing page instead of guessing detail endpoint", () => {
  jest.mocked(useNotifications).mockReturnValue({ data: { pages: [] } } as any);
  expect(elements(expand(NotificationDetailScreen())).some(n => n.type === "EmptyState" && n.props.description.includes("Mở danh sách thông báo"))).toBe(true);
});
test("unified search defaults ALL; people wrapper uses same screen and USER filter", () => {
  const outer = SearchScreen({ initialType: "USER" }); const body = outer.props.children; expect(body.props.initialType).toBe("USER"); expand(body);
  expect(useSystemSearch).toHaveBeenCalledWith("java", "USER");
});

test.each(["ALL", "USER", "POST", "SUBJECT", "QUESTION", "SESSION"] as const)("search shows every type as a visible chip with %s checked", value => {
  const onChange = jest.fn(), onInputChange = jest.fn(); const nodes = elements(SearchFilter({ value, onChange, input: "java", onInputChange }));
  const field = nodes.find(node => node.props?.label === "Tìm kiếm toàn hệ thống");
  expect(field.props.value).toBe("java"); field.props.onChangeText("sql"); expect(onInputChange).toHaveBeenCalledWith("sql");
  const options = nodes.filter(node => node.props?.accessibilityRole === "radio");
  expect(options.map(option => option.props.accessibilityLabel)).toEqual(searchType.options.map(type => searchLabels[type]));
  expect(options.filter(option => option.props.accessibilityState.checked).map(option => option.props.accessibilityLabel)).toEqual([searchLabels[value]]);
});

test("choosing a search chip changes the type once and ignores the current one", () => {
  const onChange = jest.fn(); const nodes = elements(SearchFilter({ value: "ALL", onChange, input: "java", onInputChange: jest.fn() }));
  const options = nodes.filter(node => node.props?.accessibilityRole === "radio");
  options[0]!.props.onPress(); expect(onChange).not.toHaveBeenCalled();
  searchType.options.slice(1).forEach((type, index) => { options[index + 1]!.props.onPress(); expect(onChange).toHaveBeenLastCalledWith(type); });
});

test("search screen passes dropdown selection into the existing query state", () => {
  const setType = jest.fn(), setInput = jest.fn(); jest.mocked(useState).mockImplementation((value?: any) => value === "" ? ["java", setInput] as any : [value, setType] as any);
  const tree = expand(SearchScreen({ initialType: "USER" }).props.children);
  const list = elements(tree).find(node => node.type === "FlatList");
  const filter = elements(list.props.ListHeaderComponent).find(node => node.type === SearchFilter);
  expect(filter.props.input).toBe("java"); filter.props.onInputChange("sql"); expect(setInput).toHaveBeenCalledWith("sql");
  expect(filter.props.value).toBe("USER"); filter.props.onChange("SUBJECT"); expect(setType).toHaveBeenCalledWith("SUBJECT");
  expect(useSystemSearch).toHaveBeenCalledWith("java", "USER");
});
test("search card navigates exact result ID and unavailable question stays non-navigable", () => {
  const card = SearchResultCard({ item: { type: "POST", post: { post_id: 20, content: "Real content" } } });
  expect(card.props.disabled).toBe(false); card.props.onPress(); expect(router.push).toHaveBeenCalledWith({ pathname: "/social/post", params: { postId: "20" } });
  const question = SearchResultCard({ item: { type: "QUESTION", question: { question_id: 20, content: "Question" } } });
  expect(question.props.disabled).toBe(true); question.props.onPress(); expect(router.push).toHaveBeenCalledTimes(1);
});
test("search pagination, error retry and refresh use query instead of fallback data", () => {
  const fetchNextPage = jest.fn(), refetch = jest.fn(); jest.mocked(useSystemSearch).mockReturnValue({ error: new Error("Network"), isFetchNextPageError: true, hasNextPage: true, fetchNextPage, refetch } as any);
  const body = SearchScreen({}).props.children; const list = elements(expand(body)).find(n => n.type === "FlatList");
  expect(list.props.data).toEqual([]); list.props.onEndReached(); expect(fetchNextPage).not.toHaveBeenCalled();
  elements(list.props.ListHeaderComponent).find(n => n.type === "ErrorState").props.onRetry(); expect(fetchNextPage).toHaveBeenCalledTimes(1);
  list.props.refreshControl.props.onRefresh(); expect(refetch).toHaveBeenCalledTimes(1);
});
test("search and notifications leave the list empty on an empty server response", () => {
  jest.mocked(useNotifications).mockReturnValue({ data: { pages: [{ items: [] }] } } as any);
  jest.mocked(useSystemSearch).mockReturnValue({ data: { pages: [{ items: [] }] } } as any);
  for (const tree of [NotificationsScreen(), SearchScreen({}).props.children]) {
    expect(elements(expand(tree)).find(n => n.type === "FlatList").props.data).toEqual([]);
  }
});
test("Tất cả groups results like a social search: people first, short previews, then Xem tất cả", () => {
  const user = (n: number) => ({ type: "USER" as const, user: { user_id: n, full_name: `U${n}` } });
  const post = (n: number) => ({ type: "POST" as const, post: { post_id: n, content: `P${n}` } });
  const entries = groupResults([post(1), user(1), post(2), post(3), post(4), user(2), { type: "SUBJECT", subject: { subject_id: 1, subject_name: "Web" } }]);
  expect(entries.map(e => e.kind === "item" ? e.item.type : `${e.kind}:${e.type}`)).toEqual([
    "header:USER", "USER", "USER", "more:USER", "header:POST", "POST", "POST", "POST", "more:POST", "header:SUBJECT", "SUBJECT", "more:SUBJECT"]);
  expect(entries.filter(e => e.kind === "header").map(e => e.kind === "header" && e.first)).toEqual([true, false, false]);
});
