import { AccessibilityInfo, Animated, Easing, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import { useTabBarInset } from "./TabBarInset";

/**
 * Facebook-style tab bar: it slides away while you scroll down through content and comes back as
 * soon as you scroll up, reach the top, or switch tabs. The offset is 0 when shown, 1 when hidden.
 */
let offset: Animated.Value | null = null;
/** Null only where animation is unavailable (some test environments). */
export function tabBarOffset(): Animated.Value | null { return offset ??= (Animated?.Value ? new Animated.Value(0) : null); }
let hidden = false;
let screenReader = false;
let reducedMotion = false;
/** Offset at the last decision; NaN right after a tab opens, so its first scroll only records a starting point. */
let last = Number.NaN;
try {
  void AccessibilityInfo.isScreenReaderEnabled?.().then(value => { screenReader = value; if (value) setTabBarHidden(false); }).catch(() => {});
  AccessibilityInfo.addEventListener?.("screenReaderChanged", value => { screenReader = value; if (value) setTabBarHidden(false); });
  void AccessibilityInfo.isReduceMotionEnabled?.().then(value => { reducedMotion = value; }).catch(() => {});
  AccessibilityInfo.addEventListener?.("reduceMotionChanged", value => { reducedMotion = value; });
} catch { /* accessibility info is optional */ }

export function setTabBarHidden(next: boolean) {
  // A screen reader user navigates by the bar, so it never hides for them.
  const value = next && !screenReader;
  if (value === hidden) return;
  hidden = value;
  const bar = tabBarOffset();
  if (!bar) return;
  bar.stopAnimation();
  if (reducedMotion) { bar.setValue(value ? 1 : 0); return; }
  Animated.timing(bar, { toValue: value ? 1 : 0, duration: 200, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
}
export function showTabBar() { last = Number.NaN; setTabBarHidden(false); }
export const isTabBarHidden = () => hidden;

/** Decides from one scroll step whether the bar should hide; `previous` is the offset at the last decision. */
export function tabBarDirection(y: number, previous: number, viewport: number, content: number): "show" | "hide" | null {
  if (y <= 48) return "show";
  // The bounce past the end of a list scrolls "up" without the user meaning it.
  if (y + viewport >= content - 4) return null;
  const dy = y - previous;
  if (Math.abs(dy) < 8) return null;
  return dy > 0 ? "hide" : "show";
}

function onTabScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
  const { contentOffset, layoutMeasurement, contentSize } = event.nativeEvent;
  const y = contentOffset.y;
  if (Number.isNaN(last)) { last = y; if (y <= 48) setTabBarHidden(false); return; }
  const step = tabBarDirection(y, last, layoutMeasurement?.height ?? 0, contentSize?.height ?? Number.MAX_SAFE_INTEGER);
  if (step == null) return;
  last = y;
  setTabBarHidden(step === "hide");
}
const ignore = () => {};

/** Scroll listener for lists on a tab screen; elsewhere it does nothing. */
export function useTabBarAutoHide(): (event: NativeSyntheticEvent<NativeScrollEvent>) => void {
  return useTabBarInset().inTabs === true ? onTabScroll : ignore;
}
