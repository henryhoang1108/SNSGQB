import { create } from "zustand";
import { ApiError, captureHiddenVaultLock } from "@/api/client";
import { queryClient } from "@/api/query-client";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { useAuthStore } from "@/store/auth.store";
import { manageChatPin } from "./hidden-vault.api";
import type { ConversationPages } from "./message-cache";

type VaultState = {
  owner: string | null;
  epoch: number;
  expiresAt: number | null;
  roomId: number | null;
  handoff: boolean;
  knownHidden: Record<number, true>;
  visibleHidden: Record<number, true>;
  pendingLock: boolean;
  lockFailed: boolean;
  serverLocked: boolean;
};
export const useHiddenVault = create<VaultState>(() => ({
  owner: null, epoch: 0, expiresAt: null, roomId: null, handoff: false,
  knownHidden: {}, visibleHidden: {}, pendingLock: false, lockFailed: false, serverLocked: false,
}));

type VaultRequest = {
  owner: string;
  token: string;
  revoke: () => Promise<void>;
  unlock?: Promise<number | undefined>;
  lock?: Promise<void>;
  pending: boolean;
};
let current: VaultRequest | undefined;
const pending = new Set<VaultRequest>();
let expiryTimer: ReturnType<typeof setTimeout> | undefined;

function sameAuthorization(work: VaultRequest) {
  return work.owner === questionBankScope() && work.token === useAuthStore.getState().accessToken;
}

export function hiddenVaultError() {
  return new ApiError("HIDDEN_CHAT_LOCKED", "Kho hội thoại ẩn đã khóa. Hãy mở khóa bằng PIN.", 403);
}
export function isHiddenVaultOpen(owner: string, state = useHiddenVault.getState()) {
  return state.owner === owner && state.expiresAt != null && state.expiresAt > Date.now() &&
    current?.owner === owner && sameAuthorization(current) && !state.pendingLock;
}
export function isKnownHiddenConversation(owner: string, id: number) {
  const state = useHiddenVault.getState();
  return state.owner === owner && state.knownHidden[id] === true;
}
function purgeRoom(owner: string, id: number) {
  queryClient.removeQueries({ queryKey: ["chat", owner, "direct-peer", id] });
  queryClient.removeQueries({ queryKey: ["chat", owner, "messages", id] });
  queryClient.removeQueries({ queryKey: ["chat", owner, "members", id] });
  queryClient.removeQueries({ queryKey: ["chat", owner, "room-access", id] });
  queryClient.removeQueries({ queryKey: ["chat-pending-message", owner, id] });
}
function purgeVault(owner: string, known: Record<number, true>) {
  queryClient.removeQueries({ queryKey: ["chat", owner, "hidden"] });
  queryClient.removeQueries({ queryKey: ["chat", owner, "vault-room"] });
  for (const id of Object.keys(known)) purgeRoom(owner, Number(id));
}
export function markHiddenConversations(owner: string, ids: number[], revealedByVault = false) {
  if (owner !== questionBankScope() || ids.length === 0) return;
  const state = useHiddenVault.getState();
  const known = state.owner === owner ? state.knownHidden : {};
  const visible = state.owner === owner ? state.visibleHidden : {};
  const fresh = ids.filter(id => !known[id]);
  const revealed = revealedByVault ? ids.filter(id => !visible[id]) : [];
  if (!fresh.length && !revealed.length) return;
  useHiddenVault.setState({
    owner,
    knownHidden: { ...known, ...Object.fromEntries(fresh.map(id => [id, true as const])) },
    visibleHidden: { ...visible, ...Object.fromEntries(revealed.map(id => [id, true as const])) },
  });
  for (const id of fresh) purgeRoom(owner, id);
  if (fresh.length) queryClient.setQueryData<ConversationPages>(["chat", owner, "conversations"], data => data && {
    ...data, pages: data.pages.map(page => ({ ...page, items: page.items?.filter(item => !fresh.includes(item.conversation_id ?? -1)) })),
  });
}
export function markConversationUnhidden(owner: string, id: number) {
  const state = useHiddenVault.getState();
  if (state.owner !== owner || !state.knownHidden[id]) return;
  const knownHidden = { ...state.knownHidden }, visibleHidden = { ...state.visibleHidden };
  delete knownHidden[id]; delete visibleHidden[id];
  useHiddenVault.setState({ knownHidden, visibleHidden });
  purgeRoom(owner, id);
}

function syncLock(work: VaultRequest): Promise<void> {
  if (work.lock) return work.lock;
  if (!work.pending) return Promise.resolve();
  const task = (async () => {
    try {
      // The server may still be processing unlock. Send the lock after that request settles.
      await work.unlock?.catch(() => {});
      await work.revoke();
      work.pending = false;
      pending.delete(work);
      if (current === work) useHiddenVault.setState({ pendingLock: false, lockFailed: false });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401 && !sameAuthorization(work)) {
        work.pending = false;
        pending.delete(work);
        return;
      }
      if (current === work) useHiddenVault.setState({ pendingLock: true, lockFailed: true });
      throw error;
    } finally {
      work.lock = undefined;
    }
  })();
  work.lock = task;
  return task;
}

export function lockHiddenVault(owner: string): Promise<void> {
  const state = useHiddenVault.getState();
  if (state.owner !== owner) return Promise.resolve();
  if (expiryTimer) clearTimeout(expiryTimer);
  expiryTimer = undefined;
  const work = current?.owner === owner ? current : undefined;
  const needsLock = !!work && (state.expiresAt != null || !!work.unlock || work.pending);
  useHiddenVault.setState({
    epoch: state.epoch + 1, expiresAt: null, roomId: null, handoff: false, visibleHidden: {},
    pendingLock: needsLock, lockFailed: needsLock && state.lockFailed,
  });
  purgeVault(owner, state.knownHidden);
  if (!work || !needsLock) return Promise.resolve();
  work.pending = true;
  pending.add(work);
  return syncLock(work);
}
export function syncPendingHiddenVaultLocks() {
  for (const work of pending) void syncLock(work).catch(() => {});
}

export function invalidateHiddenVaultAuthorization() {
  const state = useHiddenVault.getState();
  const owner = questionBankScope();
  if (state.owner == null || (state.owner === owner && (!current || sameAuthorization(current)))) return;
  void lockHiddenVault(state.owner).catch(() => {});
  current = undefined;
  useHiddenVault.setState({
    owner, knownHidden: owner === state.owner ? state.knownHidden : {}, visibleHidden: {}, pendingLock: false, lockFailed: false, serverLocked: false,
  });
}

export async function unlockHiddenVault(owner: string, pin: string): Promise<boolean> {
  invalidateHiddenVaultAuthorization();
  const token = useAuthStore.getState().accessToken;
  if (!token || owner !== questionBankScope()) throw hiddenVaultError();
  if (isHiddenVaultOpen(owner)) return true;
  const initial = useHiddenVault.getState();
  if (initial.owner !== owner) useHiddenVault.setState({ owner, knownHidden: {}, visibleHidden: {} });
  const epoch = useHiddenVault.getState().epoch;
  if (current?.unlock) throw new Error("Đang xác minh PIN. Vui lòng chờ.");
  if (current?.pending) await syncLock(current);
  if (epoch !== useHiddenVault.getState().epoch || owner !== questionBankScope() || token !== useAuthStore.getState().accessToken) return false;

  const revoke = captureHiddenVaultLock();
  if (!revoke) throw hiddenVaultError();
  const work: VaultRequest = { owner, token, revoke, pending: false };
  current = work;
  const result = manageChatPin(owner, "unlock", { pin });
  work.unlock = result;
  const isCurrent = () => current === work && sameAuthorization(work) && useHiddenVault.getState().epoch === epoch;
  try {
    const expiresAt = await result;
    if (!isCurrent()) return false;
    if (expiresAt == null || !Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
      throw new ApiError("INVALID_RESPONSE", "Quyền mở kho đã hết hạn hoặc chưa được xác nhận.", 200);
    }
    useHiddenVault.setState({ expiresAt, pendingLock: false, lockFailed: false, serverLocked: false });
    const expire = () => {
      if (!isCurrent()) return;
      if (Date.now() >= expiresAt) void lockHiddenVault(owner).catch(() => {});
      else expiryTimer = setTimeout(expire, Math.min(expiresAt - Date.now(), 2_147_483_647));
    };
    expire();
    return true;
  } catch (error) {
    if (!isCurrent()) return false;
    // A timeout or invalid success can leave a grant on the server.
    if (error instanceof ApiError && (error.status === 0 || (error.status >= 200 && error.status < 300) || error.status >= 500)) {
      void lockHiddenVault(owner).catch(() => {});
    }
    throw error;
  } finally {
    work.unlock = undefined;
  }
}

export function openHiddenRoom(owner: string, id: number) {
  const state = useHiddenVault.getState();
  if (!isHiddenVaultOpen(owner, state) || !state.visibleHidden[id]) return false;
  useHiddenVault.setState({ roomId: id, handoff: true });
  return true;
}
export function leaveHiddenList(owner: string) {
  const state = useHiddenVault.getState();
  if (state.owner !== owner) return;
  if (state.handoff) { useHiddenVault.setState({ handoff: false }); return; }
  void lockHiddenVault(owner).catch(() => {});
}
export function leaveHiddenRoom(owner: string, id: number) {
  const state = useHiddenVault.getState();
  if (state.owner === owner && state.roomId === id) void lockHiddenVault(owner).catch(() => {});
}
export function returnToHiddenList(owner: string, id: number) {
  const state = useHiddenVault.getState();
  if (state.owner === owner && state.roomId === id) useHiddenVault.setState({ roomId: null, handoff: false });
}
export function assertHiddenVaultGrant(owner: string, epoch: number, roomId?: number) {
  const state = useHiddenVault.getState();
  if (!isHiddenVaultOpen(owner, state) || state.epoch !== epoch ||
      (roomId != null && (state.roomId !== roomId || !state.visibleHidden[roomId]))) throw hiddenVaultError();
}
export function canUseHiddenRoom(owner: string, id: number, epoch: number) {
  const state = useHiddenVault.getState();
  return isHiddenVaultOpen(owner, state) && state.epoch === epoch && state.roomId === id && state.visibleHidden[id] === true;
}
export function guardHiddenConversation(owner: string, id: number) {
  const epoch = isKnownHiddenConversation(owner, id) ? useHiddenVault.getState().epoch : undefined;
  const assertAccess = () => {
    if (epoch !== undefined) assertHiddenVaultGrant(owner, epoch, id);
    else if (isKnownHiddenConversation(owner, id)) throw hiddenVaultError();
  };
  assertAccess();
  return assertAccess;
}
export function observeHiddenLocked(owner: string, error: unknown, id?: number) {
  if (!(error instanceof ApiError) || error.code !== "HIDDEN_CHAT_LOCKED" || owner !== questionBankScope()) return;
  if (id != null) markHiddenConversations(owner, [id]);
  const state = useHiddenVault.getState();
  if (state.owner === owner && state.expiresAt != null) {
    useHiddenVault.setState({ serverLocked: true });
    void lockHiddenVault(owner).catch(() => {});
  }
}
