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

test("demo opens authenticated UI without reading credentials or calling the server", async () => {
  const fetchSpy = jest.spyOn(globalThis, "fetch");
  try {
    expect(useAuthStore.getState().hydrated).toBe(true);
    expect(useAuthStore.getState().user?.fullName).toBe("Sinh viên Demo");
    expect(useAuthStore.getState().accessToken).toBeNull();
    await useAuthStore.getState().hydrate();
    await useAuthStore.getState().logout();
    await expect(refreshSession()).resolves.toBeNull();
    await syncDeviceFid();
    await expect(api.get("/activity-feeds")).rejects.toThrow("Chế độ demo");
    expect(SecureStore.getItemAsync).not.toHaveBeenCalled();
    expect(SecureStore.deleteItemAsync).not.toHaveBeenCalled();
    expect(getFid).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(useAuthStore.getState().user).not.toBeNull();
  } finally { fetchSpy.mockRestore(); }
});
