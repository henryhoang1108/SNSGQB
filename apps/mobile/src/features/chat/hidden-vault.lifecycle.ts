import { useEffect } from "react";
import { AppState } from "react-native";
import { useAuthStore } from "@/store/auth.store";
import { useNetworkStore } from "@/store/network.store";
import { invalidateHiddenVaultAuthorization, lockHiddenVault, syncPendingHiddenVaultLocks, useHiddenVault } from "./hidden-vault";

export function handleHiddenVaultAppState(state: string) {
  const owner = useHiddenVault.getState().owner;
  if (state === "background" && owner) void lockHiddenVault(owner).catch(() => {});
  if (state === "active" && useNetworkStore.getState().online !== false) syncPendingHiddenVaultLocks();
}

export function useHiddenVaultLifecycle() {
  const online = useNetworkStore(state => state.online);
  useEffect(() => {
    if (online === true) syncPendingHiddenVaultLocks();
  }, [online]);
  useEffect(() => {
    const unsubscribe = useAuthStore.subscribe(invalidateHiddenVaultAuthorization);
    const app = AppState.addEventListener("change", handleHiddenVaultAppState);
    return () => { unsubscribe(); app.remove(); };
  }, []);
}
