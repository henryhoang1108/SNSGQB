jest.mock("expo-constants", () => ({ __esModule: true, default: { executionEnvironment: "storeClient", expoConfig: { extra: { firebaseIosEnabled: false, firebaseAndroidEnabled: false } } }, ExecutionEnvironment: { StoreClient: "storeClient" } }));
jest.mock("react-native", () => ({ Platform: { OS: "ios", Version: 34 }, PermissionsAndroid: { request: jest.fn(), PERMISSIONS: { POST_NOTIFICATIONS: "notification-permission" }, RESULTS: { GRANTED: "granted" } } }));
jest.mock("../src/features/push/firebase", () => ({ loadMessaging: async () => jest.requireMock("@react-native-firebase/messaging").default }));
jest.mock("@react-native-firebase/messaging", () => {
  const mockClient = { requestPermission: jest.fn(), getToken: jest.fn(), onMessage: jest.fn(), onNotificationOpenedApp: jest.fn(), getInitialNotification: jest.fn() };
  return { __esModule: true, default: Object.assign(() => mockClient, { AuthorizationStatus: { AUTHORIZED: 1, PROVISIONAL: 2 } }), mockClient };
});
import Constants from "expo-constants";
import { PermissionsAndroid, Platform } from "react-native";
import { getNativePushToken, listenToNativePush, nativePushAvailable, requestPushPermission } from "../src/features/push/native";
const client = jest.requireMock<{ mockClient: { requestPermission: jest.Mock; getToken: jest.Mock; onMessage: jest.Mock; onNotificationOpenedApp: jest.Mock; getInitialNotification: jest.Mock } }>("@react-native-firebase/messaging").mockClient;
const config = Constants as any;
beforeEach(() => { jest.clearAllMocks(); config.executionEnvironment = "native"; config.expoConfig.extra.firebaseIosEnabled = true; config.expoConfig.extra.firebaseAndroidEnabled = true; (Platform as any).OS = "ios"; });
test("Expo Go and disabled native config cannot request Firebase permission or attach listeners", async () => {
  config.executionEnvironment = "storeClient"; expect(nativePushAvailable()).toBe(false);
  await listenToNativePush(() => true, jest.fn(), jest.fn()); await expect(requestPushPermission()).rejects.toThrow("chưa dùng được");
  config.executionEnvironment = "native"; config.expoConfig.extra.firebaseIosEnabled = false; expect(nativePushAvailable()).toBe(false);
  expect(client.onMessage).not.toHaveBeenCalled(); expect(client.requestPermission).not.toHaveBeenCalled();
});
test("Android notification permission denial is respected before Firebase permission", async () => {
  (Platform as any).OS = "android"; jest.mocked(PermissionsAndroid.request).mockResolvedValue("denied");
  await expect(requestPushPermission()).resolves.toBe(false); expect(client.requestPermission).not.toHaveBeenCalled();
});
test("native permission distinguishes denied and authorized status", async () => {
  client.requestPermission.mockResolvedValueOnce(0).mockResolvedValueOnce(1);
  await expect(requestPushPermission()).resolves.toBe(false); await expect(requestPushPermission()).resolves.toBe(true);
});
test("FCM token is fetched only on an enabled native build", async () => {
  config.executionEnvironment = "storeClient";
  await expect(getNativePushToken()).rejects.toThrow("chưa dùng được");
  config.executionEnvironment = "native"; config.expoConfig.extra.firebaseIosEnabled = false;
  await expect(getNativePushToken()).rejects.toThrow("chưa dùng được");
  config.expoConfig.extra.firebaseIosEnabled = true;
  client.getToken.mockResolvedValueOnce("fcm-token");
  await expect(getNativePushToken()).resolves.toBe("fcm-token");
  expect(client.getToken).toHaveBeenCalledTimes(1);
});
test("push is only a REST invalidation hint; old session callbacks are ignored and listeners cleaned up", async () => {
  const unsub = jest.fn(), opened = jest.fn(); client.onMessage.mockReturnValue(unsub); client.onNotificationOpenedApp.mockReturnValue(opened); client.getInitialNotification.mockResolvedValue(null);
  let active = true; const hint = jest.fn(), open = jest.fn(); const stop = await listenToNativePush(() => active, hint, open);
  client.onMessage.mock.calls[0]![0]({ data: { private: "Never render raw payload" } }); expect(hint).toHaveBeenCalledTimes(1);
  active = false; client.onNotificationOpenedApp.mock.calls[0]![0]({}); expect(open).not.toHaveBeenCalled();
  stop(); expect(unsub).toHaveBeenCalledTimes(1); expect(opened).toHaveBeenCalledTimes(1);
});
test("a push that arrives while the app is open hands its title and body to the app", async () => {
  let handler: ((message: unknown) => void) | undefined;
  client.onMessage.mockImplementation((fn: (message: unknown) => void) => { handler = fn; return jest.fn(); });
  client.onNotificationOpenedApp.mockReturnValue(jest.fn()); client.getInitialNotification.mockResolvedValue(null);
  const hint = jest.fn();
  await listenToNativePush(() => true, hint, jest.fn());
  handler!({ notification: { title: "Câu hỏi đã được duyệt", body: "Bạn được cộng 1 điểm" } });
  handler!({ data: { title: "Lời mời kết bạn" } });
  handler!({ data: {} });
  expect(hint.mock.calls).toEqual([[{ title: "Câu hỏi đã được duyệt", body: "Bạn được cộng 1 điểm" }], [{ title: "Lời mời kết bạn", body: undefined }], [undefined]]);
});
