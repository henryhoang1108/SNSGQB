jest.mock("expo-constants", () => ({ __esModule: true, default: { expoConfig: { extra: {} } } }));
jest.mock("expo-secure-store", () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
jest.mock("@/demo", () => ({ DEMO_MODE: false }));
jest.mock("@/features/auth/device", () => ({ getDeviceMetadata: jest.fn(async () => ({ device_id: "test-device", platform: "IOS" })), getFid: jest.fn() }));
jest.mock("@/store/network.store", () => ({ assertOnline: jest.fn() }));
jest.mock("@/api/query-client", () => ({ queryClient: { clear: jest.fn(), setQueryData: jest.fn() } }));

import * as SecureStore from "expo-secure-store";
import { api } from "@/api/client";
import { isKnownExpiredToken, isPublicApi } from "@/features/auth/access-policy";
import { queryClient } from "@/api/query-client";
import { assertOnline } from "@/store/network.store";
import { invalidateSession, refreshSession, useAuthStore } from "@/store/auth.store";

// Deliberately non-JWT fixtures; no credentials are used against a server.
const tokens = { access_token: "test-access-a", refresh_token: "test-refresh-a", role: "STUDENT" };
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
  await expect(api.post("/auth/login", {})).rejects.toMatchObject({ code: "OTHER_ERROR", message: expect.stringContaining("OTHER_ERROR") });
});
test.each([400, 401, 403, 500])("HTTP %i remains an error even with a success envelope code", async status => {
  fetchMock.mockResolvedValue({ status, ok: false, text: async () => JSON.stringify({ code: "1000", message: "SUCCESS", data: tokens }) } as Response);
  await expect(api.post("/auth/login", {})).rejects.toMatchObject({ status });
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
  expect(SecureStore.setItemAsync).toHaveBeenCalledWith("sqb.refresh_token", tokens.refresh_token);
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
    if (String(input).endsWith("/auth/refresh")) {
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
  expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith("sqb.refresh_token");
  expect(queryClient.clear).toHaveBeenCalledTimes(1);
  expect(fetchMock).not.toHaveBeenCalled();
});
test("a refresh finishing after logout cannot resurrect the session", async () => {
  await login(); fetchMock.mockReset(); jest.mocked(SecureStore.setItemAsync).mockClear();
  let finish!: (r: Response) => void;
  fetchMock.mockImplementation(async input => String(input).endsWith("/auth/refresh")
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
  await expect(refreshSession()).rejects.toThrow("Không thể kết nối máy chủ");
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
  await expect(useAuthStore.getState().login("student@example.org", "test-password")).rejects.toThrow("xác minh email");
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
test.each(["/auth/login", "/auth/refresh"])("public operation %s works with no token and no Authorization header", async path => {
  fetchMock.mockResolvedValue(reply({}));
  await api.post(path, {});
  expect(fetchMock).toHaveBeenCalledTimes(1); expect((fetchMock.mock.calls[0]![1]!.headers as Record<string, string>).Authorization).toBeUndefined();
});
test("public auth failure does not trigger refresh or destroy a session", async () => {
  useAuthStore.setState({ accessToken: tokens.access_token }); fetchMock.mockResolvedValue(reply(null, 401));
  await expect(api.post("/auth/login", {})).rejects.toMatchObject({ status: 401 });
  expect(fetchMock).toHaveBeenCalledTimes(1); expect(useAuthStore.getState().accessToken).toBe(tokens.access_token);
  expect(SecureStore.deleteItemAsync).not.toHaveBeenCalled();
});
// Synthetic expiry payloads are unit-test fixtures only; never used as backend credentials.
const expiredFixture = `fixture.${btoa(JSON.stringify({ exp: 1 }))}.fixture`;
test("known-expired access token is refreshed before any protected GET is sent", async () => {
  useAuthStore.setState({ accessToken: expiredFixture });
  fetchMock.mockResolvedValueOnce(reply(renewed)).mockResolvedValueOnce(reply(profile));
  await api.get("/users/me");
  expect(String(fetchMock.mock.calls[0]![0])).toContain("/auth/refresh");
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
  expect(isPublicApi("/auth/login", "POST")).toBe(true); expect(isPublicApi("/auth/login", "GET")).toBe(false);
  expect(isPublicApi("/subjects")).toBe(false); expect(isPublicApi("/search")).toBe(false);
  expect(isKnownExpiredToken(expiredFixture)).toBe(true); expect(isKnownExpiredToken(null)).toBe(false);
});
