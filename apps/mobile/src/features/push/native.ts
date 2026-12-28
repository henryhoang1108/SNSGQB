import Constants, { ExecutionEnvironment } from "expo-constants";
import { PermissionsAndroid, Platform } from "react-native";
import { loadMessaging } from "./firebase";
export function nativePushAvailable() {
  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) return false;
  const extra = Constants.expoConfig?.extra;
  return Platform.OS === "ios" ? extra?.firebaseIosEnabled === true : Platform.OS === "android" && extra?.firebaseAndroidEnabled === true;
}
export async function requestPushPermission() {
  if (!nativePushAvailable()) throw new Error("Thông báo đẩy chưa dùng được trên bản app này. Hãy cài bản app chính thức để bật thông báo.");
  const messaging = await loadMessaging();
  if (Platform.OS === "android" && Number(Platform.Version) >= 33) {
    const permission = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
    if (permission !== PermissionsAndroid.RESULTS.GRANTED) return false;
  }
  const status = await messaging().requestPermission();
  return status === messaging.AuthorizationStatus.AUTHORIZED || status === messaging.AuthorizationStatus.PROVISIONAL;
}
export async function getNativePushToken() {
  if (!nativePushAvailable()) throw new Error("Thông báo đẩy chưa dùng được trên bản app này. Hãy cài bản app chính thức để bật thông báo.");
  const messaging = await loadMessaging();
  return messaging().getToken();
}
/** What a push said, so the app can show it while it is open (Android and iOS do not show it themselves then). */
export type PushPreview = { title?: string; body?: string };
export async function listenToNativePush(current: () => boolean, onHint: (preview?: PushPreview) => void, onOpen: () => void) {
  if (!nativePushAvailable()) return () => {};
  const messaging = await loadMessaging();
  if (!current()) return () => {};
  const msg = messaging();
  const unsub = msg.onMessage(message => {
    if (!current()) return;
    const title = message?.notification?.title ?? (typeof message?.data?.title === "string" ? message.data.title : undefined);
    const body = message?.notification?.body ?? (typeof message?.data?.body === "string" ? message.data.body : undefined);
    onHint(title || body ? { title, body } : undefined);
  });
  const opened = msg.onNotificationOpenedApp(() => { if (current()) { onHint(); onOpen(); } });
  void msg.getInitialNotification().then(value => { if (value && current()) { onHint(); onOpen(); } }).catch(() => {});
  // Backend accepts FID only. Never send an FCM registration token in the fid field.
  return () => { unsub(); opened(); };
}
