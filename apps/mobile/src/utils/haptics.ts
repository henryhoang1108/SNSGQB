import * as Haptics from "expo-haptics";
import { AccessibilityInfo, Platform } from "react-native";

// Haptics are a nicety: never let a missing module or a denied call break an action.
let reduced = false;
void AccessibilityInfo.isReduceMotionEnabled?.().then(value => { reduced = value; }).catch(() => {});
AccessibilityInfo.addEventListener?.("reduceMotionChanged", value => { reduced = value; });
const run = (fn: () => Promise<void>) => { if (Platform.OS === "web" || reduced) return; void fn().catch(() => {}); };

export const haptics = {
  /** Light tap for primary buttons. */
  tap: () => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  /** Tick for switching tabs, chips and segmented choices. */
  select: () => run(() => Haptics.selectionAsync()),
  success: () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  warning: () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
  error: () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)),
  /** Firmer bump for reactions and long-press menus. */
  pop: () => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)),
};
