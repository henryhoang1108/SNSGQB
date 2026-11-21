jest.mock("expo-constants", () => ({
  __esModule: true,
  default: { expoConfig: { extra: { demoMode: true } } },
}));
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn(),
}));
jest.mock("@/features/auth/device", () => ({ getDeviceMetadata: jest.fn(), getFid: jest.fn() }));
jest.mock("@/store/network.store", () => ({ assertOnline: jest.fn() }));
jest.mock("@/api/query-client", () => ({ queryClient: { clear: jest.fn() } }));

import * as SecureStore from "expo-secure-store";
import { api } from "@/api/client";
import { useAuthStore, refreshSession, syncDeviceFid } from "@/store/auth.store";
import { getFid } from "@/features/auth/device";

test("legacy configuration cannot invent a user, bypass token restoration, or send authenticated calls", async () => {
  const fetchSpy = jest.spyOn(globalThis, "fetch");
  try {
    jest.mocked(SecureStore.getItemAsync).mockResolvedValue(null);
    expect(useAuthStore.getState().hydrated).toBe(false);
    expect(useAuthStore.getState().user).toBeNull();
    expect(useAuthStore.getState().accessToken).toBeNull();
    await useAuthStore.getState().hydrate();
    expect(useAuthStore.getState().hydrated).toBe(true);
    await expect(refreshSession()).resolves.toBeNull();
    await syncDeviceFid();
    await expect(api.get("/activity-feeds")).rejects.toMatchObject({ code: "AUTH_REQUIRED" });
    expect(SecureStore.getItemAsync).toHaveBeenCalledWith("sqb.native_refresh_token");
    expect(SecureStore.deleteItemAsync).not.toHaveBeenCalled();
    expect(getFid).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(useAuthStore.getState().user).toBeNull();
  } finally { fetchSpy.mockRestore(); }
});
