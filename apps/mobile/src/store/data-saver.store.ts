import { create } from "zustand";
import * as SecureStore from "expo-secure-store";
import { useNetworkStore } from "./network.store";

/** Device-only preference: changes what the app downloads, never what it sends to the server. */
export type DataSaverMode = "off" | "cellular" | "always";
const KEY = "sqb.data_saver";
export function isDataSaverMode(value: unknown): value is DataSaverMode {
  return value === "off" || value === "cellular" || value === "always";
}
export function dataSaverActive(mode: DataSaverMode, cellular: boolean | null | undefined) {
  return mode === "always" || (mode === "cellular" && cellular === true);
}
let revision = 0;
interface DataSaverState {
  mode: DataSaverMode; hydrated: boolean; error: string | null;
  hydrate: () => Promise<void>; setMode: (mode: DataSaverMode) => Promise<void>;
}
export const useDataSaverStore = create<DataSaverState>((set, get) => ({
  mode: "off", hydrated: false, error: null,
  hydrate: async () => {
    if (get().hydrated) return;
    const version = revision;
    try {
      const saved = await SecureStore.getItemAsync(KEY);
      if (version === revision && isDataSaverMode(saved)) set({ mode: saved });
    } catch { /* keep the default: load everything */ } finally { set({ hydrated: true }); }
  },
  setMode: async mode => {
    if (!isDataSaverMode(mode)) return;
    const version = ++revision;
    set({ mode, hydrated: true, error: null });
    try { await SecureStore.setItemAsync(KEY, mode); } catch {
      if (version === revision) set({ error: "Đã đổi chế độ, nhưng chưa lưu được trên máy. Vui lòng chọn lại." });
    }
  },
}));
/** True when images and video previews should wait for a tap. */
export function useDataSaver() {
  const mode = useDataSaverStore(state => state.mode);
  const cellular = useNetworkStore(state => state.cellular);
  return dataSaverActive(mode, cellular);
}
