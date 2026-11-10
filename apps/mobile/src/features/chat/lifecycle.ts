import { useEffect } from "react";
import { AppState } from "react-native";
import { useChatConnection } from "./connection.store";
export { useChatConnection } from "./connection.store";
import { chatRealtimeAdapter as realtime } from "./realtime.adapter";
import { DEMO_MODE } from "@/demo";
import { useAuthStore } from "@/store/auth.store";
import { useNetworkStore } from "@/store/network.store";
import { queryClient } from "@/api/query-client";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { chatKeys, useChatOwner } from "./queries";
export function createChatResync(owner: string, delay = 250) {
  let timer: ReturnType<typeof setTimeout> | undefined; let disposed = false; let running = false; let dirty = false;
  const schedule = () => {
    if (disposed || owner !== questionBankScope()) return;
    if (running) { dirty = true; return; }
    if (!timer) timer = setTimeout(() => { timer = undefined; run(); }, delay);
  };
  const run = () => {
    if (disposed || owner !== questionBankScope()) return;
    if (running) { dirty = true; return; }
    running = true;
    void queryClient.invalidateQueries({ queryKey: chatKeys.root(owner) }, { cancelRefetch: false }).catch(() => {}).finally(() => {
      running = false; if (dirty) { dirty = false; schedule(); }
    });
  };
  return { schedule,
    now: run, dispose: () => { disposed = true; if (timer) clearTimeout(timer); timer = undefined; } };
}
export function useChatLifecycle() {
  const owner = useChatOwner(); const online = useNetworkStore(s => s.online);
  useEffect(() => {
    if (!owner || DEMO_MODE || online === false) { realtime.disconnect(); useChatConnection.setState({ owner, state: "disconnected" }); return; }
    const resync = createChatResync(owner);
    const events = realtime.onHint(() => resync.schedule());
    const connection = realtime.onState(state => {
      if (owner !== questionBankScope()) return;
      useChatConnection.setState({ owner, state }); if (state === "connected") resync.now();
    });
    const auth = useAuthStore.subscribe(() => { if (owner !== questionBankScope()) { realtime.disconnect(); resync.dispose(); useChatConnection.setState({ owner: null, state: "disconnected" }); } });
    if (AppState.currentState === "active") realtime.connect();
    const app = AppState.addEventListener("change", state => { if (state === "active" && owner === questionBankScope()) realtime.connect(); else realtime.disconnect(); });
    return () => { resync.dispose(); events.unsubscribe(); connection.unsubscribe(); auth(); app.remove(); realtime.disconnect(); };
  }, [owner, online]);
}
