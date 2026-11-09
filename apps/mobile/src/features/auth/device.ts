import { Platform } from "react-native";
import Constants, { ExecutionEnvironment } from "expo-constants";
import * as Device from "expo-device";
import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import type { components } from "@sqb/api-types";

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
  // Lazy load so a development client without private Firebase config still works.
  const installations = (await import("@react-native-firebase/installations")).default;
  return installations().getId();
}

export async function getDeviceMetadata(): Promise<Omit<components["schemas"]["LoginRequest"], "email" | "password">> {
  return {
    device_id: await getDeviceId(),
    platform: Platform.OS === "ios" ? "IOS" : Platform.OS === "android" ? "ANDROID" : "WEB",
    device_name: Device.deviceName ?? Device.modelName ?? "SQB",
    os_version: Device.osVersion ?? String(Platform.Version),
    app_version: Constants.expoConfig?.version ?? "0.1.0",
    fid: await getFid().catch(() => undefined),
  };
}
