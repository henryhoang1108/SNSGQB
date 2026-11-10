import { create } from "zustand";
import { getAuthSessionVersion, useAuthStore } from "@/store/auth.store";
// Only server-acknowledged blocks are recorded here; no persistence or fabricated graph changes.
export const useBlockState = create<{ owner: string | null; blocked: Record<number, true> }>(() => ({ owner: null, blocked: {} }));
export function recordBlock(owner: string, id: number, blocked: boolean) {
  const current = useBlockState.getState(); const targets = current.owner === owner ? { ...current.blocked } : {};
  if (blocked) targets[id] = true; else delete targets[id];
  useBlockState.setState({ owner, blocked: targets });
}
useAuthStore.subscribe(() => {
  const state = useBlockState.getState(); const user = useAuthStore.getState().user;
  if (state.owner && state.owner !== (user ? `live:${getAuthSessionVersion()}:${user.userId}` : null)) useBlockState.setState({ owner: null, blocked: {} });
});
