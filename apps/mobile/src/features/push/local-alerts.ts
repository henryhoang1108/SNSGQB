import { AppState, NativeModules, Platform } from "react-native";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import * as TaskManager from "expo-task-manager";
import * as BackgroundTask from "expo-background-task";
import { router } from "expo-router";
import Constants, { ExecutionEnvironment } from "expo-constants";
import { useAuthStore } from "@/store/auth.store";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { getNotifications } from "@/features/discovery/service";
import { getConversations } from "@/features/chat/service";

/**
 * The live server does not send push for new messages or new notifications yet, so the app checks
 * GET /notifications and GET /conversations itself and shows a system notification for anything new.
 * Android runs the background check about every 15 minutes (the shortest interval the system allows),
 * both while the app is minimised and after it has been closed.
 */
export const ALERT_TASK = "sqb-new-activity-check";
const CHANNEL = "new-activity";
const MAX_SINGLE = 3;
/** Bright orange of the dot on the app icon, so the alert stands out from the system's grey cards. */
const ALERT_COLOR = "#E8622A";

type Seen = { n: number; c: Record<string, number> };
const seenKey = (userId: number) => `sqb.alerts.${userId}`;

async function readSeen(userId: number): Promise<Seen | null> {
  try { const raw = await SecureStore.getItemAsync(seenKey(userId)); return raw ? JSON.parse(raw) as Seen : null; } catch { return null; }
}
function writeSeen(userId: number, seen: Seen) {
  return SecureStore.setItemAsync(seenKey(userId), JSON.stringify(seen)).catch(() => {});
}

type Alert = { title: string; body: string; url: string };

async function show(alerts: Alert[]) {
  if (!alerts.length) return;
  const list = alerts.length > MAX_SINGLE + 1
    ? [...alerts.slice(0, MAX_SINGLE), { title: "SQB", body: `Bạn còn ${alerts.length - MAX_SINGLE} hoạt động mới khác.`, url: "/notifications" }]
    : alerts;
  for (const alert of list) {
    await Notifications.scheduleNotificationAsync({
      content: { title: alert.title, body: alert.body, data: { url: alert.url }, sound: "default", color: ALERT_COLOR, priority: Notifications.AndroidNotificationPriority.MAX, vibrate: [0, 250, 150, 250] },
      trigger: Platform.OS === "android" ? { channelId: CHANNEL } : null,
    });
  }
}

let checking: Promise<void> | null = null;

/** Compare the newest notifications and conversations with what was already seen; alert only when `notify`. */
export function checkForNews(notify: boolean): Promise<void> {
  if (checking) return checking;
  checking = (async () => {
    if (!useAuthStore.getState().user) await useAuthStore.getState().hydrate().catch(() => {});
    const user = useAuthStore.getState().user; const owner = questionBankScope();
    if (!user || !owner || useAuthStore.getState().offline) return;
    const [notes, chats] = await Promise.all([
      getNotifications(owner).catch(() => null),
      getConversations(owner).catch(() => null),
    ]);
    if (!notes && !chats) return;
    const before = await readSeen(user.userId);
    const seen: Seen = { n: before?.n ?? 0, c: { ...(before?.c ?? {}) } };
    const alerts: Alert[] = [];

    for (const item of notes?.items ?? []) {
      const id = item.notification_id; if (id == null) continue;
      if (before && id > before.n && item.read_at == null) {
        alerts.push({ title: item.title || "Thông báo mới", body: item.body || "Bạn có một thông báo mới.", url: `/notifications/detail?notificationId=${id}` });
      }
      seen.n = Math.max(seen.n, id);
    }
    for (const chat of chats?.items ?? []) {
      const id = chat.conversation_id; const last = chat.last_message?.message_id;
      if (id == null || last == null) continue;
      const previous = before?.c[String(id)];
      if (before && (previous == null || last > previous) && (chat.unread_count ?? 0) > 0 && !chat.muted && !chat.last_message?.revoked) {
        const text = chat.last_message?.message_type && chat.last_message.message_type !== "TEXT" ? "Đã gửi một tệp đính kèm." : chat.last_message?.content || "Tin nhắn mới.";
        alerts.push({ title: chat.display_name || "Tin nhắn mới", body: text, url: `/chat/room?conversationId=${id}` });
      }
      seen.c[String(id)] = Math.max(previous ?? 0, last);
    }
    if (useAuthStore.getState().user?.userId !== user.userId) return; // Signed out or switched while checking.
    const unread = (notes?.items ?? []).filter(item => item.read_at == null).length
      + (chats?.items ?? []).filter(chat => (chat.unread_count ?? 0) > 0 && !chat.muted).length;
    void Notifications.setBadgeCountAsync(unread).catch(() => false);
    await writeSeen(user.userId, seen);
    // The first check only records what is already there, so the person is not flooded with old items.
    if (notify && before) await show(alerts);
  })().finally(() => { checking = null; });
  return checking;
}

// Defined at load time so Android can run it even when the app has been closed.
if (!TaskManager.isTaskDefined(ALERT_TASK)) {
  TaskManager.defineTask(ALERT_TASK, async () => {
    try { await checkForNews(true); return BackgroundTask.BackgroundTaskResult.Success; } catch { return BackgroundTask.BackgroundTaskResult.Failed; }
  });
}

// Push from the server while the app is closed: Android shows a push that carries its own title, but a
// data-only push would vanish, so show that one ourselves. Skipped where Firebase is not in the app.
(() => {
  const extra = Constants.expoConfig?.extra;
  const enabled = Platform.OS === "android" ? extra?.firebaseAndroidEnabled : Platform.OS === "ios" ? extra?.firebaseIosEnabled : false;
  if (!enabled || Constants.executionEnvironment === ExecutionEnvironment.StoreClient) return;
  try {
    const messaging = (require("@react-native-firebase/messaging") as { default: typeof import("@react-native-firebase/messaging").default }).default;
    messaging().setBackgroundMessageHandler(async message => {
      if (message.notification) return;
      const data = (message.data ?? {}) as Record<string, unknown>;
      const title = typeof data.title === "string" ? data.title : "Thông báo mới";
      const body = typeof data.body === "string" ? data.body : "Bạn có hoạt động mới trên SQB.";
      await show([{ title, body, url: "/notifications" }]);
    });
  } catch { /* Firebase is not in this build. */ }
})();

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: true }),
});

let started = false;

/** Called once the person is signed in: channel, background check and taps on an alert. */
export async function startLocalAlerts() {
  if (!started) {
    started = true;
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync(CHANNEL, { name: "Tin nhắn và thông báo mới", importance: Notifications.AndroidImportance.MAX, sound: "default", lightColor: ALERT_COLOR, enableLights: true, enableVibrate: true, vibrationPattern: [0, 250, 150, 250], showBadge: true }).catch(() => {});
    }
    const open = (response: Notifications.NotificationResponse | null) => {
      const url = response?.notification.request.content.data?.url;
      if (typeof url === "string" && url.startsWith("/")) router.push(url as never);
    };
    Notifications.addNotificationResponseReceivedListener(open);
    void Notifications.getLastNotificationResponseAsync().then(open).catch(() => {});
    // Opening or leaving the app records what is already there; the live service alerts while it is away.
    AppState.addEventListener("change", state => {
      if (!useAuthStore.getState().user) return;
      void checkForNews(false).catch(() => {});
      if (state === "active") void startLiveAlerts();
    });
  }
  // Also runs after signing in again, since signing out stops both checks.
  // Registering again restarts the 15-minute wait, so only register when it is missing.
  try {
    if (!(await TaskManager.isTaskRegisteredAsync(ALERT_TASK))) await BackgroundTask.registerTaskAsync(ALERT_TASK, { minimumInterval: 15 });
  } catch { /* Not available in Expo Go. */ }
  void checkForNews(false).catch(() => {});
  void startLiveAlerts();
}

type LiveService = typeof import("react-native-background-actions").default;
/** Loaded only on Android builds that include it: Expo Go and iOS have no such service and must not crash. */
function liveService(): LiveService | null {
  if (Platform.OS !== "android" || !NativeModules.RNBackgroundActions) return null;
  try { return (require("react-native-background-actions") as { default: LiveService }).default; } catch { return null; }
}

const LIVE_EVERY_MS = 30_000;
const wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

/** Runs inside the "SQB đang chạy" service: while the app is away, check every 30 seconds and alert. */
async function liveLoop() {
  while (liveService()?.isRunning()) {
    if (!useAuthStore.getState().user) break;
    // On screen the person already sees new messages, so only record them; alert once the app is away.
    await checkForNews(AppState.currentState !== "active").catch(() => {});
    await wait(LIVE_EVERY_MS);
  }
}

/**
 * Android only: keep the small service running so alerts arrive within about 30 seconds instead of 15 minutes.
 * Android only lets it start while the app is on screen, so this is called from the signed-in app.
 */
/** The channel react-native-background-actions posts its required service note on. */
const SERVICE_CHANNEL = "RN_BACKGROUND_ACTIONS_CHANNEL";

export async function startLiveAlerts() {
  const service = liveService();
  if (!service || service.isRunning()) return;
  // Android needs a note for every service that keeps running. The channel starts switched off, so the
  // service keeps checking without showing anything; only real alerts appear. Android lets an app lower a
  // channel it created until the user changes it, so this also quiets the channel on earlier installs.
  // If a phone refuses a switched-off channel, the lowest visible level (folded, no status bar icon) is used.
  const channel = { name: "SQB chạy nền", description: "Giữ SQB chạy để báo tin nhắn mới kịp thời.", showBadge: false,
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.SECRET, enableVibrate: false, sound: null };
  await Notifications.setNotificationChannelAsync(SERVICE_CHANNEL, { ...channel, importance: Notifications.AndroidImportance.NONE })
    .catch(() => Notifications.setNotificationChannelAsync(SERVICE_CHANNEL, { ...channel, importance: Notifications.AndroidImportance.MIN }))
    .catch(() => {});
  try {
    await service.start(liveLoop, {
      taskName: "sqb-live-alerts",
      taskTitle: "SQB đang chạy nền",
      taskDesc: "Để báo tin nhắn mới cho bạn.",
      taskIcon: { name: "ic_launcher", type: "mipmap" },
      color: ALERT_COLOR,
      foregroundServiceType: ["remoteMessaging"],
    });
  } catch { /* Not allowed right now (for example opened from the background); the 15-minute check still runs. */ }
}

/** On sign-out the background check stops, so nothing is fetched for an account that is gone. */
export async function stopLocalAlerts() {
  try { await BackgroundTask.unregisterTaskAsync(ALERT_TASK); } catch { /* Was not registered. */ }
  try { const service = liveService(); if (service?.isRunning()) await service.stop(); } catch { /* Already stopped. */ }
  // Nothing here needs the network, so signing out offline works the same. Alerts already on screen would
  // still show the old account's messages, so they and the unread count on the icon are cleared too.
  await Notifications.dismissAllNotificationsAsync().catch(() => {});
  await Notifications.setBadgeCountAsync(0).catch(() => false);
}
