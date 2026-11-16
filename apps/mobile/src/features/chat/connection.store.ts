import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { create } from "zustand";
import type { SocketState } from "@/realtime/stomp";
export const useChatConnection = create<{ owner: string | null; state: SocketState }>(() => ({ owner: null, state: "disconnected" }));
export function useChatForeground() {
  const [active, setActive] = useState(AppState.currentState === "active");
  useEffect(() => { const app = AppState.addEventListener("change", value => setActive(value === "active")); return () => app.remove(); }, []);
  return active;
}
export function chatPollInterval(active: boolean, foreground: boolean, online: boolean | null, connected: boolean) {
  return active && foreground && online !== false && !connected ? 15_000 : false;
}
