import { useColorScheme } from "react-native";
import { darkColors, lightColors } from "./colors";
import { resolveTheme, useThemeStore } from "./theme.store";
import { radius, spacing, typography } from "./tokens";

export function useAppTheme() {
  const preference = useThemeStore(s => s.preference);
  const system = useColorScheme();
  const mode = resolveTheme(preference, system);
  return { mode, isDark: mode === "dark", colors: mode === "dark" ? darkColors : lightColors,
    spacing, radius, typography };
}
