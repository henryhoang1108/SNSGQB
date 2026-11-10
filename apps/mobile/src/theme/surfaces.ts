import type { ViewStyle } from "react-native";
import type { AppColors } from "./colors";
/** Shared raised-paper surface; keeps the approved palette in Light and Dark. */
export function softSurface(colors: AppColors, dark = false): ViewStyle {
  return { borderWidth: 1, borderColor: dark ? colors.divider : colors.surface,
    shadowColor: colors.shadow, shadowOffset: { width: 0, height: 6 }, shadowOpacity: dark ? 0.16 : 0.07, shadowRadius: 14, elevation: 2 };
}
