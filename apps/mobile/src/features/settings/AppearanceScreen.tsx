import { Pressable, Text, View } from "react-native";
import { AppCard, Feedback, ScreenContainer } from "@/components/ui";
import { Icon } from "@/components/design";
import type { IconName } from "@/components/design";
import { darkColors, lightColors } from "@/theme/colors";
import { useAppTheme } from "@/theme/useAppTheme";
import { useThemeStore } from "@/theme/theme.store";
import type { ThemePreference } from "@/theme/theme.store";
import { softSurface } from "@/theme/surfaces";

const choices: { value: ThemePreference; title: string; description: string; icon: IconName }[] = [
  { value: "light", title: "Sáng", description: "Luôn dùng giao diện sáng", icon: "sun" },
  { value: "dark", title: "Tối", description: "Luôn dùng giao diện tối", icon: "moon" },
  { value: "system", title: "Theo thiết bị", description: "Theo cài đặt giao diện của thiết bị", icon: "system" },
];
function ThemePreview({ mode }: { mode: ThemePreference }) {
  const c = mode === "dark" ? darkColors : lightColors;
  return <View accessible={false} style={{ width: 67, height: 84, backgroundColor: c.background, borderRadius: 13, borderWidth: 1,
    borderColor: c.border, padding: 7, gap: 5, overflow: "hidden" }}>
    <View style={{ width: 19, height: 3, borderRadius: 2, backgroundColor: c.textMuted }} />
    <View style={{ height: 25, backgroundColor: c.hero, borderRadius: 6, padding: 5, gap: 3 }}>
      <View style={{ height: 3, width: 23, borderRadius: 2, backgroundColor: c.onHero }} /><View style={{ height: 3, width: 15, borderRadius: 2, backgroundColor: c.primary }} />
    </View>
    <View style={{ height: 12, borderRadius: 4, backgroundColor: c.surface }} /><View style={{ height: 12, borderRadius: 4, backgroundColor: c.surface }} />
    {mode === "system" && <View style={{ position: "absolute", right: 0, top: 0, bottom: 0, width: 25, backgroundColor: darkColors.surface, opacity: 0.82 }} />}
  </View>;
}
export default function AppearanceScreen() {
  const { colors: c, typography, mode, isDark } = useAppTheme();
  const { preference, setPreference, persistenceError } = useThemeStore();
  return <ScreenContainer>
    <View style={{ gap: 12, paddingTop: 8 }}>
      <Text accessibilityRole="header" style={{ ...typography.title, color: c.textPrimary }}>Giao diện</Text>
    </View>
    <View style={{ gap: 12 }}>
      {choices.map(choice => {
        const selected = choice.value === preference;
        return <Pressable key={choice.value} accessibilityRole="radio" accessibilityState={{ checked: selected }} accessibilityLabel={choice.title}
          onPress={() => void setPreference(choice.value)} style={({ pressed }) => ({ ...softSurface(c, isDark), padding: 18, borderRadius: 28, borderWidth: selected ? 1.5 : 1,
            borderColor: selected ? c.primaryDark : c.divider, backgroundColor: c.surface, opacity: pressed ? 0.8 : 1,
            flexDirection: "row", alignItems: "center", gap: 17 })}>
          <ThemePreview mode={choice.value} />
          <View style={{ flex: 1, gap: 8 }}>
            <Icon name={choice.icon} size={18} color={selected ? c.primaryDark : c.textMuted} />
            <Text style={{ fontSize: 16, letterSpacing: -0.3, fontWeight: "700", color: c.textPrimary }}>{choice.title}</Text>
            <Text style={{ fontSize: 12, lineHeight: 18, color: c.textMuted }}>{choice.description}</Text>
          </View>
          <View style={{ width: 23, height: 23, borderRadius: 12, backgroundColor: selected ? c.primary : c.surface,
            borderWidth: selected ? 0 : 1, borderColor: c.border, alignItems: "center", justifyContent: "center" }}>
            {selected && <Icon name="check" size={13} color={c.textOnPrimary} />}
          </View>
        </Pressable>;
      })}
    </View>
    <Text accessibilityLiveRegion="polite" style={{ fontSize: 11, color: c.textMuted, textAlign: "center" }}>Đang dùng giao diện {mode === "dark" ? "tối" : "sáng"} · Tự động lưu trên thiết bị</Text>
    <Feedback message={persistenceError} tone="error" />
  </ScreenContainer>;
}
