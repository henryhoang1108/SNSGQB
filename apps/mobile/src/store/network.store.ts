import NetInfo from "@react-native-community/netinfo";
import { onlineManager } from "@tanstack/react-query";
import { create } from "zustand";

export const useNetworkStore = create<{ online: boolean | null; cellular?: boolean | null }>(() => ({ online: null, cellular: null }));
export class OfflineError extends Error {
  constructor() { super("Không có kết nối mạng. Kiểm tra Wi-Fi hoặc 4G rồi thử lại."); this.name = "OfflineError"; }
}
export function assertOnline(): void {
  if (useNetworkStore.getState().online === false) throw new OfflineError();
}
export function observeNetwork(): () => void {
  return NetInfo.addEventListener(state => {
    const online = state.isConnected === false || state.isInternetReachable === false ? false
      : state.isConnected === true ? true : null;
    useNetworkStore.setState({ online, cellular: state.type === "cellular" ? true : state.type === "unknown" ? null : false });
    onlineManager.setOnline(online !== false);
  });
}
