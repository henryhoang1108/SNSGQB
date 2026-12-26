import { AppState } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { dehydrate, hydrate, type DehydratedState, type Query } from "@tanstack/react-query";
import { create } from "zustand";
import { queryClient } from "@/api/query-client";

/**
 * On-device copies so the app stays useful offline: the last profile (to reopen the app without a
 * network), the query cache (to show what was loaded last time) and drafts. Everything sits under
 * one prefix and is wiped on logout, so another account on the same phone never sees it.
 */
const PREFIX = "sqb.offline.";
const USER_KEY = `${PREFIX}user`;
const cacheKey = (userId: number) => `${PREFIX}cache.${userId}`;
export const draftKey = (name: string, userId: number) => `${PREFIX}draft.${name}.${userId}`;
/** Query keys carry a per-run session scope ("live:<version>:<user>"); it is stored as a placeholder. */
export const SCOPE_TOKEN = "@@scope@@";
const MAX_BYTES = 1_500_000;

export const useOfflineCache = create<{ savedAt: number | null }>(() => ({ savedAt: null }));

export async function saveOfflineUser(user: unknown) {
  try { await AsyncStorage.setItem(USER_KEY, JSON.stringify(user)); } catch { /* storage full: offline reopen just won't work */ }
}
export async function loadOfflineUser<T>(): Promise<T | null> {
  try { const raw = await AsyncStorage.getItem(USER_KEY); return raw ? JSON.parse(raw) as T : null; } catch { return null; }
}
export async function clearOfflineData() {
  useOfflineCache.setState({ savedAt: null });
  try {
    const keys = (await AsyncStorage.getAllKeys()).filter(k => k.startsWith(PREFIX));
    if (keys.length) await AsyncStorage.multiRemove(keys);
  } catch { /* nothing to clear */ }
}

export function swapScope(json: string, from: string, to: string) { return json.split(from).join(to); }

/** Which loaded queries are worth keeping: successful reads, never PIN-protected hidden chats. */
export function keepQuery(key: readonly unknown[], visibleConversations: Set<number>) {
  const parts = key.map(String);
  // Never PIN-protected chats; never short-lived live data (online status) that is wrong once saved.
  if (parts.some(p => p === "hidden" || p === "vault-room" || p === "room-access" || p === "presence")) return false;
  if (parts[0] === "chat" && parts[2] === "messages") return visibleConversations.has(Number(key[3]));
  return true;
}
function conversationIds(): Set<number> {
  const ids = new Set<number>();
  for (const q of queryClient.getQueryCache().findAll({ predicate: q => q.queryKey[0] === "chat" && q.queryKey[2] === "conversations" })) {
    for (const m of JSON.stringify(q.state.data ?? null).matchAll(/"conversation_id":(\d+)/g)) ids.add(Number(m[1]));
  }
  return ids;
}

export function snapshotCache(scope: string): string | null {
  const visible = conversationIds();
  const state = dehydrate(queryClient, { shouldDehydrateQuery: (q: Query) => q.state.status === "success" && q.state.data !== undefined && keepQuery(q.queryKey, visible) });
  // Newest first; drop the oldest reads if the copy grows beyond what AsyncStorage holds comfortably.
  state.queries.sort((a, b) => b.state.dataUpdatedAt - a.state.dataUpdatedAt);
  let json = JSON.stringify(state);
  while (json.length > MAX_BYTES && state.queries.length > 1) { state.queries.splice(Math.ceil(state.queries.length * 0.8)); json = JSON.stringify(state); }
  return json.length > MAX_BYTES ? null : swapScope(json, scope, SCOPE_TOKEN);
}

export async function restoreCache(userId: number, scope: string) {
  try {
    const raw = await AsyncStorage.getItem(cacheKey(userId));
    if (!raw) return;
    const { savedAt, state } = JSON.parse(swapScope(raw, SCOPE_TOKEN, scope)) as { savedAt: number; state: DehydratedState };
    // hydrate() never overwrites data that is newer than the saved copy.
    hydrate(queryClient, state);
    useOfflineCache.setState({ savedAt });
  } catch { /* a broken copy is ignored */ }
}

const whenIdle = (run: () => void) => { const idle = (globalThis as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => void }).requestIdleCallback; if (idle) idle(run, { timeout: 2000 }); else setTimeout(run, 0); };
/**
 * Saves the cache while signed in; returns a stop function.
 * Serialising the cache costs time on the JS thread, so it runs at most every 30 seconds, after
 * animations and touches have finished, and once more when the app goes to the background.
 */
export function persistCache(getUser: () => { userId: number; scope: string } | null) {
  let timer: ReturnType<typeof setTimeout> | null = null; let dirty = false; let lastSaved = 0;
  const flush = () => {
    timer = null; if (!dirty) return;
    const user = getUser(); if (!user) return;
    dirty = false; lastSaved = Date.now();
    whenIdle(() => {
      if (getUser()?.scope !== user.scope) return;
      const json = snapshotCache(user.scope); if (!json) return;
      const savedAt = Date.now();
      void AsyncStorage.setItem(cacheKey(user.userId), `{"savedAt":${savedAt},"state":${json}}`).catch(() => {});
    });
  };
  const unsubscribe = queryClient.getQueryCache().subscribe(event => {
    if (event.type !== "updated" || event.action.type !== "success") return;
    dirty = true; if (timer) return;
    timer = setTimeout(flush, Math.max(3000, 30_000 - (Date.now() - lastSaved)));
  });
  const app = AppState.addEventListener("change", state => {
    if (state !== "active" && dirty) { if (timer) clearTimeout(timer); flush(); }
  });
  return () => { unsubscribe(); app.remove(); if (timer) clearTimeout(timer); };
}
