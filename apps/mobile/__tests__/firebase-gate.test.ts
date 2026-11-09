jest.mock("expo-constants", () => ({
  __esModule: true,
  default: { executionEnvironment: "storeClient", expoConfig: { extra: { firebaseAndroidEnabled: true, firebaseIosEnabled: true } } },
  ExecutionEnvironment: { StoreClient: "storeClient" },
}));
jest.mock("expo-device", () => ({}));
jest.mock("expo-crypto", () => ({}));
jest.mock("expo-secure-store", () => ({}));
jest.mock("@react-native-firebase/installations", () => {
  throw new Error("Firebase must not be imported in Expo Go or when disabled");
});

import Constants from "expo-constants";
import { getFid } from "../src/features/auth/device";

test("Expo Go skips native Firebase even with both Firebase config flags enabled", async () => {
  await expect(getFid()).resolves.toBeUndefined();
});

test("development clients skip native Firebase when the config is disabled", async () => {
  Object.assign(Constants, { executionEnvironment: "bare" });
  Object.assign(Constants.expoConfig!.extra!, { firebaseAndroidEnabled: false, firebaseIosEnabled: false });
  await expect(getFid()).resolves.toBeUndefined();
});
