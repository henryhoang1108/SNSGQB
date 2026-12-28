import { errorMessage } from "@/utils/errors";
import { create } from "zustand";
import * as SecureStore from "expo-secure-store";
import { z } from "zod";
import { clientRoleSchema, loginSchema } from "@sqb/contracts";
import type { ClientRole } from "@sqb/contracts";
import type { components } from "@sqb/api-types";
import { api, ApiError, configureAuth } from "@/api/client";
import { queryClient } from "@/api/query-client";
import { getDeviceMetadata, getFid, isDeviceFidEnabled, setDeviceFidEnabled } from "@/features/auth/device";
import { isKnownExpiredToken } from "@/features/auth/access-policy";
import { profileSchema } from "@/features/profile/model";
import type { Profile } from "@/features/profile/model";
import { clearOfflineData, loadOfflineUser, saveOfflineUser } from "@/offline/storage";
import { discardUndo } from "./undo.store";

const REFRESH_KEY = "sqb.native_refresh_token";
const LEGACY_REFRESH_KEY = "sqb.refresh_token";
const tokensSchema = z.object({ access_token: z.string().min(1), refresh_token: z.string().min(1) });
export interface AuthUser { userId: number; fullName: string; username: string; role: ClientRole; avatarUrl?: string; coverUrl?: string }
interface AuthState {
  user: AuthUser | null; accessToken: string | null; hydrated: boolean; restoring: boolean;
  onboarding: { state: OnboardingState; token: string } | null;
  loginNotice: string | null;
  restoreError: string | null; signingIn: boolean;
  /** Reopened without a network from the profile saved on this device; read-only until hydrate() succeeds. */
  offline: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>; hydrate: () => Promise<void>;
}
let sessionVersion = 0;
export function getAuthSessionVersion() { return sessionVersion; }
export function applyProfile(profile: Profile) {
  if (useAuthStore.getState().user?.userId === profile.user_id) useAuthStore.setState({ user: userFromProfile(profile) });
}
function userFromProfile(profile: Profile): AuthUser {
  return { userId: profile.user_id, fullName: profile.full_name ?? profile.email ?? "Người dùng",
    username: profile.email ?? "", role: profile.role, avatarUrl: profile.avatar_url ?? undefined,
    coverUrl: profile.cover_url ?? undefined };
}
const accountState = z.enum(["EMAIL_VERIFICATION_REQUIRED", "PASSWORD_CHANGE_REQUIRED", "ACTIVE"]);
type OnboardingState = Exclude<z.infer<typeof accountState>, "ACTIVE">;
const loginResponse = z.object({
  account_state: accountState,
  token_type: z.enum(["ACCESS", "ONBOARDING", "REFRESH"]),
  access_token: z.string().min(1),
  refresh_token: z.string().nullish(),
  user_id: z.number().int().positive(),
  username: z.string(),
  role: clientRoleSchema,
  avatar_url: z.string().nullish(),
  cover_url: z.string().nullish(),
  frame_url: z.string().nullish(),
  verified: z.boolean().nullish(),
  profile_completed: z.boolean().nullish(),
});
// Serialize writes/deletes so a late refresh cannot restore a logged-out session.
let storageWork: Promise<unknown> = Promise.resolve();
function storage<T>(work: () => Promise<T>): Promise<T> {
  const next = storageWork.then(work, work);
  storageWork = next.catch(() => {});
  return next;
}
export function invalidateSession(): Promise<void> {
  sessionVersion++;
  discardUndo(); // A delete still waiting for its undo window is dropped: it would go out under no account.
  useAuthStore.setState({ user: null, accessToken: null, onboarding: null, loginNotice: null, restoreError: null, hydrated: true, offline: false });
  queryClient.clear();
  void clearOfflineData();
  return storage(async () => {
    await SecureStore.deleteItemAsync(REFRESH_KEY);
    await SecureStore.deleteItemAsync(LEGACY_REFRESH_KEY);
  });
}
function permanentAuthError(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 401 || error.status === 403);
}
let refreshWork: { version: number; promise: Promise<string | null> } | null = null;
export function refreshSession(): Promise<string | null> {
  if (useAuthStore.getState().onboarding) return Promise.resolve(null);
  const version = sessionVersion;
  if (refreshWork?.version === version) return refreshWork.promise;
  const promise = (async () => {
    const refreshToken = await storage(() => SecureStore.getItemAsync(REFRESH_KEY));
    if (!refreshToken || version !== sessionVersion) return null;
    try {
      const response = await api.post<unknown>("/auth/native/refresh",
        { refresh_token: refreshToken }, { skipAuth: true, skipRefresh: true });
      const tokens = tokensSchema.parse(response);
      await storage(async () => {
        if (version === sessionVersion) await SecureStore.setItemAsync(REFRESH_KEY, tokens.refresh_token);
      });
      if (version !== sessionVersion) return null;
      useAuthStore.setState({ accessToken: tokens.access_token });
      return tokens.access_token;
    } catch (error) {
      if ((permanentAuthError(error) || error instanceof z.ZodError) && version === sessionVersion) { await invalidateSession(); return null; }
      throw error; // Offline/server failures do not destroy the persisted session.
    }
  })().finally(() => { if (refreshWork?.promise === promise) refreshWork = null; });
  refreshWork = { version, promise };
  return promise;
}
async function loadProfile(expectedUserId?: number): Promise<AuthUser> {
  const version = sessionVersion;
  const response = await api.get<components["schemas"]["ProfileResponse"]>("/users/me");
  const profile = profileSchema.parse(response);
  if (expectedUserId != null && profile.user_id !== expectedUserId) throw new Error("Hồ sơ không khớp tài khoản đăng nhập.");
  if (version === sessionVersion) queryClient.setQueryData(["profile", version, profile.user_id], profile);
  return userFromProfile(profile);
}
let fidWork: Promise<unknown> = Promise.resolve();

function updateFid(mode: "sync" | "enable" | "disable"): Promise<boolean> {
  const version = sessionVersion;
  const current = () => version === sessionVersion && useAuthStore.getState().user != null;
  const task = fidWork.then(async () => {
    if (!current() || (mode === "sync" && !await isDeviceFidEnabled())) return false;
    const fid = await getFid();
    if (!fid || !current()) return false;

    try {
      await api.post(mode === "disable" ? "/devices/fid/unregister" : "/devices/fid", { fid });
    } catch (error) {
      if (mode !== "disable" && error instanceof ApiError && error.status === 409) {
        throw new ApiError(error.code, "Thiết bị này đã được liên kết với một tài khoản khác.", 409);
      }
      throw error;
    }
    if (!current()) return false;
    if (mode !== "sync") await setDeviceFidEnabled(mode === "enable");
    return current();
  });
  fidWork = task.catch(() => {});
  return task;
}

export const syncDeviceFid = () => updateFid("sync");
export const enableDeviceFid = () => updateFid("enable");
export const unregisterDeviceFid = () => updateFid("disable");

export async function finishOnboarding(message: string) {
  const cleared = invalidateSession();
  useAuthStore.setState({ loginNotice: message });
  await cleared;
}
export const useAuthStore = create<AuthState>((set, get) => ({
  user: null, accessToken: null, onboarding: null, loginNotice: null, hydrated: false, restoring: false, restoreError: null, signingIn: false, offline: false,
  hydrate: async () => {
    if (get().onboarding || get().signingIn || get().restoring || (get().user && get().accessToken && !isKnownExpiredToken(get().accessToken))) return;
    const version = sessionVersion;
    set({ restoring: true, restoreError: null });
    try {
      // Fast start: open straight into the account saved on this device (like other apps) and renew the session
      // behind it, instead of holding every launch on "Đang khôi phục đăng nhập…" until the server answers.
      if (!get().user) {
        const saved = await loadOfflineUser<AuthUser>();
        const refresh = saved ? await storage(() => SecureStore.getItemAsync(REFRESH_KEY)) : null;
        if (saved && refresh && typeof saved.userId === "number" && version === sessionVersion) set({ user: saved, hydrated: true });
      }
      const existing = get().accessToken;
      const token = existing && !isKnownExpiredToken(existing) ? existing : await refreshSession();
      if (!token || version !== sessionVersion) return;
      const user = await loadProfile();
      if (version === sessionVersion) { set({ user, offline: false, restoreError: null }); void saveOfflineUser(user); }
    } catch (error) {
      if (version === sessionVersion) {
        if (permanentAuthError(error) || error instanceof z.ZodError) await invalidateSession();
        else {
          // No network (or server down): reopen read-only with the profile saved on this device.
          const saved = get().user ?? await loadOfflineUser<AuthUser>();
          if (saved && version === sessionVersion && typeof saved.userId === "number") set({ user: saved, offline: true, restoreError: null });
          else set({ restoreError: errorMessage(error, "Không thể khôi phục đăng nhập.") });
        }
      }
    } finally { set({ hydrated: true, restoring: false }); }
  },
  login: async (email, password) => {
    if (get().signingIn || get().restoring) return;
    const credentials = loginSchema.parse({ email, password });
    set({ signingIn: true });
    const cleared = invalidateSession();
    const version = sessionVersion;
    try {
      await cleared;
      const metadata = await getDeviceMetadata();
      if (version !== sessionVersion) return;
      const response = await api.post<unknown>("/auth/native/login", { ...credentials, ...metadata });
      const status = loginResponse.parse(response);
      if (version !== sessionVersion) return;
      if (status.account_state !== "ACTIVE" && status.token_type === "ONBOARDING") {
        set({ onboarding: { state: status.account_state, token: status.access_token } });
        return;
      }
      if (status.account_state !== "ACTIVE" || status.token_type !== "ACCESS") {
        throw new Error("Bạn cần đăng nhập lại.");
      }
      const tokens = tokensSchema.parse(status);
      await storage(async () => {
        if (version === sessionVersion) await SecureStore.setItemAsync(REFRESH_KEY, tokens.refresh_token);
      });
      if (version !== sessionVersion) return;
      set({ accessToken: tokens.access_token });
      const user = await loadProfile(status.user_id);
      if (version === sessionVersion) { set({ user, hydrated: true, offline: false }); void saveOfflineUser(user); }
    } catch (error) {
      if (version === sessionVersion) await invalidateSession();
      throw error;
    } finally { set({ signingIn: false }); }
  },
  logout: async () => {
    // Request starts with the current token, then local access is revoked immediately.
    if (get().accessToken) {
      void api.post("/auth/native/logout", undefined, { skipRefresh: true }).catch(() => {});
    }
    await invalidateSession();
  },
}));
configureAuth({
  getAccessToken: () => useAuthStore.getState().accessToken,
  getOnboardingToken: () => useAuthStore.getState().onboarding?.token ?? null,
  getSessionVersion: () => sessionVersion,
  isRestoring: () => useAuthStore.getState().restoring,
  refreshAccessToken: refreshSession,
  onUnauthorized: () => { void invalidateSession().catch(() => {}); },
});
