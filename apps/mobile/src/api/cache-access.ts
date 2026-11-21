export function canDisplayCachedRead(error: unknown) {
  if (!error || typeof error !== "object") return true;
  if ("blockVerificationFailed" in error && error.blockVerificationFailed === true) return false;
  if ("status" in error && [401, 403, 404].includes(Number(error.status))) return false;
  return !("code" in error && ["BLOCKED", "BLOCK_UNKNOWN", "HIDDEN_CHAT_LOCKED", "SESSION_CHANGED", "AUTH_REQUIRED"].includes(String(error.code)));
}
