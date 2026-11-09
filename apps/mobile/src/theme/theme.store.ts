import { create } from "zustand";
import * as SecureStore from "expo-secure-store";

export type ThemePreference = "light" | "dark" | "system";
const KEY = "sqb.theme_preference";
export function isThemePreference(value: unknown): value is ThemePreference {
  return value === "light" || value === "dark" || value === "system";
}
export function resolveTheme(preference: ThemePreference, system: string | null | undefined): "light" | "dark" {
  return preference === "system" ? (system === "dark" ? "dark" : "light") : preference;
}
let revision = 0;
let writes: Promise<unknown> = Promise.resolve();
interface ThemeState {
  preference: ThemePreference; hydrated: boolean; persistenceError: string | null;
  hydrate: () => Promise<void>; setPreference: (value: ThemePreference) => Promise<void>;
}
export const useThemeStore = create<ThemeState>((set, get) => ({
  preference: "light", hydrated: false, persistenceError: null,
  hydrate: async () => {
    if (get().hydrated) return;
    const version = revision;
    try {
      const saved = await SecureStore.getItemAsync(KEY);
      if (version === revision && isThemePreference(saved)) set({ preference: saved });
    } catch {
      set({ persistenceError: "Không đọc được giao diện đã lưu. Bạn có thể chọn lại bên dưới." });
    } finally { set({ hydrated: true }); }
  },
  setPreference: async preference => {
    if (!isThemePreference(preference)) return;
    const version = ++revision;
    set({ preference, hydrated: true, persistenceError: null });
    const next = writes.then(() => SecureStore.setItemAsync(KEY, preference));
    writes = next.catch(() => {});
    try { await next; } catch {
      if (version === revision) set({ persistenceError: "Đã đổi giao diện, nhưng chưa lưu được. Vui lòng chọn lại để thử lưu." });
    }
  },
}));
