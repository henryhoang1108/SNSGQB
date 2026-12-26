import type { ReactNode } from "react";
import { Pressable, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { Icon, type IconName } from "@/components/design";
import { useAppTheme } from "@/theme/useAppTheme";
import { softSurface } from "@/theme/surfaces";
import { haptics } from "@/utils/haptics";

/** A card that opens something when tapped anywhere on it, with a trailing chevron instead of a separate button. */
export function PressableCard({ children, onPress, accessibilityLabel, disabled = false, style }: {
  children: ReactNode; onPress: () => void; accessibilityLabel: string; disabled?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const { colors: c, isDark } = useAppTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} accessibilityState={{ disabled }} disabled={disabled}
    onPress={() => { haptics.tap(); onPress(); }}
    style={({ pressed }) => [{ ...softSurface(c, isDark), backgroundColor: c.surface, borderRadius: 20, padding: 16, flexDirection: "row", alignItems: "center", gap: 12,
      opacity: disabled ? 0.6 : 1, transform: [{ scale: pressed ? 0.985 : 1 }] }, pressed && { backgroundColor: c.surfaceMuted }, style]}>
    <View style={{ flex: 1, gap: 12 }}>{children}</View>
    {!disabled && <View style={{ width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", backgroundColor: c.primarySoft }}>
      <Icon name="chevron" size={14} color={c.primaryDark} />
    </View>}
  </Pressable>;
}

/** Dark summary banner at the top of a management list: title, short description, a few numbers and the main action. */
export function ListHero({ eyebrow, title, description, stats, action }: {
  eyebrow?: string; title: string; description?: string;
  stats?: { label: string; value: string }[];
  action?: { title: string; icon: IconName; onPress: () => void };
}) {
  const { colors: c } = useAppTheme();
  return <View style={{ borderRadius: 24, padding: 18, gap: 14, backgroundColor: c.hero, overflow: "hidden" }}>
    <View pointerEvents="none" style={{ position: "absolute", right: -60, top: -70, width: 190, height: 190, borderRadius: 95, backgroundColor: c.heroShape, opacity: 0.6 }} />
    <View pointerEvents="none" style={{ position: "absolute", right: 40, bottom: -50, width: 110, height: 110, borderRadius: 55, backgroundColor: c.heroShape, opacity: 0.35 }} />
    <View style={{ gap: 4 }}>
      {!!eyebrow && <Text style={{ color: c.heroMuted, fontSize: 11.5, fontWeight: "700", letterSpacing: 1, textTransform: "uppercase" }}>{eyebrow}</Text>}
      <Text accessibilityRole="header" style={{ color: c.onHero, fontSize: 24, lineHeight: 30, fontWeight: "800", letterSpacing: -0.4 }}>{title}</Text>
      {!!description && <Text style={{ color: c.heroMuted, fontSize: 13.5, lineHeight: 19 }}>{description}</Text>}
    </View>
    {!!stats?.length && <View style={{ flexDirection: "row", gap: 8 }}>
      {stats.map(s => <View key={s.label} style={{ flex: 1, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, backgroundColor: "rgba(255,255,255,0.1)", gap: 1 }}>
        <Text numberOfLines={1} style={{ color: c.onHero, fontSize: 18, fontWeight: "800" }}>{s.value}</Text>
        <Text numberOfLines={1} style={{ color: c.heroMuted, fontSize: 11.5 }}>{s.label}</Text>
      </View>)}
    </View>}
    {action && <Pressable accessibilityRole="button" accessibilityLabel={action.title} onPress={() => { haptics.tap(); action.onPress(); }}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, height: 46, borderRadius: 23,
        backgroundColor: c.onHero, opacity: pressed ? 0.85 : 1 })}>
      <Icon name={action.icon} size={16} color={c.hero} />
      <Text style={{ color: c.hero, fontSize: 15, fontWeight: "700" }}>{action.title}</Text>
    </Pressable>}
  </View>;
}
