import { useContext } from "react";
import { BottomTabBarHeightContext } from "expo-router/tabs";
import { useSafeAreaInsets, type Edge } from "react-native-safe-area-context";
import { useNetworkStore } from "@/store/network.store";

export const TAB_BAR_HEIGHT = 56;

/** The floating bar sits slightly into the home-indicator area so it takes as little room as possible. */
export function tabBarBottomMargin(insets: { bottom: number }) {
  return insets.bottom > 0 ? Math.max(insets.bottom - 14, 6) : 8;
}

/**
 * The tab bar floats over the content of tab screens. Lists there run to the screen edge and
 * reserve `space` at the end so their last item can scroll clear of the bar. Outside the tabs it is 0.
 */
export function useTabBarInset() {
  const inTabs = useContext(BottomTabBarHeightContext) != null;
  const insets = useSafeAreaInsets();
  const offline = useNetworkStore(s => s.online === false);
  const space = inTabs ? TAB_BAR_HEIGHT + tabBarBottomMargin(insets) + 12 : 0;
  /** Safe-area edges for a screen root: drop top inset while the global OfflineBanner already owns it. */
  const edges = (top: boolean): Edge[] => [...(top && !offline ? ["top" as const] : []), ...(inTabs ? [] : ["bottom" as const])];
  return { inTabs, space, edges };
}
