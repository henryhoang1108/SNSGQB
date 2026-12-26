import type { ViewStyle } from "react-native";
import type { AppColors } from "./colors";
/** A quiet paper edge, no shadow: flat sections read lighter than stacked floating cards. Elevation is for sheets and floating controls. */
export function softSurface(colors: AppColors, _dark = false): ViewStyle {
  return { borderWidth: 0.5, borderColor: colors.divider };
}
