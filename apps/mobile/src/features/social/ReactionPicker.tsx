import { Pressable, Text, View } from "react-native";
import { Icon, WowFace, type IconName } from "@/components/design";
import { softSurface } from "@/theme/surfaces";
import type { AppColors } from "@/theme/colors";
import { useAppTheme } from "@/theme/useAppTheme";
import type { ReactionResponse, ReactionType } from "./model";

export const reactionOptions = [
  { value: "LIKE", label: "Thích", icon: "likeFill" },
  { value: "LOVE", label: "Yêu thích", icon: "heartFill" },
  { value: "WOW", label: "Wow", icon: "wow" },
] as const satisfies readonly { value: ReactionType; label: string; icon: IconName }[];

/** Each reaction has its own colour, like the coloured reaction badges of common social apps. */
export function reactionTone(value: ReactionType, c: AppColors) {
  return value === "LOVE" ? c.danger : value === "WOW" ? c.warning : c.info;
}

/** A filled circle in the reaction's colour with a vector glyph, used instead of emoji. */
export function ReactionBadge({ value, size = 18, ring }: { value: ReactionType; size?: number; ring?: string }) {
  const { colors: c, isDark } = useAppTheme();
  if (value === "WOW") return <WowFace size={size} ring={ring} />;
  const option = reactionOptions.find(item => item.value === value)!;
  return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: reactionTone(value, c),
    alignItems: "center", justifyContent: "center", ...(ring ? { borderWidth: Math.max(1.5, size / 12), borderColor: ring } : {}) }}>
    <Icon name={option.icon} size={Math.round(size * 0.55)} color={isDark ? c.background : "#FFFFFF"} />
  </View>;
}

export function ReactionPicker({ selected, pending, onSelect }: {
  selected?: ReactionType | null; pending: boolean; onSelect: (value: ReactionType) => void;
}) {
  const { colors: c, isDark } = useAppTheme();
  return <View accessibilityLabel="Chọn cảm xúc" style={{ ...softSurface(c, isDark), alignSelf: "flex-start", flexDirection: "row", gap: 6, padding: 6, borderRadius: 30, backgroundColor: c.surface, elevation: 8 }}>
    {reactionOptions.map(item => <Pressable key={item.value} accessibilityRole="button"
      accessibilityLabel={item.label + (selected === item.value ? ", đang chọn; chạm để gỡ" : "")}
      accessibilityState={{ selected: selected === item.value, disabled: pending }} disabled={pending}
      onPress={() => onSelect(item.value)} style={({ pressed }) => ({
        width: 48, height: 48, justifyContent: "center", alignItems: "center", borderRadius: 24,
        backgroundColor: selected === item.value ? c.primarySoft : "transparent", transform: [{ scale: pressed ? 1.15 : 1 }],
      })}><ReactionBadge value={item.value} size={40} /></Pressable>)}
  </View>;
}

export function ReactionTotals({ total, counts }: { total?: number | null; counts?: ReactionResponse["reaction_counts"] }) {
  const { colors: c } = useAppTheme();
  if (total == null && !counts) return null;
  // Most-used reactions first, drawn as overlapping badges.
  const used = reactionOptions.filter(({ value }) => (counts?.[value] ?? 0) > 0)
    .sort((a, b) => (counts?.[b.value] ?? 0) - (counts?.[a.value] ?? 0));
  if (!total && !used.length) return null;
  return <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
    <View style={{ flexDirection: "row" }}>
      {(used.length ? used : [reactionOptions[0]]).map(({ value, label }, i) => <View key={value} accessible={used.length > 0}
        accessibilityLabel={used.length ? counts![value] + " lượt " + label : undefined} style={{ marginLeft: i ? -5 : 0, zIndex: used.length - i }}>
        <ReactionBadge value={value} size={20} ring={c.surface} />
      </View>)}
    </View>
    {total != null && <Text accessible accessibilityLabel={total + " cảm xúc"} style={{ color: c.textMuted, fontSize: 13 }}>{total}</Text>}
  </View>;
}
