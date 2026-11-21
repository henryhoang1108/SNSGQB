import { Pressable, Text, View } from "react-native";
import { Icon } from "@/components/design";
import { softSurface } from "@/theme/surfaces";
import { useAppTheme } from "@/theme/useAppTheme";
import type { ReactionResponse, ReactionType } from "./model";

export const reactionOptions = [
  { value: "LIKE", label: "Thích", symbol: "👍" },
  { value: "LOVE", label: "Yêu thích", symbol: "❤️" },
  { value: "WOW", label: "Wow", symbol: "😮" },
] as const;

export function ReactionPicker({ selected, pending, onSelect }: {
  selected?: ReactionType | null; pending: boolean; onSelect: (value: ReactionType) => void;
}) {
  const { colors: c, isDark } = useAppTheme();
  return <View accessibilityLabel="Chọn cảm xúc" style={{ ...softSurface(c, isDark), alignSelf: "flex-start", flexDirection: "row", gap: 4, padding: 6, borderRadius: 28, backgroundColor: c.surface, elevation: 8 }}>
    {reactionOptions.map(item => <Pressable key={item.value} accessibilityRole="button"
      accessibilityLabel={item.label + (selected === item.value ? ", đang chọn; chạm để gỡ" : "")}
      accessibilityState={{ selected: selected === item.value, disabled: pending }} disabled={pending}
      onPress={() => onSelect(item.value)} style={({ pressed }) => ({
        width: 48, height: 48, justifyContent: "center", alignItems: "center", borderRadius: 22,
        backgroundColor: selected === item.value ? c.primarySoft : c.surface, transform: [{ scale: pressed ? 1.12 : 1 }],
      })}><Text accessible={false} style={{ fontSize: 30, lineHeight: 38 }}>{item.symbol}</Text></Pressable>)}
  </View>;
}

export function ReactionTotals({ total, counts }: { total?: number | null; counts?: ReactionResponse["reaction_counts"] }) {
  const { colors: c } = useAppTheme();
  if (total == null && !counts) return null;
  return <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
    {total != null && <View accessible accessibilityLabel={total + " cảm xúc"} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <Icon name="like" color={c.primaryDark} size={14} /><Text style={{ color: c.textMuted, fontSize: 12 }}>{total}</Text>
    </View>}
    {reactionOptions.map(({ value, label, symbol }) => counts?.[value] == null ? null : <Text key={value}
      accessibilityLabel={counts[value] + " lượt " + label} style={{ color: c.textMuted, fontSize: 12 }}>{symbol} {counts[value]}</Text>)}
  </View>;
}
