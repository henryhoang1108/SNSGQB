import { useEffect, useRef } from "react";
import { Alert, AppState } from "react-native";
import { router } from "expo-router";
import { Accelerometer } from "expo-sensors";
import { usePrefsStore } from "@/store/prefs.store";
import { redoUndone, undoPending, useUndoStore } from "@/store/undo.store";
import { haptics } from "@/utils/haptics";

/** Readings are in g; a firm shake goes well past 2 g, walking or putting the phone down stays under it. */
export const SHAKE_G = 2.2;
const SPIKES = 2, WINDOW_MS = 700, COOLDOWN_MS = 2000;

/** Pure detector so it can be tested: feed readings, get true once per shake. */
export function createShakeDetector(now = () => Date.now()) {
  let spikes: number[] = []; let last = -Infinity;
  return (x: number, y: number, z: number) => {
    const t = now();
    if (t - last < COOLDOWN_MS) return false;
    if (Math.sqrt(x * x + y * y + z * z) < SHAKE_G) return false;
    spikes = [...spikes.filter(s => t - s < WINDOW_MS), t];
    if (spikes.length < SPIKES) return false;
    spikes = []; last = t;
    return true;
  };
}

/** Shake to undo the last delete (like iOS Mail), or to open Trợ giúp when there is nothing to undo. */
export function useShakeGesture(signedIn: boolean) {
  const enabled = usePrefsStore(s => s.shakeEnabled && s.hydrated);
  const asking = useRef(false);
  useEffect(() => {
    if (!enabled || !signedIn) return;
    let sub: { remove: () => void } | null = null;
    const detect = createShakeDetector();
    const onShake = () => {
      if (asking.current) return;
      asking.current = true; haptics.pop();
      const done = () => { asking.current = false; };
      const pending = useUndoStore.getState().pending;
      if (pending) {
        Alert.alert("Hoàn tác?", `${pending.label}. Bạn muốn hoàn tác không?`, [
          { text: "Không", style: "cancel", onPress: done },
          { text: "Hoàn tác", onPress: () => { done(); undoPending(); } },
        ], { onDismiss: done });
      } else if (useUndoStore.getState().undone) {
        Alert.alert("Làm lại?", "Bạn vừa hoàn tác. Bạn muốn làm lại thao tác đó không?", [
          { text: "Không", style: "cancel", onPress: done },
          { text: "Làm lại", onPress: () => { done(); redoUndone(); } },
        ], { onDismiss: done });
      } else {
        Alert.alert("Cần trợ giúp?", "Bạn vừa lắc máy. Mở màn Trợ giúp để xem hướng dẫn sử dụng?", [
          { text: "Đóng", style: "cancel", onPress: done },
          { text: "Mở Trợ giúp", onPress: () => { done(); router.push("/help"); } },
        ], { onDismiss: done });
      }
    };
    const start = () => {
      if (sub) return;
      Accelerometer.setUpdateInterval(100);
      sub = Accelerometer.addListener(({ x, y, z }) => { if (detect(x, y, z)) onShake(); });
    };
    const stop = () => { sub?.remove(); sub = null; };
    // Listen only while the app is on screen, to save battery.
    void Accelerometer.isAvailableAsync().then(ok => { if (ok && AppState.currentState === "active") start(); }).catch(() => {});
    const app = AppState.addEventListener("change", state => { if (state === "active") start(); else stop(); });
    return () => { app.remove(); stop(); };
  }, [enabled, signedIn]);
}
