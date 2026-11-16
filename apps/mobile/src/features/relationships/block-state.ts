import { create } from "zustand";
import { getAuthSessionVersion, useAuthStore } from "@/store/auth.store";
// Only server-acknowledged blocks are recorded here; no persistence or fabricated graph changes.
export const useBlockState = create<{ owner: string | null; blocked: Record<number, true>; revision: number }>(() => ({ owner: null, blocked: {}, revision: 0 }));
export function recordBlock(owner: string, id: number, blocked: boolean, serverWrite = false) {
  const current = useBlockState.getState(); const targets = current.owner === owner ? { ...current.blocked } : {};
  // A write ACK invalidates older observations even if this entry was not cached.
  if (!serverWrite && current.owner === owner && !!targets[id] === blocked) return;
  if (blocked) targets[id] = true; else delete targets[id];
  useBlockState.setState({ owner, blocked: targets, revision: current.revision + 1 });
}
/** Only a complete, current server snapshot can clear stale positive block entries. */
export function reconcileBlockList(owner: string, ids: number[], revision: number) {
  const user = useAuthStore.getState().user; const current = useBlockState.getState();
  if (!user || owner !== `live:${getAuthSessionVersion()}:${user.userId}` || current.revision !== revision) return;
  const blocked: Record<number, true> = {}; ids.forEach(id => { if (Number.isSafeInteger(id) && id > 0) blocked[id] = true; });
  const before = current.owner === owner ? Object.keys(current.blocked) : [];
  if (before.length === Object.keys(blocked).length && before.every(id => blocked[Number(id)])) return;
  useBlockState.setState({ owner, blocked, revision: revision + 1 });
}
useAuthStore.subscribe(() => {
  const state = useBlockState.getState(); const user = useAuthStore.getState().user;
  if (state.owner && state.owner !== (user ? `live:${getAuthSessionVersion()}:${user.userId}` : null)) useBlockState.setState({ owner: null, blocked: {}, revision: state.revision + 1 });
});
