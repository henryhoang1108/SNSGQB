import { useEffect } from "react";
import { AppState } from "react-native";
import { useChatConnection } from "./connection.store";
export { useChatConnection } from "./connection.store";
import { chatRealtimeAdapter as realtime } from "./realtime.adapter";
import { useAuthStore } from "@/store/auth.store";
import { useNetworkStore } from "@/store/network.store";
import { queryClient } from "@/api/query-client";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { chatKeys, useChatOwner } from "./queries";
export function createChatResync(owner: string, delay = 250) {
  let timer: ReturnType<typeof setTimeout> | undefined; let disposed = false; let running = false; let dirty = false; let paused = false; let lastRun: number | null = null;
  const schedule = () => {
    if (disposed || paused || owner !== questionBankScope()) return;
    if (running) { dirty = true; return; }
    if (!timer) timer = setTimeout(() => { timer = undefined; run(); }, Math.max(delay, lastRun == null ? 0 : 1000 - (Date.now() - lastRun)));
  };
  const run = () => {
    if (disposed || paused || owner !== questionBankScope()) return;
    if (running) { dirty = true; return; }
    if (timer) { clearTimeout(timer); timer = undefined; }
    running = true; lastRun = Date.now();
    const filters = { queryKey: chatKeys.root(owner) };
    // Start after any older fetch has been cancelled so a queue hint is never
    // acknowledged by an in-flight snapshot taken before that hint.
    void queryClient.cancelQueries({ ...filters, type: "active" }).then(() => {
      if (!disposed && !paused && owner === questionBankScope()) return queryClient.invalidateQueries(filters);
    }).catch(() => {}).finally(() => {
      running = false; if (dirty) { dirty = false; schedule(); }
    });
  };
  return { schedule,
    pause: () => { paused = true; dirty = false; if (timer) clearTimeout(timer); timer = undefined; },
    resume: () => { paused = false; },
    now: run, dispose: () => { disposed = true; if (timer) clearTimeout(timer); timer = undefined; } };
}
export function useChatLifecycle() {
  const owner = useChatOwner(); const hasToken = useAuthStore(s => !!s.accessToken); const awaitingToken = useAuthStore(s => !s.accessToken && s.restoring); const online = useNetworkStore(s => s.online);
  useEffect(() => {
    if (!owner || !hasToken || online === false) {
      realtime.disconnect();
      useChatConnection.setState({ owner, state: owner && online !== false && awaitingToken ? "connecting" : "disconnected" });
      return;
    }
    const resync = createChatResync(owner);
    if (AppState.currentState !== "active") resync.pause();
    const events = realtime.onHint(() => resync.schedule());
    const connection = realtime.onState(state => {
      if (owner !== questionBankScope()) return;
      useChatConnection.setState({ owner, state }); if (state === "connected") resync.now();
    });
    const auth = useAuthStore.subscribe(() => { if (owner !== questionBankScope()) { realtime.disconnect(); resync.dispose(); useChatConnection.setState({ owner: null, state: "disconnected" }); } });
    if (AppState.currentState === "active") realtime.connect();
    const app = AppState.addEventListener("change", state => {
      if (state === "active" && owner === questionBankScope()) { resync.resume(); realtime.connect(); }
      else { resync.pause(); realtime.disconnect(); }
    });
    return () => { resync.dispose(); events.unsubscribe(); connection.unsubscribe(); auth(); app.remove(); realtime.disconnect(); };
  }, [owner, hasToken, awaitingToken, online]);
}
