import { create } from "zustand";
import * as SecureStore from "expo-secure-store";
import { z } from "zod";
import { clientRoleSchema, loginSchema } from "@sqb/contracts";
import type { ClientRole } from "@sqb/contracts";
import type { components } from "@sqb/api-types";
import { api, ApiError, configureAuth } from "@/api/client";
import { queryClient } from "@/api/query-client";
import { getDeviceMetadata, getFid } from "@/features/auth/device";
import { DEMO_MODE, demoUser } from "@/demo";
import { isKnownExpiredToken } from "@/features/auth/access-policy";
import { profileSchema } from "@/features/profile/model";
import type { Profile } from "@/features/profile/model";

const REFRESH_KEY = "sqb.refresh_token";
const tokensSchema = z.object({ access_token: z.string().min(1), refresh_token: z.string().min(1) });
export interface AuthUser { userId: number; fullName: string; username: string; role: ClientRole; avatarUrl?: string; coverUrl?: string }
interface AuthState {
  user: AuthUser | null; accessToken: string | null; hydrated: boolean; restoring: boolean;
  restoreError: string | null; signingIn: boolean;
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
const loginStatusSchema = z.object({ account_state: z.enum(["EMAIL_VERIFICATION_REQUIRED", "PASSWORD_CHANGE_REQUIRED", "ACTIVE"]).optional(),
  token_type: z.enum(["ACCESS", "ONBOARDING", "REFRESH"]).optional() });
// Serialize writes/deletes so a late refresh cannot restore a logged-out session.
let storageWork: Promise<unknown> = Promise.resolve();
function storage<T>(work: () => Promise<T>): Promise<T> {
  const next = storageWork.then(work, work);
  storageWork = next.catch(() => {});
  return next;
}
export function invalidateSession(): Promise<void> {
  sessionVersion++;
  useAuthStore.setState({ user: null, accessToken: null, restoreError: null, hydrated: true });
  queryClient.clear();
  return storage(() => SecureStore.deleteItemAsync(REFRESH_KEY));
}
function permanentAuthError(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 401 || error.status === 403);
}
let refreshWork: { version: number; promise: Promise<string | null> } | null = null;
export function refreshSession(): Promise<string | null> {
  if (DEMO_MODE) return Promise.resolve(null);
  const version = sessionVersion;
  if (refreshWork?.version === version) return refreshWork.promise;
  const promise = (async () => {
    const refreshToken = await storage(() => SecureStore.getItemAsync(REFRESH_KEY));
    if (!refreshToken || version !== sessionVersion) return null;
    try {
      const response = await api.post<components["schemas"]["RefreshTokenResponse"]>("/auth/refresh",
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
async function loadProfile(): Promise<AuthUser> {
  const version = sessionVersion;
  const response = await api.get<components["schemas"]["ProfileResponse"]>("/users/me");
  const profile = profileSchema.parse(response);
  if (version === sessionVersion) queryClient.setQueryData(["profile", version, profile.user_id], profile);
  return userFromProfile(profile);
}
export async function syncDeviceFid(): Promise<void> {
  if (DEMO_MODE) return;
  const version = sessionVersion;
  const fid = await getFid();
  if (fid && version === sessionVersion && useAuthStore.getState().user) await api.post("/devices/fid", { fid });
}
export const useAuthStore = create<AuthState>((set, get) => ({
  user: DEMO_MODE ? demoUser : null, accessToken: null, hydrated: DEMO_MODE, restoring: false, restoreError: null, signingIn: false,
  hydrate: async () => {
    if (get().restoring || (get().user && get().accessToken && !isKnownExpiredToken(get().accessToken))) return;
    const version = sessionVersion;
    set({ restoring: true, restoreError: null });
    try {
      const existing = get().accessToken;
      const token = existing && !isKnownExpiredToken(existing) ? existing : await refreshSession();
      if (!token || version !== sessionVersion) return;
      const user = await loadProfile();
      if (version === sessionVersion) set({ user });
    } catch (error) {
      if (version === sessionVersion) {
        if (permanentAuthError(error) || error instanceof z.ZodError) await invalidateSession();
        else set({ restoreError: error instanceof Error ? error.message : "Không thể khôi phục phiên." });
      }
    } finally { set({ hydrated: true, restoring: false }); }
  },
  login: async (email, password) => {
    if (get().signingIn || get().restoring) return;
    if (DEMO_MODE) throw new Error("Đang ở chế độ demo. Tắt demo và khởi động lại để đăng nhập API thật.");
    const credentials = loginSchema.parse({ email, password });
    set({ signingIn: true });
    let version: number | undefined;
    try {
      await invalidateSession();
      version = sessionVersion;
      const response = await api.post<components["schemas"]["AuthResponse"]>("/auth/login",
        { ...credentials, ...await getDeviceMetadata() }, { skipAuth: true, skipRefresh: true });
      const status = loginStatusSchema.parse(response);
      if (status.account_state === "EMAIL_VERIFICATION_REQUIRED") throw new Error("Tài khoản cần xác minh email. Vui lòng liên hệ người cấp tài khoản để hoàn tất.");
      if (status.account_state === "PASSWORD_CHANGE_REQUIRED") throw new Error("Tài khoản cần đổi mật khẩu khởi tạo. Vui lòng hoàn tất với người cấp tài khoản trước khi đăng nhập.");
      if (status.token_type && status.token_type !== "ACCESS") throw new Error("Tài khoản chưa hoàn tất thiết lập để truy cập ứng dụng.");
      const tokens = tokensSchema.parse(response);
      if (response.role != null) clientRoleSchema.parse(response.role);
      await storage(async () => {
        if (version === sessionVersion) await SecureStore.setItemAsync(REFRESH_KEY, tokens.refresh_token);
      });
      if (version !== sessionVersion) return;
      set({ accessToken: tokens.access_token });
      const user = await loadProfile().catch((): AuthUser => {
        const role: ClientRole = response.role === "LECTURER" ? "LECTURER" : "STUDENT";
        return {
          userId: response.user_id ?? 1,
          fullName: response.username ?? email,
          username: response.username ?? email,
          role,
          avatarUrl: response.avatar_url ?? undefined,
          coverUrl: response.cover_url ?? undefined,
        };
      });
      if (version === sessionVersion) set({ user, hydrated: true });
    } catch (error) {
      if (version === sessionVersion) await invalidateSession();
      throw error;
    } finally { set({ signingIn: false }); }
  },
  logout: async () => {
    if (DEMO_MODE) return;
    // Request starts with the current token, then local access is revoked immediately.
    const revoke = api.post("/auth/logout", undefined, { skipRefresh: true }).catch(() => {});
    await invalidateSession();
    void revoke;
  },
}));
configureAuth({
  getAccessToken: () => useAuthStore.getState().accessToken,
  getSessionVersion: () => sessionVersion,
  refreshAccessToken: refreshSession,
  onUnauthorized: () => { void invalidateSession().catch(() => {}); },
});
