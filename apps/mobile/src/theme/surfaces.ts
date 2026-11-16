import type { ViewStyle } from "react-native";
import type { AppColors } from "./colors";
/** A quiet paper edge; elevation is reserved for sheets and floating controls. */
export function softSurface(colors: AppColors, dark = false): ViewStyle {
  return { borderWidth: 0.5, borderColor: colors.divider,
    shadowColor: colors.shadow, shadowOffset: { width: 0, height: 3 }, shadowOpacity: dark ? 0.1 : 0.035, shadowRadius: 8, elevation: 1 };
}
