import { useEffect } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { ApiError } from "@/api/client";
import { useAuthStore, getAuthSessionVersion } from "@/store/auth.store";
import { OfflineError, useNetworkStore } from "@/store/network.store";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { draftKey } from "./storage";
import { getComments, getPost, getPostCollection, socialError, writeSocial } from "@/features/social/service";
import { invalidateSocial, recordReaction, recordSocialSuccess } from "@/features/social/queries";
import { isMine, type Comment, type CommentTarget, type CreatePost, type ReactionTarget, type ReactionType } from "@/features/social/model";
import { updateMyProfile } from "@/features/profile/service";
import { acceptProfile, profileKey } from "@/features/profile/hooks";
import type { Profile, ProfileUpdate } from "@/features/profile/model";
import { queryClient } from "@/api/query-client";
import { errorMessage } from "@/utils/errors";

/**
 * Actions taken while offline, sent in order once the device is online again.
 *
 * Safety rules, because the server has no idempotency keys:
 * - Reactions toggle on the server ("same reaction again removes it"), so only the wanted final
 *   state is kept, and the server's current state is read before anything is sent.
 * - Comments and posts are marked "attempted" (and saved) before the request. A later attempt
 *   first looks for the item on the server, so a lost reply or a closed app never posts twice.
 * - Profile edits keep only the latest version.
 * Everything is stored per account and removed on logout with the other offline data.
 */
type Base = { id: string; userId: number; createdAt: string; attempted?: boolean; knownIds?: number[]; error?: string; failures?: number };
export type SyncItem = Base & (
  | { kind: "reaction"; target: ReactionTarget; desired: ReactionType | null }
  | { kind: "comment"; target: CommentTarget; content: string; parent?: Comment; mediaUrl?: string }
  | { kind: "post"; body: CreatePost }
  | { kind: "profile"; update: ProfileUpdate });
type NewItem = SyncItem extends infer T ? T extends SyncItem ? Omit<T, keyof Base> : never : never;

export const useSyncQueue = create<{ items: SyncItem[]; running: boolean }>(() => ({ items: [], running: false }));
const currentUserId = () => useAuthStore.getState().user?.userId ?? null;
const key = (userId: number) => draftKey("sync-queue", userId);

function save(userId: number) {
  const items = useSyncQueue.getState().items.filter(item => item.userId === userId);
  void (items.length ? AsyncStorage.setItem(key(userId), JSON.stringify(items)) : AsyncStorage.removeItem(key(userId))).catch(() => {});
}
function update(change: (items: SyncItem[]) => SyncItem[]) {
  useSyncQueue.setState(state => ({ items: change(state.items) }));
  const id = currentUserId(); if (id != null) save(id);
}
const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

export function enqueue(item: NewItem) {
  const userId = currentUserId(); if (userId == null) return;
  const full = { ...item, id: newId(), userId, createdAt: new Date().toISOString() } as SyncItem;
  update(items => {
    // One wanted state per reaction target and one profile version: the newest replaces the older one.
    const rest = items.filter(old => !(old.userId === userId && (
      (full.kind === "reaction" && old.kind === "reaction" && old.target.type === full.target.type && old.target.id === full.target.id)
      || (full.kind === "profile" && old.kind === "profile"))));
    return [...rest, full];
  });
}
export function removeSyncItem(id: string) { update(items => items.filter(item => item.id !== id)); }
export function retrySyncItem(id: string) { update(items => items.map(item => item.id === id ? { ...item, error: undefined, failures: 0 } : item)); }
export function pendingReaction(target: ReactionTarget) {
  const userId = currentUserId();
  const item = useSyncQueue.getState().items.find(i => i.userId === userId && i.kind === "reaction" && i.target.type === target.type && i.target.id === target.id);
  return item?.kind === "reaction" ? item : undefined;
}

export async function restoreSyncQueue(userId: number) {
  try {
    const raw = await AsyncStorage.getItem(key(userId));
    const saved = raw ? (JSON.parse(raw) as SyncItem[]).filter(item => item?.userId === userId && typeof item.kind === "string") : [];
    if (currentUserId() !== userId) return;
    useSyncQueue.setState(state => ({ items: [...state.items.filter(i => i.userId === userId), ...saved.filter(s => !state.items.some(i => i.id === s.id))] }));
  } catch { /* a broken copy only loses the queue */ }
}

/** Items of the signed-in account. */
export function useMySyncItems() {
  const userId = useAuthStore(s => s.user?.userId);
  return useSyncQueue(s => s.items).filter(item => item.userId === userId);
}

type Outcome = "done" | "wait" | { error: string };
/** Network gone, session refreshing, server busy: keep the item and try again later. */
function transient(error: unknown) {
  if (error instanceof OfflineError) return true;
  if (!(error instanceof ApiError)) return false;
  return ["NETWORK", "TIMEOUT", "UNCERTAIN"].includes(error.code) || error.status === 401 || error.status === 429 || error.status >= 500;
}

async function sendReaction(owner: string, item: Extract<SyncItem, { kind: "reaction" }>): Promise<Outcome> {
  // Two rounds at most: the server toggles, so every send is decided from its current state.
  for (let round = 0; round < 2; round++) {
    const post = await getPost(owner, item.target.id);
    const current = post.my_reaction ?? null;
    if (current === item.desired) {
      recordReaction(owner, item.target, { my_reaction: current, total_count: post.react_count, reaction_counts: post.reaction_counts });
      return "done";
    }
    const send = item.desired ?? current!;
    const result = await writeSocial(owner, { kind: "reaction", target: item.target, reaction: send });
    if (result.kind === "reaction") {
      recordReaction(owner, item.target, result.data);
      if ((result.data.my_reaction ?? null) === item.desired) return "done";
    }
  }
  return { error: "Chưa đồng bộ được cảm xúc. Hãy mở bài viết để kiểm tra lại." };
}

/** My items with the same content currently on the server (newest first page). */
async function findMine(owner: string, item: Extract<SyncItem, { kind: "comment" | "post" }>) {
  const me = currentUserId();
  if (item.kind === "comment") {
    const page = await getComments(owner, item.target, item.parent?.comment_id ?? undefined, undefined, undefined, "newest", item.parent);
    return (page.items ?? []).filter(row => isMine(row.author, me ?? undefined) && (row.content ?? "") === item.content.trim() && row.comment_id != null).map(row => row.comment_id!);
  }
  const page = await getPostCollection(owner, { kind: "mine" }, undefined, undefined, 20);
  return (page.items ?? []).filter(row => (row.content ?? "").trim() === (item.body.content ?? "").trim() && row.post_id != null).map(row => row.post_id!);
}

async function sendCreation(owner: string, item: Extract<SyncItem, { kind: "comment" | "post" }>): Promise<Outcome> {
  const found = await findMine(owner, item);
  if (item.attempted) {
    // A previous attempt may have reached the server: anything new with the same content means it did.
    if (found.some(id => !(item.knownIds ?? []).includes(id))) {
      if (item.kind === "comment") await invalidateSocial(owner, item.target.type === "POST" ? item.target.id : undefined);
      else await invalidateSocial(owner);
      return "done";
    }
  } else {
    update(items => items.map(i => i.id === item.id ? { ...i, attempted: true, knownIds: found } : i));
  }
  const action = item.kind === "comment"
    ? { kind: "comment" as const, target: item.target, content: item.content, ...(item.parent ? { parent: item.parent } : {}), ...(item.mediaUrl ? { mediaUrl: item.mediaUrl } : {}) }
    : { kind: "createPost" as const, body: item.body };
  const result = await writeSocial(owner, action);
  recordSocialSuccess(result, { owner, action });
  return "done";
}

async function sendProfile(item: Extract<SyncItem, { kind: "profile" }>): Promise<Outcome> {
  const version = getAuthSessionVersion();
  const profile = await updateMyProfile(item.update);
  acceptProfile(profile, version);
  return "done";
}

let running = false;
export async function flushSyncQueue(owner: string) {
  if (running) return; running = true; useSyncQueue.setState({ running: true });
  try {
    for (;;) {
      const userId = currentUserId();
      const item = useSyncQueue.getState().items.find(i => i.userId === userId && !i.error);
      if (!item || owner !== questionBankScope() || useNetworkStore.getState().online === false) return;
      let outcome: Outcome;
      try {
        outcome = item.kind === "reaction" ? await sendReaction(owner, item)
          : item.kind === "profile" ? await sendProfile(item)
          : await sendCreation(owner, item);
      } catch (error) {
        if (owner !== questionBankScope()) return;
        if (transient(error)) {
          // Give up on automatic retries after repeated server trouble, so nothing loops forever.
          const failures = (useSyncQueue.getState().items.find(i => i.id === item.id)?.failures ?? 0) + 1;
          update(items => items.map(i => i.id === item.id ? { ...i, failures, ...(failures >= 5 ? { error: "Hệ thống đang bận. Bấm Thử lại sau ít phút." } : {}) } : i));
          return;
        }
        outcome = { error: item.kind === "profile" ? errorMessage(error, "Không lưu được hồ sơ.") : socialError(error) };
      }
      if (owner !== questionBankScope()) return;
      if (outcome === "done") removeSyncItem(item.id);
      else if (outcome === "wait") return;
      else { const message = outcome.error; update(items => items.map(i => i.id === item.id ? { ...i, error: message } : i)); }
    }
  } finally { running = false; useSyncQueue.setState({ running: false }); }
}

/** Shows a queued profile edit right away; the server's answer replaces it after syncing. */
export function applyQueuedProfile(update: ProfileUpdate) {
  const userId = currentUserId(); if (userId == null) return;
  queryClient.setQueryData<Profile>(profileKey(getAuthSessionVersion(), userId), previous => previous ? { ...previous, ...update } as Profile : previous);
}

/** Mounted once at the app root: restores the queue after sign-in and sends it whenever the device is online. */
export function useSyncQueueRunner() {
  const userId = useAuthStore(s => s.user?.userId);
  const online = useNetworkStore(s => s.online);
  const waiting = useSyncQueue(s => s.items.some(i => i.userId === userId && !i.error));
  useEffect(() => { if (userId != null) void restoreSyncQueue(userId); }, [userId]);
  useEffect(() => {
    if (userId == null || online === false || !waiting) return;
    const run = () => { const owner = questionBankScope(); if (owner) void flushSyncQueue(owner); };
    run();
    const timer = setInterval(run, 30_000);
    return () => clearInterval(timer);
  }, [userId, online, waiting]);
}
