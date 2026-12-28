import { Platform } from "react-native";
import Constants, { ExecutionEnvironment } from "expo-constants";
import * as Device from "expo-device";
import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";

let devicePromise: Promise<string> | null = null;
export function getDeviceId(): Promise<string> {
  if (!devicePromise) devicePromise = (async () => {
    const saved = await SecureStore.getItemAsync("sqb.device_id");
    if (saved) return saved;
    const id = Crypto.randomUUID();
    await SecureStore.setItemAsync("sqb.device_id", id);
    return id;
  })().catch(error => { devicePromise = null; throw error; });
  return devicePromise;
}

export async function getFid(): Promise<string | undefined> {
  // Expo Go never contains React Native Firebase, even if the config flag is set.
  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) return undefined;
  const extra = Constants.expoConfig?.extra;
  const enabled = Platform.OS === "android" ? extra?.firebaseAndroidEnabled
    : Platform.OS === "ios" ? extra?.firebaseIosEnabled : false;
  if (!enabled) return undefined;
  // The server delivers push through Firebase Cloud Messaging, which can only reach a device by its
  // messaging token (the installation id is not an address), so the token is what goes in the "fid" field.
  // Lazy load so a development client without private Firebase config still works.
  const messaging = (await import("@react-native-firebase/messaging")).default;
  return messaging().getToken();
}

export async function getDeviceMetadata() {
  const platform = Platform.OS === "ios" ? "IOS" : Platform.OS === "android" ? "ANDROID" : null;
  if (!platform) throw new Error("Đăng nhập native cần thiết bị Android hoặc iOS.");
  return {
    device_id: await getDeviceId(),
    platform,
    device_name: Device.deviceName ?? Device.modelName ?? "SQB",
    os_version: Device.osVersion ?? String(Platform.Version),
    app_version: Constants.expoConfig?.version ?? "0.1.0",
    fid: await isDeviceFidEnabled().then(enabled => enabled ? getFid() : undefined).catch(() => undefined),
  };
}

const FID_DISABLED_KEY = "sqb.push_fid_disabled";
export async function isDeviceFidEnabled() {
  return (await SecureStore.getItemAsync(FID_DISABLED_KEY)) !== "1";
}
export function setDeviceFidEnabled(enabled: boolean) {
  return enabled ? SecureStore.deleteItemAsync(FID_DISABLED_KEY) : SecureStore.setItemAsync(FID_DISABLED_KEY, "1");
}
