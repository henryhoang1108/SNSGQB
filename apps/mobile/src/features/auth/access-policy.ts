/** OpenAPI global bearerAuth applies unless an operation explicitly opts out. */
export function isPublicApi(path: string, method = "GET") {
  return method === "POST" && (path === "/auth/native/login" || path === "/auth/native/refresh");
}
/** Expiry check only; backend remains authoritative for signature, role and revocation. */
export function isKnownExpiredToken(token: string | null, now = Date.now()) {
  if (!token) return false;
  try {
    const payload = token.split(".")[1];
    if (!payload) return false;
    const base64 = payload.replace(/-/g, "+").replace(/_/g, "/");
    const claims: unknown = JSON.parse(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "=")));
    return !!claims && typeof claims === "object" && "exp" in claims && typeof claims.exp === "number" && claims.exp * 1000 <= now;
  } catch { return false; }
}

export function isOnboardingApi(path: string, method: string) {
  return method === "POST" && (path === "/auth/change-password" ||
    path === "/auth/email-verification/request" || path === "/auth/email-verification/confirm");
}

/** Signed in: a live, unexpired token, or reopened offline from the profile saved on this device. */
export function hasSession(s: { user: unknown; accessToken: string | null; offline?: boolean }) {
  return !!s.user && (s.offline === true || (!!s.accessToken && !isKnownExpiredToken(s.accessToken)));
}
