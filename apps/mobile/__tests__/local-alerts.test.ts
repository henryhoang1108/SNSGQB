const mockStore = new Map<string, string>();
const mockScheduled: { title: string; body: string; url: string }[] = [];
const mockNotes = { items: [] as unknown[] };
const mockChats = { items: [] as unknown[] };
const mockService = { isRunning: jest.fn(() => false), start: jest.fn(async () => {}), stop: jest.fn(async () => {}) };

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async (key: string) => mockStore.get(key) ?? null),
  setItemAsync: jest.fn(async (key: string, value: string) => { mockStore.set(key, value); }),
  deleteItemAsync: jest.fn(async (key: string) => { mockStore.delete(key); }),
}));
jest.mock("expo-notifications", () => ({
  setNotificationHandler: jest.fn(),
  scheduleNotificationAsync: jest.fn(async ({ content }: { content: { title: string; body: string; data: { url: string } } }) => {
    mockScheduled.push({ title: content.title, body: content.body, url: content.data.url });
  }),
  setNotificationChannelAsync: jest.fn(async () => null),
  addNotificationResponseReceivedListener: jest.fn(),
  getLastNotificationResponseAsync: jest.fn(async () => null),
  AndroidImportance: { NONE: 0, MIN: 1, HIGH: 4, MAX: 5 },
  AndroidNotificationVisibility: { SECRET: 3 },
  AndroidNotificationPriority: { MAX: "max" },
  setBadgeCountAsync: jest.fn(async () => true),
  dismissAllNotificationsAsync: jest.fn(async () => {}),
}));
jest.mock("expo-task-manager", () => ({ isTaskDefined: jest.fn(() => false), defineTask: jest.fn(), isTaskRegisteredAsync: jest.fn(async () => false) }));
jest.mock("expo-background-task", () => ({
  registerTaskAsync: jest.fn(async () => {}), unregisterTaskAsync: jest.fn(async () => {}),
  BackgroundTaskResult: { Success: 1, Failed: 2 },
}));
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("@/store/auth.store", () => {
  const state = { user: { userId: 7 }, offline: false, hydrate: jest.fn(async () => {}) };
  return { useAuthStore: { getState: () => state } };
});
jest.mock("@/features/questionbank/selection.store", () => ({ questionBankScope: () => "live:1:7" }));
jest.mock("@/features/discovery/service", () => ({ getNotifications: jest.fn(async () => mockNotes) }));
jest.mock("@/features/chat/service", () => ({ getConversations: jest.fn(async () => mockChats) }));

import * as Notifications from "expo-notifications";
import * as BackgroundTask from "expo-background-task";
import { getNotifications } from "@/features/discovery/service";
import { checkForNews, startLiveAlerts, stopLocalAlerts } from "@/features/push/local-alerts";
import { NativeModules, Platform } from "react-native";
jest.mock("react-native-background-actions", () => ({ __esModule: true, default: mockService }), { virtual: true });

const note = (id: number, read = false) => ({ notification_id: id, title: `Thông báo ${id}`, body: "Nội dung", read_at: read ? "2026-12-28T00:00:00Z" : null });
const chat = (id: number, last: number, extra: Record<string, unknown> = {}) => ({
  conversation_id: id, display_name: `Bạn ${id}`, unread_count: 1, muted: false,
  last_message: { message_id: last, message_type: "TEXT", content: `Tin ${last}`, revoked: false }, ...extra,
});

beforeEach(() => { mockStore.clear(); mockScheduled.length = 0; mockNotes.items = []; mockChats.items = []; });

test("the first check only remembers what is already there, so old items never pop up", async () => {
  mockNotes.items = [note(5)]; mockChats.items = [chat(1, 10)];
  await checkForNews(true);
  expect(mockScheduled).toEqual([]);
});

test("a new unread notification and a new message each become a phone notification", async () => {
  mockNotes.items = [note(5)]; mockChats.items = [chat(1, 10)];
  await checkForNews(false);
  mockNotes.items = [note(6), note(5)]; mockChats.items = [chat(1, 11)];
  await checkForNews(true);
  expect(mockScheduled).toEqual([
    { title: "Thông báo 6", body: "Nội dung", url: "/notifications/detail?notificationId=6" },
    { title: "Bạn 1", body: "Tin 11", url: "/chat/room?conversationId=1" },
  ]);
  await checkForNews(true);
  expect(mockScheduled).toHaveLength(2);
});

test("read notifications, muted chats, recalled messages and attachments are handled quietly or plainly", async () => {
  await checkForNews(false);
  mockNotes.items = [note(9, true)];
  mockChats.items = [
    chat(2, 20, { muted: true }),
    chat(3, 30, { last_message: { message_id: 30, message_type: "TEXT", content: "x", revoked: true } }),
    chat(4, 40, { last_message: { message_id: 40, message_type: "IMAGE", content: null, revoked: false } }),
  ];
  await checkForNews(true);
  expect(mockScheduled).toEqual([{ title: "Bạn 4", body: "Đã gửi một tệp đính kèm.", url: "/chat/room?conversationId=4" }]);
});

test("many new items are grouped instead of filling the screen", async () => {
  await checkForNews(false);
  mockNotes.items = [1, 2, 3, 4, 5, 6].map(id => note(id));
  await checkForNews(true);
  expect(mockScheduled).toHaveLength(4);
  expect(mockScheduled[3]).toEqual({ title: "SQB", body: "Bạn còn 3 hoạt động mới khác.", url: "/notifications" });
});

test("signing out, even with no connection, stops the checks and clears alerts without calling the server", async () => {
  (getNotifications as jest.Mock).mockClear();
  await stopLocalAlerts();
  expect(BackgroundTask.unregisterTaskAsync).toHaveBeenCalled();
  expect(Notifications.dismissAllNotificationsAsync).toHaveBeenCalled();
  expect(Notifications.setBadgeCountAsync).toHaveBeenLastCalledWith(0);
  expect(getNotifications).not.toHaveBeenCalled();
});

describe("background service note", () => {
  const channel = () => jest.mocked(Notifications.setNotificationChannelAsync);
  const serviceChannel = () => channel().mock.calls.filter(([id]) => id === "RN_BACKGROUND_ACTIONS_CHANNEL");
  const os = Platform.OS;
  beforeEach(() => {
    Object.defineProperty(Platform, "OS", { value: "android", configurable: true });
    (NativeModules as Record<string, unknown>).RNBackgroundActions = {};
    channel().mockReset(); mockService.start.mockClear();
  });
  afterEach(() => {
    Object.defineProperty(Platform, "OS", { value: os, configurable: true });
    delete (NativeModules as Record<string, unknown>).RNBackgroundActions;
    channel().mockReset(); channel().mockResolvedValue(null as never);
  });

  test("the service channel starts switched off and silent, so nothing shows while it runs", async () => {
    channel().mockResolvedValue(null as never);
    await startLiveAlerts();
    expect(serviceChannel()).toHaveLength(1);
    expect(serviceChannel()[0]![1]).toMatchObject({ importance: 0, lockscreenVisibility: 3, showBadge: false, sound: null });
    expect(mockService.start).toHaveBeenCalledTimes(1);
  });

  test("a phone that refuses a switched-off channel gets the quietest visible level and the service still starts", async () => {
    channel().mockRejectedValueOnce(new Error("refused")).mockResolvedValue(null as never);
    await startLiveAlerts();
    expect(serviceChannel().map(([, c]) => c.importance)).toEqual([0, 1]);
    expect(mockService.start).toHaveBeenCalledTimes(1);
  });
});
