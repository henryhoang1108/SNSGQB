jest.mock("expo-constants", () => ({ __esModule: true, default: { expoConfig: { extra: {} } } }));
jest.mock("expo-secure-store", () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
jest.mock("@/features/auth/device", () => ({ getDeviceMetadata: jest.fn(async () => ({ device_id: "test-device", platform: "IOS" })), getFid: jest.fn(), getDeviceId: jest.fn(async () => "test-device"), isDeviceFidEnabled: jest.fn(async () => true), setDeviceFidEnabled: jest.fn() }));
jest.mock("@/store/network.store", () => ({ assertOnline: jest.fn() }));
jest.mock("@/api/query-client", () => ({ queryClient: { clear: jest.fn(), setQueryData: jest.fn() } }));

import * as SecureStore from "expo-secure-store";
import * as offlineStorage from "@/offline/storage";
import { api, captureHiddenVaultLock } from "@/api/client";
import { isKnownExpiredToken, isPublicApi } from "@/features/auth/access-policy";
import { queryClient } from "@/api/query-client";
import { assertOnline } from "@/store/network.store";
import { changeDevice, getDevices } from "@/features/auth/device-management";
import { getFid, isDeviceFidEnabled, setDeviceFidEnabled } from "@/features/auth/device";
import { enableDeviceFid, finishOnboarding, invalidateSession, refreshSession, syncDeviceFid, unregisterDeviceFid, useAuthStore } from "@/store/auth.store";

// Deliberately non-JWT fixtures; no credentials are used against a server.
const tokens = { access_token: "test-access-a", refresh_token: "test-refresh-a", role: "STUDENT", user_id: 12, username: "an", token_type: "ACCESS", account_state: "ACTIVE" };
const renewed = { access_token: "test-access-b", refresh_token: "test-refresh-b" };
const profile = { user_id: 12, role: "STUDENT", full_name: "An", email: "student@example.org" };
function reply(data: unknown, status = 200) {
  return { status, ok: status >= 200 && status < 300,
    text: async () => JSON.stringify({ code: status === 200 ? "0000" : "9998", message: status === 200 ? "OK" : "Expired", data }) } as Response;
}
let fetchMock: jest.SpiedFunction<typeof fetch>;
const tick = () => new Promise(resolve => setTimeout(resolve, 0));
beforeEach(async () => {
  jest.clearAllMocks();
  jest.mocked(SecureStore.getItemAsync).mockResolvedValue("test-refresh-a");
  jest.mocked(SecureStore.setItemAsync).mockResolvedValue(undefined);
  jest.mocked(SecureStore.deleteItemAsync).mockResolvedValue(undefined);
  jest.mocked(assertOnline).mockImplementation(() => {});
  await invalidateSession();
  useAuthStore.setState({ user: null, accessToken: null, hydrated: false, restoring: false, signingIn: false, restoreError: null });
  jest.clearAllMocks();
  fetchMock = jest.spyOn(globalThis, "fetch").mockRejectedValue(new Error("Unexpected test request"));
});
afterEach(() => { fetchMock.mockRestore(); jest.useRealTimers(); });
test.each(["0000", "1000", "SUCCESS"])("login accepts explicit success envelope %s and still validates the real profile", async code => {
  const success = (data: unknown) => ({ status: 200, ok: true, text: async () => JSON.stringify({ code, message: "SUCCESS", data }) } as Response);
  fetchMock.mockResolvedValueOnce(success(tokens)).mockResolvedValueOnce(success(profile));
  await useAuthStore.getState().login("student@example.org", "test-password");
  expect(useAuthStore.getState().user?.userId).toBe(profile.user_id);
  expect(fetchMock).toHaveBeenCalledTimes(2);
});
test("SUCCESS message cannot override an unknown application error code", async () => {
  fetchMock.mockResolvedValue({ status: 200, ok: true, text: async () => JSON.stringify({ code: "OTHER_ERROR", message: "SUCCESS", data: tokens }) } as Response);
  await expect(api.post("/auth/native/login", {})).rejects.toMatchObject({ code: "OTHER_ERROR", message: "Hệ thống đang gặp sự cố. Vui lòng thử lại sau." });
});
test.each([400, 401, 403, 500])("HTTP %i remains an error even with a success envelope code", async status => {
  fetchMock.mockResolvedValue({ status, ok: false, text: async () => JSON.stringify({ code: "1000", message: "SUCCESS", data: tokens }) } as Response);
  await expect(api.post("/auth/native/login", {})).rejects.toMatchObject({ status });
  expect(useAuthStore.getState().user).toBeNull();
});
async function login() {
  fetchMock.mockResolvedValueOnce(reply(tokens)).mockResolvedValueOnce(reply(profile));
  await useAuthStore.getState().login("student@example.org", "test-password");
}
test("login persists only the refresh token and reads the real profile and role", async () => {
  await login();
  expect(useAuthStore.getState().user?.role).toBe("STUDENT");
  expect(useAuthStore.getState().user?.userId).toBe(12);
  expect(SecureStore.setItemAsync).toHaveBeenCalledTimes(1);
  expect(SecureStore.setItemAsync).toHaveBeenCalledWith("sqb.native_refresh_token", tokens.refresh_token);
  expect(useAuthStore.getState().signingIn).toBe(false);
});
test("blocks rapid duplicate login requests", async () => {
  let finish!: (r: Response) => void;
  fetchMock.mockReturnValueOnce(new Promise(resolve => { finish = resolve; })).mockResolvedValueOnce(reply(profile));
  const first = useAuthStore.getState().login("student@example.org", "test-password");
  await useAuthStore.getState().login("student@example.org", "test-password");
  await tick();
  expect(fetchMock).toHaveBeenCalledTimes(1);
  finish(reply(tokens)); await first;
});
test("restores the profile from a refresh token after restart", async () => {
  fetchMock.mockResolvedValueOnce(reply(renewed)).mockResolvedValueOnce(reply(profile));
  await useAuthStore.getState().hydrate();
  expect(useAuthStore.getState().hydrated).toBe(true);
  expect(useAuthStore.getState().user?.userId).toBe(12);
  expect(useAuthStore.getState().accessToken).toBe(renewed.access_token);
});
test("simultaneous 401 responses share one refresh and retry with the new token", async () => {
  await login(); fetchMock.mockReset();
  let finish!: (r: Response) => void;
  let refreshCount = 0;
  fetchMock.mockImplementation(async (input, init) => {
    if (String(input).endsWith("/auth/native/refresh")) {
      refreshCount++;
      return new Promise(resolve => { finish = resolve; });
    }
    const headers = init?.headers as Record<string, string>;
    return headers.Authorization === `Bearer ${tokens.access_token}` ? reply(null, 401) : reply(profile);
  });
  const first = api.get("/users/me"), second = api.get("/users/me");
  await tick(); expect(refreshCount).toBe(1);
  finish(reply(renewed));
  expect(await Promise.all([first, second])).toEqual([profile, profile]);
});
test("offline logout clears tokens and private query data without a server response", async () => {
  await login(); fetchMock.mockClear(); jest.mocked(queryClient.clear).mockClear();
  jest.mocked(assertOnline).mockImplementation(() => { throw new Error("Không có kết nối mạng"); });
  await useAuthStore.getState().logout();
  expect(useAuthStore.getState().user).toBeNull();
  expect(useAuthStore.getState().accessToken).toBeNull();
  expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith("sqb.native_refresh_token");
  expect(queryClient.clear).toHaveBeenCalledTimes(1);
  expect(fetchMock).not.toHaveBeenCalled();
});
test("a refresh finishing after logout cannot resurrect the session", async () => {
  await login(); fetchMock.mockReset(); jest.mocked(SecureStore.setItemAsync).mockClear();
  let finish!: (r: Response) => void;
  fetchMock.mockImplementation(async input => String(input).endsWith("/auth/native/refresh")
    ? new Promise(resolve => { finish = resolve; }) : reply(null));
  const refreshing = refreshSession(); await tick();
  await useAuthStore.getState().logout();
  finish(reply(renewed)); await expect(refreshing).resolves.toBeNull();
  expect(useAuthStore.getState().user).toBeNull();
  expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
});
test.each([401, 403])("invalid refresh (%i) clears the persisted session", async status => {
  await login(); fetchMock.mockReset();
  fetchMock.mockResolvedValue(reply(null, status));
  await expect(refreshSession()).resolves.toBeNull();
  expect(useAuthStore.getState().user).toBeNull();
  expect(SecureStore.deleteItemAsync).toHaveBeenCalled();
});
test("transient refresh failures keep the persisted session available for retry", async () => {
  await login(); fetchMock.mockReset(); jest.mocked(SecureStore.deleteItemAsync).mockClear();
  fetchMock.mockRejectedValue(new TypeError("network failed"));
  await expect(refreshSession()).rejects.toThrow("Không có kết nối mạng");
  expect(useAuthStore.getState().user).not.toBeNull();
  expect(SecureStore.deleteItemAsync).not.toHaveBeenCalled();
});
test("malformed refresh data invalidates the unusable session", async () => {
  await login(); fetchMock.mockReset();
  fetchMock.mockResolvedValue(reply({ access_token: "missing-refresh-field" }));
  await expect(refreshSession()).resolves.toBeNull();
  expect(useAuthStore.getState().user).toBeNull();
});
test("an onboarding token never becomes an authenticated app session", async () => {
  fetchMock.mockResolvedValue(reply({ ...tokens, token_type: "ONBOARDING", account_state: "EMAIL_VERIFICATION_REQUIRED" }));
  await useAuthStore.getState().login("student@example.org", "test-password");
  expect(useAuthStore.getState().onboarding?.state).toBe("EMAIL_VERIFICATION_REQUIRED");
  expect(useAuthStore.getState().accessToken).toBeNull();
  await expect(api.get("/users/me")).rejects.toMatchObject({ code: "AUTH_REQUIRED" });
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(useAuthStore.getState().user).toBeNull();
  expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
});
test("timeout also covers a response body that never finishes", async () => {
  useAuthStore.setState({ accessToken: tokens.access_token });
  jest.useFakeTimers();
  fetchMock.mockImplementation(async (_input, init) => ({ status: 200, ok: true,
    text: () => new Promise((_resolve, reject) => init?.signal?.addEventListener("abort", () => reject(new Error("aborted")), { once: true })) } as Response));
  const pending = api.get("/users/me");
  const assertion = expect(pending).rejects.toThrow("quá thời gian chờ");
  await jest.advanceTimersByTimeAsync(30_000);
  await assertion;
});

test.each(["/subjects", "/search", "/users/me", "/activity-feeds", "/notifications", "/conversations"])("guest never sends protected request %s or attempts refresh", async path => {
  await expect(api.get(path)).rejects.toMatchObject({ code: "AUTH_REQUIRED", status: 401 });
  expect(fetchMock).not.toHaveBeenCalled(); expect(SecureStore.getItemAsync).not.toHaveBeenCalled();
  expect(useAuthStore.getState().user).toBeNull();
});
test("skipAuth cannot bypass the JWT requirement on a protected operation", async () => {
  await expect(api.post("/posts", { content: "test only" }, { skipAuth: true })).rejects.toMatchObject({ code: "AUTH_REQUIRED" });
  expect(fetchMock).not.toHaveBeenCalled();
});
test.each(["/auth/native/login", "/auth/native/refresh"])("public operation %s works with no token and no Authorization header", async path => {
  fetchMock.mockResolvedValue(reply({}));
  await api.post(path, {});
  expect(fetchMock).toHaveBeenCalledTimes(1); expect((fetchMock.mock.calls[0]![1]!.headers as Record<string, string>).Authorization).toBeUndefined();
});
test("public auth failure does not trigger refresh or destroy a session", async () => {
  useAuthStore.setState({ accessToken: tokens.access_token }); fetchMock.mockResolvedValue(reply(null, 401));
  await expect(api.post("/auth/native/login", {})).rejects.toMatchObject({ status: 401 });
  expect(fetchMock).toHaveBeenCalledTimes(1); expect(useAuthStore.getState().accessToken).toBe(tokens.access_token);
  expect(SecureStore.deleteItemAsync).not.toHaveBeenCalled();
});
// Synthetic expiry payloads are unit-test fixtures only; never used as backend credentials.
const expiredFixture = `fixture.${btoa(JSON.stringify({ exp: 1 }))}.fixture`;
test("known-expired access token is refreshed before any protected GET is sent", async () => {
  useAuthStore.setState({ accessToken: expiredFixture });
  fetchMock.mockResolvedValueOnce(reply(renewed)).mockResolvedValueOnce(reply(profile));
  await api.get("/users/me");
  expect(String(fetchMock.mock.calls[0]![0])).toContain("/auth/native/refresh");
  expect(String(fetchMock.mock.calls[1]![0])).toContain("/users/me");
  expect((fetchMock.mock.calls[1]![1]!.headers as Record<string, string>).Authorization).toBe(`Bearer ${renewed.access_token}`);
});
test("expired mutation is not sent or replayed", async () => {
  useAuthStore.setState({ accessToken: expiredFixture });
  await expect(api.post("/posts", {}, { skipRefresh: true })).rejects.toMatchObject({ code: "SESSION_EXPIRED" });
  expect(fetchMock).not.toHaveBeenCalled();
});
test("guest startup without stored refresh token makes no API requests and invents no user", async () => {
  jest.mocked(SecureStore.getItemAsync).mockResolvedValue(null);
  await useAuthStore.getState().hydrate();
  expect(useAuthStore.getState()).toMatchObject({ user: null, accessToken: null, hydrated: true, restoring: false });
  expect(fetchMock).not.toHaveBeenCalled(); expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
});
test("policy follows operation-level public security and expiry never invents roles", () => {
  expect(isPublicApi("/auth/native/login", "POST")).toBe(true); expect(isPublicApi("/auth/native/login", "GET")).toBe(false);
  expect(isPublicApi("/subjects")).toBe(false); expect(isPublicApi("/search")).toBe(false);
  expect(isKnownExpiredToken(expiredFixture)).toBe(true); expect(isKnownExpiredToken(null)).toBe(false);
});

test("native login sends platform and string device ID, while logout uses bearer without a body", async () => {
  await login();
  const [url, init] = fetchMock.mock.calls[0]!;
  expect(String(url)).toMatch(/\/auth\/native\/login$/);
  expect(JSON.parse(String(init?.body))).toEqual({
    email: "student@example.org", password: "test-password", device_id: "test-device", platform: "IOS",
  });
  fetchMock.mockResolvedValueOnce(reply(null));
  await useAuthStore.getState().logout();
  const [logoutUrl, logoutInit] = fetchMock.mock.calls[2]!;
  expect(String(logoutUrl)).toMatch(/\/auth\/native\/logout$/);
  expect(logoutInit).toMatchObject({ method: "POST", headers: { Authorization: "Bearer test-access-a" } });
  expect(logoutInit?.body).toBeUndefined();
});

test("onboarding uses a scoped bearer and clears it before re-login", async () => {
  fetchMock.mockResolvedValueOnce(reply({
    ...tokens, refresh_token: null, token_type: "ONBOARDING", account_state: "EMAIL_VERIFICATION_REQUIRED",
  }));
  await useAuthStore.getState().login("student@example.org", "test-password");
  await expect(api.post("/posts", {}, { onboarding: true })).rejects.toMatchObject({ code: "AUTH_REQUIRED" });
  fetchMock.mockResolvedValueOnce(reply(null, 409)).mockResolvedValueOnce(reply(null, 400)).mockResolvedValueOnce(reply(null));
  const options = { onboarding: true };
  await expect(api.post("/auth/email-verification/request", undefined, options)).rejects.toMatchObject({ status: 409 });
  expect(fetchMock.mock.calls[1]![1]?.body).toBeUndefined();
  expect(fetchMock.mock.calls[1]![1]?.headers).toMatchObject({ Authorization: "Bearer test-access-a" });
  await expect(api.post("/auth/email-verification/confirm", { verify_code: "bad" }, options)).rejects.toMatchObject({ status: 400 });
  await api.post("/auth/email-verification/confirm", { verify_code: "123456" }, options);
  await finishOnboarding("Đã xác minh");
  expect(fetchMock.mock.calls[3]![1]?.body).toBe('{"verify_code":"123456"}');
  expect(useAuthStore.getState()).toMatchObject({ user: null, accessToken: null, onboarding: null, loginNotice: "Đã xác minh" });
  expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
});

test("password-change onboarding does not accept an ONBOARDING token as ACTIVE", async () => {
  fetchMock.mockResolvedValueOnce(reply({ ...tokens, token_type: "ONBOARDING" }));
  await expect(useAuthStore.getState().login("student@example.org", "test-password")).rejects.toThrow();
  expect(useAuthStore.getState()).toMatchObject({ user: null, accessToken: null, onboarding: null });
  fetchMock.mockResolvedValueOnce(reply({ ...tokens, token_type: "ONBOARDING", account_state: "PASSWORD_CHANGE_REQUIRED" }))
    .mockResolvedValueOnce(reply(null));
  await useAuthStore.getState().login("student@example.org", "test-password");
  await api.post("/auth/change-password", { old_password: "previous", new_password: "replacement" }, { onboarding: true });
  expect(fetchMock.mock.calls[2]![1]?.body).toBe('{"old_password":"previous","new_password":"replacement"}');
  expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
});

test("device mutations use the string ID and protect the current device", async () => {
  await login();
  const device = { user_device_id: 99, device_id: "browser id", platform: "WEB", is_current_device: false, is_active: true } as const;
  fetchMock.mockResolvedValueOnce(reply({ devices: [device] })).mockResolvedValueOnce(reply(null)).mockResolvedValueOnce(reply(null));
  await expect(getDevices()).resolves.toEqual([device]);
  await expect(changeDevice({ ...device, is_current_device: true }, "delete")).rejects.toMatchObject({ status: 403 });
  await expect(changeDevice({ ...device, device_id: "test-device" }, "logout")).rejects.toMatchObject({ status: 403 });
  await changeDevice(device, "logout");
  await changeDevice(device, "delete");
  expect(fetchMock.mock.calls.slice(2).map(([url, init]) => [new URL(String(url)).pathname, init?.method, init?.body])).toEqual([
    ["/api/v1/devices", "GET", undefined],
    ["/api/v1/devices/browser%20id/logout", "POST", undefined],
    ["/api/v1/devices/browser%20id", "DELETE", undefined],
  ]);
});

test("FID conflicts are handled and unlinking keeps the session while blocking automatic re-registration", async () => {
  await login();
  jest.mocked(getFid).mockResolvedValue("installation-fixture");
  fetchMock.mockResolvedValueOnce(reply(null, 409)).mockResolvedValueOnce(reply(null));
  await expect(enableDeviceFid()).rejects.toMatchObject({ status: 409, message: "Thiết bị này đã được liên kết với một tài khoản khác." });
  await expect(unregisterDeviceFid()).resolves.toBe(true);
  expect(fetchMock.mock.calls.slice(2).map(([url, init]) => [new URL(String(url)).pathname, init?.body])).toEqual([
    ["/api/v1/devices/fid", '{"fid":"installation-fixture"}'],
    ["/api/v1/devices/fid/unregister", '{"fid":"installation-fixture"}'],
  ]);
  expect(setDeviceFidEnabled).toHaveBeenCalledWith(false);
  expect(useAuthStore.getState().user?.userId).toBe(12);
  jest.mocked(isDeviceFidEnabled).mockResolvedValueOnce(false);
  await expect(syncDeviceFid()).resolves.toBe(false);
  expect(fetchMock).toHaveBeenCalledTimes(4);
});

test("hidden-vault lock is an empty POST bound to the captured access token", async () => {
  useAuthStore.setState({ accessToken: "first-vault-token" });
  const revoke = captureHiddenVaultLock();
  useAuthStore.setState({ accessToken: "second-vault-token" });
  fetchMock.mockResolvedValueOnce({ ok: true, status: 200, text: async () => "" } as Response)
    .mockResolvedValueOnce(reply(null, 401));
  await expect(revoke!()).resolves.toBeUndefined();
  expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining("/conversations/hidden/lock"),
    expect.objectContaining({ method: "POST", body: undefined, headers: { Accept: "application/json", Authorization: "Bearer first-vault-token" } }));
  await expect(revoke!()).rejects.toMatchObject({ status: 401 });
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

test("reopening without a network enters read-only with the saved profile; reconnecting makes it live", async () => {
  const AsyncStorage = jest.requireMock("@react-native-async-storage/async-storage");
  await AsyncStorage.setItem("sqb.offline.user", JSON.stringify({ userId: 12, fullName: "An", username: "an", role: "STUDENT" }));
  fetchMock.mockRejectedValueOnce(new TypeError("Network request failed"));
  await useAuthStore.getState().hydrate();
  expect(useAuthStore.getState()).toMatchObject({ user: { userId: 12 }, accessToken: null, offline: true, hydrated: true });
  fetchMock.mockResolvedValueOnce(reply(renewed)).mockResolvedValueOnce(reply(profile));
  await useAuthStore.getState().hydrate();
  expect(useAuthStore.getState()).toMatchObject({ user: { userId: 12 }, accessToken: "test-access-b", offline: false });
});

test("logout wipes everything saved on the device for offline use", async () => {
  const AsyncStorage = jest.requireMock("@react-native-async-storage/async-storage");
  await AsyncStorage.setItem("sqb.offline.user", "{}"); await AsyncStorage.setItem("sqb.offline.cache.12", "{}"); await AsyncStorage.setItem("other.key", "1");
  await invalidateSession(); await tick();
  expect(await AsyncStorage.getAllKeys()).toEqual(["other.key"]);
});
test("an empty cursor restored from the offline cache is left out of the URL", async () => {
  useAuthStore.setState({ accessToken: tokens.access_token }); fetchMock.mockResolvedValue(reply({ contents: [] }));
  // JSON turns the first page's `undefined` cursor into `null`; sending "after=null" makes the server reject the read.
  await api.get("/sessions/practice-catalog", { after: null as unknown as undefined, limit: 10 });
  const url = String(fetchMock.mock.calls[0]![0]);
  expect(url).toContain("limit=10"); expect(url).not.toContain("after");
});

test("restart opens straight into the saved account while the session renews behind it", async () => {
  const saved = jest.spyOn(offlineStorage, "loadOfflineUser").mockResolvedValueOnce({ userId: 12, role: "STUDENT", fullName: "An" } as never);
  let finishRefresh!: (value: Response) => void;
  fetchMock.mockImplementationOnce(() => new Promise<Response>(resolve => { finishRefresh = resolve; })).mockResolvedValueOnce(reply(profile));
  const restore = useAuthStore.getState().hydrate();
  for (let i = 0; i < 5 && !useAuthStore.getState().hydrated; i++) await tick();
  expect(useAuthStore.getState()).toMatchObject({ hydrated: true, restoring: true, user: { userId: 12 } });
  expect(useAuthStore.getState().accessToken).toBeNull();
  finishRefresh(reply(renewed)); await restore;
  expect(useAuthStore.getState()).toMatchObject({ restoring: false, accessToken: "test-access-b", offline: false });
  saved.mockRestore();
});
