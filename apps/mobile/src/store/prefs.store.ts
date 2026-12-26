import { create } from "zustand";
import * as SecureStore from "expo-secure-store";

/** Small device-only preferences: shake gesture and whether the quick tour was already shown. */
const SHAKE_KEY = "sqb.shake_enabled";
const TOUR_KEY = "sqb.quick_tour_v1";

interface PrefsState {
  shakeEnabled: boolean; tourSeen: boolean; tourOpen: boolean; hydrated: boolean;
  hydrate: () => Promise<void>;
  setShakeEnabled: (value: boolean) => Promise<void>;
  /** Close the quick tour and remember it on this device. */
  finishTour: () => Promise<void>;
  /** Show the quick tour again from Settings. */
  openTour: () => void;
}
const save = (key: string, value: string) => SecureStore.setItemAsync(key, value).catch(() => {});

export const usePrefsStore = create<PrefsState>((set, get) => ({
  shakeEnabled: true, tourSeen: true, tourOpen: false, hydrated: false,
  hydrate: async () => {
    if (get().hydrated) return;
    try {
      const [shake, tour] = await Promise.all([SecureStore.getItemAsync(SHAKE_KEY), SecureStore.getItemAsync(TOUR_KEY)]);
      set({ shakeEnabled: shake !== "0", tourSeen: tour === "1" });
    } catch { set({ tourSeen: true }); } finally { set({ hydrated: true }); }
  },
  setShakeEnabled: async value => { set({ shakeEnabled: value }); await save(SHAKE_KEY, value ? "1" : "0"); },
  finishTour: async () => { set({ tourSeen: true, tourOpen: false }); await save(TOUR_KEY, "1"); },
  openTour: () => set({ tourOpen: true }),
}));
