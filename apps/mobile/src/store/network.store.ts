import NetInfo from "@react-native-community/netinfo";
import { onlineManager } from "@tanstack/react-query";
import { create } from "zustand";

export const useNetworkStore = create<{ online: boolean | null }>(() => ({ online: null }));
export class OfflineError extends Error {
  constructor() { super("Không có kết nối mạng. Vui lòng thử lại khi có mạng."); this.name = "OfflineError"; }
}
export function assertOnline(): void {
  if (useNetworkStore.getState().online === false) throw new OfflineError();
}
export function observeNetwork(): () => void {
  return NetInfo.addEventListener(state => {
    const online = state.isConnected === false || state.isInternetReachable === false ? false
      : state.isConnected === true ? true : null;
    useNetworkStore.setState({ online });
    onlineManager.setOnline(online !== false);
  });
}
