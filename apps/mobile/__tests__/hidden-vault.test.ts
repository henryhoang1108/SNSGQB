jest.mock("@/api/client", () => {
  class ApiError extends Error { code: string; status: number; constructor(code: string, message: string, status: number) { super(message); this.code = code; this.status = status; } }
  return { ApiError, api: { get: jest.fn(), post: jest.fn() }, captureHiddenVaultLock: jest.fn() };
});
jest.mock("@/store/auth.store", () => {
  const { create } = jest.requireActual<typeof import("zustand")>("zustand");
  return { getAuthSessionVersion: jest.fn(() => 1), useAuthStore: create(() => ({ user: null, accessToken: null, hydrated: true })) };
});
jest.mock("@/store/network.store", () => ({ useNetworkStore: { getState: () => ({ online: true }) } }));

import { api, ApiError, captureHiddenVaultLock } from "@/api/client";
import { queryClient } from "@/api/query-client";
import { getAuthSessionVersion, useAuthStore } from "@/store/auth.store";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { assertHiddenVaultGrant, invalidateHiddenVaultAuthorization, isHiddenVaultOpen, lockHiddenVault,
  markHiddenConversations, openHiddenRoom, syncPendingHiddenVaultLocks, unlockHiddenVault, useHiddenVault } from "../src/features/chat/hidden-vault";
import { getMessages, getVaultConversations, verifyVisibleConversation } from "../src/features/chat/service";
import { handleHiddenVaultAppState } from "../src/features/chat/hidden-vault.lifecycle";

const user = { userId: 1, role: "STUDENT" as const, username: "student", fullName: "Student" };
let revoke: jest.Mock<Promise<void>>;
let authVersion = 0;
const owner = () => questionBankScope()!;
const expires = (ms = 60_000) => ({ expires_at: new Date(Date.now() + ms).toISOString() });
const settle = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  jest.mocked(getAuthSessionVersion).mockReturnValue(++authVersion);
  useAuthStore.setState({ user, accessToken: "fixture-jwt-" + authVersion });
  invalidateHiddenVaultAuthorization();
  revoke = jest.fn<Promise<void>, []>().mockResolvedValue(undefined);
  jest.mocked(captureHiddenVaultLock).mockReturnValue(revoke);
  jest.mocked(api.post).mockResolvedValue(expires());
});
afterEach(async () => {
  revoke.mockResolvedValue(undefined);
  await lockHiddenVault(owner()).catch(() => {});
  useAuthStore.setState({ user: null, accessToken: null });
  invalidateHiddenVaultAuthorization();
  syncPendingHiddenVaultLocks();
  await settle();
  queryClient.clear();
  jest.useRealTimers();
});

test("opens only on a verified expiry and locks automatically at that time", async () => {
  const session = owner();
  jest.mocked(api.post).mockResolvedValueOnce(expires(1000));
  await expect(unlockHiddenVault(session, "012345")).resolves.toBe(true);
  expect(api.post).toHaveBeenCalledWith("/conversations/hidden/unlock", { pin: "012345" }, { skipRefresh: true });
  expect(isHiddenVaultOpen(session)).toBe(true);
  jest.advanceTimersByTime(1000);
  expect(isHiddenVaultOpen(session)).toBe(false);
  expect(useHiddenVault.getState().expiresAt).toBeNull();
  await settle();
  expect(revoke).toHaveBeenCalledTimes(1);
});

test("background erases private history, attempts, list and previews synchronously", async () => {
  const session = owner();
  await unlockHiddenVault(session, "123456");
  const epoch = useHiddenVault.getState().epoch;
  markHiddenConversations(session, [7], true);
  expect(openHiddenRoom(session, 7)).toBe(true);
  const keys = [
    ["chat", session, "vault-room", 7, epoch], ["chat", session, "hidden", epoch],
    ["chat", session, "messages", 7], ["chat-pending-message", session, 7],
  ];
  keys.forEach(key => queryClient.setQueryData(key, { sensitive: true }));
  handleHiddenVaultAppState("background");
  expect(isHiddenVaultOpen(session)).toBe(false);
  keys.forEach(key => expect(queryClient.getQueryData(key)).toBeUndefined());
  expect(() => assertHiddenVaultGrant(session, epoch, 7)).toThrow();
  await settle();
  expect(revoke).toHaveBeenCalledTimes(1);
});

test("an unlock response arriving after exit cannot reopen and server lock follows unlock", async () => {
  let finish!: (data: unknown) => void;
  jest.mocked(api.post).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  const session = owner();
  const opening = unlockHiddenVault(session, "123456");
  const locking = lockHiddenVault(session);
  await settle();
  expect(revoke).not.toHaveBeenCalled();
  finish(expires());
  await expect(opening).resolves.toBe(false);
  await locking;
  expect(revoke).toHaveBeenCalledTimes(1);
  expect(isHiddenVaultOpen(session)).toBe(false);
});

test("offline lock stays pending and is reconciled before another unlock can be sent", async () => {
  const session = owner();
  await unlockHiddenVault(session, "123456");
  revoke.mockRejectedValue(new ApiError("NETWORK", "Offline", 0));
  await expect(lockHiddenVault(session)).rejects.toMatchObject({ code: "NETWORK" });
  expect(isHiddenVaultOpen(session)).toBe(false);
  expect(useHiddenVault.getState()).toMatchObject({ pendingLock: true, lockFailed: true });
  await expect(unlockHiddenVault(session, "123456")).rejects.toMatchObject({ code: "NETWORK" });
  expect(api.post).toHaveBeenCalledTimes(1);
  revoke.mockResolvedValue(undefined);
  syncPendingHiddenVaultLocks();
  await settle();
  expect(useHiddenVault.getState()).toMatchObject({ pendingLock: false, lockFailed: false });
  await expect(unlockHiddenVault(session, "123456")).resolves.toBe(true);
});

test("logout and a new account discard the old grant and lock with the old session binding", async () => {
  const oldOwner = owner();
  await unlockHiddenVault(oldOwner, "123456");
  markHiddenConversations(oldOwner, [7], true);
  useAuthStore.setState({ user: { ...user, userId: 2 }, accessToken: "other-jwt" });
  invalidateHiddenVaultAuthorization();
  const newRevoke = jest.fn().mockResolvedValue(undefined);
  jest.mocked(captureHiddenVaultLock).mockReturnValue(newRevoke);
  await settle();
  expect(revoke).toHaveBeenCalledTimes(1);
  expect(newRevoke).not.toHaveBeenCalled();
  expect(isHiddenVaultOpen(owner())).toBe(false);
  expect(useHiddenVault.getState().knownHidden).toEqual({});
});

test("regular navigation never verifies a hidden room and no hidden history is fetched without a grant", async () => {
  const session = owner();
  jest.mocked(api.get).mockResolvedValueOnce({ items: [{ conversation_id: 7, hidden_at: "2026-11-20T00:00:00Z" }] });
  await expect(verifyVisibleConversation(session, 7)).rejects.toMatchObject({ code: "HIDDEN_CHAT_LOCKED" });
  await expect(getMessages(session, 7)).rejects.toMatchObject({ code: "HIDDEN_CHAT_LOCKED" });
  expect(api.get).toHaveBeenCalledTimes(1);
});

test("a room hidden after inbox verification cannot return its history to the ordinary room", async () => {
  const session = owner();
  const visible = { items: [{ conversation_id: 7 }] };
  const hiddenAt = "2026-11-20T00:00:00Z";
  jest.mocked(api.get).mockResolvedValueOnce(visible)
    .mockResolvedValueOnce({ conversation_id: 7, hidden_at: hiddenAt, messages: [{ content: "Private" }] })
    .mockResolvedValueOnce({ items: [{ conversation_id: 7, hidden_at: hiddenAt }] });
  await expect(verifyVisibleConversation(session, 7)).resolves.toBe(true);
  await expect(getMessages(session, 7)).rejects.toMatchObject({ code: "HIDDEN_CHAT_LOCKED" });
  expect(useHiddenVault.getState().knownHidden[7]).toBe(true);
});

test("a history cutoff on a still-visible conversation preserves access to its messages", async () => {
  const history = { conversation_id: 7, hidden_at: "2026-11-20T00:00:00Z", messages: [{ content: "Visible" }] };
  jest.mocked(api.get).mockResolvedValueOnce(history).mockResolvedValueOnce({ items: [{ conversation_id: 7 }] });
  await expect(getMessages(owner(), 7)).resolves.toEqual(history);
  expect(useHiddenVault.getState().knownHidden[7]).toBeUndefined();
});

test("a vault list response that arrives after revocation cannot restore content", async () => {
  const session = owner();
  await unlockHiddenVault(session, "123456");
  const epoch = useHiddenVault.getState().epoch;
  let finish!: (data: unknown) => void;
  jest.mocked(api.get).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  const reading = getVaultConversations(session, epoch);
  await lockHiddenVault(session);
  finish({ items: [{ conversation_id: 7, display_name: "Sensitive room" }] });
  await expect(reading).rejects.toMatchObject({ code: "HIDDEN_CHAT_LOCKED" });
  expect(useHiddenVault.getState().visibleHidden).toEqual({});
});

test("backend locks and rate limits do not grant access", async () => {
  const session = owner();
  jest.mocked(api.post).mockRejectedValueOnce(new ApiError("RATE_LIMITED", "Too many attempts", 429));
  await expect(unlockHiddenVault(session, "123456")).rejects.toMatchObject({ status: 429 });
  expect(isHiddenVaultOpen(session)).toBe(false);
  await unlockHiddenVault(session, "123456");
  jest.mocked(api.get).mockRejectedValueOnce(new ApiError("HIDDEN_CHAT_LOCKED", "Locked", 403));
  await expect(getVaultConversations(session, useHiddenVault.getState().epoch)).rejects.toMatchObject({ code: "HIDDEN_CHAT_LOCKED" });
  expect(isHiddenVaultOpen(session)).toBe(false);
  expect(useHiddenVault.getState().serverLocked).toBe(true);
});

test("a late hidden-room history response is discarded even when the backend returns success", async () => {
  const session = owner();
  await unlockHiddenVault(session, "123456");
  markHiddenConversations(session, [7], true);
  expect(openHiddenRoom(session, 7)).toBe(true);
  let finish!: (data: unknown) => void;
  jest.mocked(api.get).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  const reading = getMessages(session, 7);
  await lockHiddenVault(session);
  finish({ conversation_id: 7, conversation_type: "GROUP", messages: [{ message_id: 1, content: "Sensitive" }] });
  await expect(reading).rejects.toMatchObject({ code: "HIDDEN_CHAT_LOCKED" });
});
