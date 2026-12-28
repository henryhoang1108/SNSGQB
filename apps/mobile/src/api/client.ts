import Constants from "expo-constants";
import { assertOnline } from "@/store/network.store";
import { isKnownExpiredToken, isOnboardingApi, isPublicApi } from "@/features/auth/access-policy";

/**
 * Client HTTP cho toàn bộ API.
 *
 * Hợp đồng (theo openapi.json):
 * - envelope: { code, message, data }; thành công là code === "0000"
 * - base path: /api/v1
 * - auth: Authorization: Bearer <access_token>
 * - 401 -> gọi /auth/native/refresh một lần, thất bại thì logout
 */

export interface ApiEnvelope<T> {
  code: string;
  message: string;
  data: T;
}

export interface ApiErrorBody {
  code: string;
  message: string;
  data: unknown;
}

export class ApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

const extra = (Constants.expoConfig?.extra ?? {}) as {
  apiBaseUrl?: string;
  wsBaseUrl?: string;
};

export const API_BASE_URL = extra.apiBaseUrl ?? "https://snsqb.duckdns.org/api/v1";
export const WS_URL = extra.wsBaseUrl ?? "wss://snsqb.duckdns.org/api/v1/ws";

type TokenProvider = () => string | null;
type RefreshHandler = () => Promise<string | null>;
type UnauthorizedHandler = () => void;

let getOnboardingToken: TokenProvider = () => null;
let getAccessToken: TokenProvider = () => null;
let refreshAccessToken: RefreshHandler = async () => null;
let onUnauthorized: UnauthorizedHandler = () => { };
let getSessionVersion = () => 0;
let isRestoring = () => false;

export function configureAuth(deps: {
  getAccessToken: TokenProvider;
  getOnboardingToken?: TokenProvider;
  refreshAccessToken: RefreshHandler;
  onUnauthorized: UnauthorizedHandler;
  getSessionVersion?: () => number;
  /** True while the saved account is shown and its token is still being renewed in the background. */
  isRestoring?: () => boolean;
}): void {
  getAccessToken = deps.getAccessToken;
  getOnboardingToken = deps.getOnboardingToken ?? (() => null);
  refreshAccessToken = deps.refreshAccessToken;
  onUnauthorized = deps.onUnauthorized;
  getSessionVersion = deps.getSessionVersion ?? (() => 0);
  isRestoring = deps.isRestoring ?? (() => false);
}

interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "DELETE" | "PATCH";
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined>;
  formData?: FormData;
  skipAuth?: boolean;
  onboarding?: boolean;
  skipRefresh?: boolean;
  signal?: AbortSignal;
  /** Slow operations (AI generation) may wait longer than the default 30 s. */
  timeoutMs?: number;
  expectNoContent?: boolean;
}
interface TransportResponse { status: number; ok: boolean; text: string }

// Không dùng URL.searchParams: polyfill URL của React Native chưa cài đặt set().
function buildUrl(path: string, query?: RequestOptions["query"]): string {
  const base = `${API_BASE_URL}${path.startsWith("/") ? path : `/${path}`}`;
  if (!query) return base;
  const qs = Object.entries(query)
    .filter(([, value]) => value !== undefined && value !== null)
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
    .join("&");
  return qs ? `${base}?${qs}` : base;
}

function isEncodedDevicePath(path: string, method: RequestOptions["method"]) {
  const match = /^\/devices\/([\w.~!'()*%-]+)(\/logout)?$/.exec(path);
  if (!match || method !== (match[2] ? "POST" : "DELETE")) return false;
  try {
    const id = decodeURIComponent(match[1]!);
    return id !== "." && id !== ".." && !/[\/%\\\x00-\x1f\x7f]/.test(id);
  } catch {
    return false;
  }
}

async function rawRequest(path: string, options: RequestOptions = {}, scopedToken?: string): Promise<TransportResponse> {
  assertOnline();
  // Runtime protection also covers dynamic paths; never send to admin endpoints.
  if (!path.startsWith("/") || /[?#\\]/.test(path) || path.split("/").some(p => p === ".." || p === ".")
    || (/%/.test(path) && !isEncodedDevicePath(path, options.method)) || /^\/(auth\/)?admin(\/|$)/.test(path)) {
    throw new Error("Không thể thực hiện yêu cầu này.");
  }
  const headers: Record<string, string> = { Accept: "application/json" };

  if (!options.skipAuth) {
    const token = scopedToken ?? (options.onboarding ? getOnboardingToken() : getAccessToken());
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  let body: BodyInit | undefined;
  if (options.formData) {
    body = options.formData;
  } else if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.body);
  }

  const controller = new AbortController();
  const abort = () => controller.abort();
  options.signal?.addEventListener("abort", abort);
  if (options.signal?.aborted) controller.abort();
  let timedOut = false;
  const timeout = setTimeout(() => { timedOut = true; abort(); }, options.timeoutMs ?? 30_000);
  try {
    const response = await fetch(buildUrl(path, options.query), {
      method: options.method ?? "GET", headers, body, signal: controller.signal,
    });
    return { status: response.status, ok: response.ok, text: await response.text() };
  } catch {
    if (timedOut) throw new ApiError("TIMEOUT", "Yêu cầu quá thời gian chờ. Vui lòng thử lại.", 0);
    if (options.signal?.aborted) throw new ApiError("CANCELLED", "Yêu cầu đã được hủy.", 0);
    throw new ApiError("NETWORK", "Không có kết nối mạng. Kiểm tra Wi-Fi hoặc 4G rồi thử lại.", 0);
  } finally {
    clearTimeout(timeout);
    options.signal?.removeEventListener("abort", abort);
  }
}

function isSuccessCode(code: string | undefined): boolean {
  if (!code) return false;
  const normalized = code.trim().toUpperCase();
  return (
    normalized === "0000" ||
    normalized === "1000" ||
    normalized === "0" ||
    normalized === "200" ||
    normalized === "SUCCESS" ||
    normalized === "OK"
  );
}

async function parse<T>(response: TransportResponse): Promise<T> {
  const text = response.text;
  let envelope: ApiEnvelope<T> | null = null;
  try {
    const body: unknown = text ? JSON.parse(text) : null;
    if (body && typeof body === "object") {
      const b = body as Record<string, unknown>;
      const code = b.code != null ? String(b.code) : "";
      const message = b.message != null ? String(b.message) : "";
      if ("data" in b) {
        envelope = { code, message, data: b.data as T };
      } else if (code) {
        envelope = { code, message, data: body as unknown as T };
      }
    }
  } catch {
    envelope = null;
  }

  if (!response.ok) {
    // Response lỗi vẫn bọc envelope — ưu tiên message tiếng Việt từ body.
    throw new ApiError(
      envelope?.code ?? String(response.status),
      envelope?.message.trim().toUpperCase() === "SUCCESS"
        ? "Hệ thống trả về phản hồi không hợp lệ. Vui lòng thử lại sau."
        : envelope?.message ?? `HTTP ${response.status}`,
      response.status,
    );
  }

  if (!envelope) throw new ApiError("9999", "Phản hồi không hợp lệ", response.status);
  // Explicit compatibility aliases across deployments. Never infer success from
  // message text alone; non-2xx responses above always remain errors. Feature
  // schemas still validate the unwrapped data, including auth/onboarding fields.
  if (!isSuccessCode(envelope.code)) {
    const codeLabel = /^[A-Z0-9_]{1,32}$/i.test(envelope.code) ? envelope.code : "không xác định";
    const message = envelope.message.trim().toUpperCase() === "SUCCESS"
      ? "Hệ thống đang gặp sự cố. Vui lòng thử lại sau."
      : envelope.message;
    throw new ApiError(envelope.code, message, response.status);
  }
  return envelope.data;
}

// Gộp các lần refresh đồng thời: nhiều request cùng nhận 401 chỉ gọi /auth/native/refresh một lần.
let refreshInFlight: { version: number; promise: Promise<string | null> } | null = null;

function refreshOnce(): Promise<string | null> {
  const version = getSessionVersion();
  if (!refreshInFlight || refreshInFlight.version !== version) {
    const promise = refreshAccessToken().finally(() => {
      if (refreshInFlight?.promise === promise) refreshInFlight = null;
    });
    refreshInFlight = { version, promise };
  }
  return refreshInFlight.promise;
}

/** Gọi API và unwrap envelope; tự refresh token một lần khi 401. */
export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const publicApi = isPublicApi(path, options.method ?? "GET");
  const onboarding = options.onboarding === true && isOnboardingApi(path, options.method ?? "GET");
  if (options.onboarding && !onboarding) throw new ApiError("AUTH_REQUIRED", "Thao tác không thuộc thiết lập tài khoản.", 401);
  if (onboarding) options = { ...options, skipRefresh: true };
  const currentAccessToken = onboarding ? getOnboardingToken : getAccessToken;
  if (publicApi) options = { ...options, skipAuth: true, skipRefresh: true };
  // On a fast start the screen opens with the saved account before the token is renewed; wait for that one renewal
  // instead of failing the first requests.
  if (!publicApi && !options.skipAuth && !onboarding && !options.skipRefresh && !currentAccessToken() && isRestoring()) {
    await refreshOnce();
  }
  if (!publicApi && (!currentAccessToken() || options.skipAuth)) {
    throw new ApiError("AUTH_REQUIRED", "Bạn cần đăng nhập để dùng chức năng này.", 401);
  }
  const version = getSessionVersion();
  let sentToken = currentAccessToken();
  function assertSession() {
    if (!options.skipAuth && version !== getSessionVersion()) throw new Error("Tài khoản đăng nhập đã thay đổi.");
  }
  if (!publicApi && isKnownExpiredToken(sentToken)) {
    if (options.skipRefresh) throw new ApiError("SESSION_EXPIRED", "Bạn đã bị đăng xuất. Vui lòng đăng nhập lại.", 401);
    const renewed = await refreshOnce();
    assertSession();
    if (!renewed || isKnownExpiredToken(renewed)) {
      onUnauthorized();
      throw new ApiError("SESSION_EXPIRED", "Bạn đã bị đăng xuất. Vui lòng đăng nhập lại.", 401);
    }
  }
  sentToken = currentAccessToken();
  let response = await rawRequest(path, options);
  assertSession();

  if (response.status === 401 && !options.skipAuth && !options.skipRefresh) {
    const currentToken = getAccessToken();
    const newToken = currentToken && currentToken !== sentToken ? currentToken : await refreshOnce();
    assertSession();
    if (!newToken) {
      onUnauthorized();
      throw new ApiError("9998", "Bạn đã bị đăng xuất", 401);
    }
    response = await rawRequest(path, options);
    assertSession();
    if (response.status === 401) onUnauthorized();
  }

  if (options.expectNoContent && response.status === 204 && !response.text.trim()) return undefined as T;
  return parse<T>(response);
}

/** Revocation is bound to the JWT that opened the vault, even if auth changes before it runs. */
export function captureHiddenVaultLock() {
  const token = getAccessToken();
  if (!token) return null;
  return async () => {
    const response = await rawRequest("/conversations/hidden/lock", { method: "POST" }, token);
    if (response.status === 200 && !response.text.trim()) return;
    await parse<void>(response);
  };
}

type CallOptions = Pick<RequestOptions, "skipAuth" | "skipRefresh" | "signal" | "onboarding" | "timeoutMs">;

export const api = {
  get: <T>(path: string, query?: RequestOptions["query"], opts?: CallOptions) => request<T>(path, { query, ...opts }),
  post: <T>(path: string, body?: unknown, opts?: CallOptions) =>
    request<T>(path, { method: "POST", body, ...opts }),
  put: <T>(path: string, body?: unknown, opts?: CallOptions) => request<T>(path, { method: "PUT", body, ...opts }),
  del: <T>(path: string) => request<T>(path, { method: "DELETE" }),
  upload: <T>(path: string, formData: FormData, query?: RequestOptions["query"]) =>
    request<T>(path, { method: "POST", formData, query }),
};
