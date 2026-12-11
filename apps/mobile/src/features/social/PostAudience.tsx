import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Icon } from "@/components/design";
import { AnimatedPopover } from "@/components/AnimatedPopover";
import { useAppTheme } from "@/theme/useAppTheme";
import type { PostWrite } from "./model";

export const postAudiences = [
  { value: "PUBLIC", label: "Công khai", icon: "globe" },
  { value: "FRIENDS", label: "Bạn bè", icon: "people" },
  { value: "ONLY_ME", label: "Chỉ mình tôi", icon: "lock" },
] as const;

export function PostAudience({ value, disabled = false, compact = false, onChange }: {
  value: PostWrite["visibility"]; disabled?: boolean; compact?: boolean; onChange: (value: PostWrite["visibility"]) => void;
}) {
  const { colors: c } = useAppTheme(); const [open, setOpen] = useState(false);
  const selected = postAudiences.find(option => option.value === value)!;
  useEffect(() => { if (disabled) setOpen(false); }, [disabled]);
  return <View style={{ gap: 8 }}>
    <Pressable accessibilityRole="button" accessibilityLabel={`Quyền xem: ${selected.label}`} accessibilityState={{ expanded: open && !disabled, disabled }} disabled={disabled}
      onPress={() => { if (!disabled) setOpen(current => !current); }}
      hitSlop={compact ? 8 : undefined}
      style={({ pressed }) => ({ alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: compact ? 5 : 8, minHeight: compact ? 28 : 44,
        paddingHorizontal: compact ? 9 : 12, borderRadius: compact ? 14 : 9, backgroundColor: pressed || open ? c.primarySoft : c.surfaceMuted, opacity: disabled ? 0.5 : 1 })}>
      <Icon name={selected.icon} size={compact ? 13 : 17} color={c.primaryDark} /><Text style={{ color: c.textPrimary, fontSize: compact ? 12 : 13, fontWeight: "600" }}>{selected.label}</Text>
      <View style={{ transform: [{ rotate: open ? "-90deg" : "90deg" }] }}><Icon name="chevron" size={12} color={c.textMuted} /></View>
    </Pressable>
    {open && !disabled && <AnimatedPopover style={{ padding: 6, borderWidth: 0.5, borderColor: c.border, borderRadius: 12, backgroundColor: c.surface }}>
      <View accessibilityRole="radiogroup" accessibilityLabel="Ai có thể xem bài viết">
        {postAudiences.map(option => <Pressable key={option.value} accessibilityRole="radio" accessibilityLabel={option.label} accessibilityState={{ checked: value === option.value }}
          onPress={() => { if (disabled) return; if (option.value !== value) onChange(option.value); setOpen(false); }}
          style={({ pressed }) => ({ minHeight: 48, padding: 12, flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 8, backgroundColor: option.value === value ? c.primarySoft : pressed ? c.surfaceMuted : "transparent" })}>
          <Icon name={option.icon} size={20} color={c.primaryDark} /><Text style={{ flex: 1, fontSize: 14, color: c.textPrimary }}>{option.label}</Text>
          {option.value === value && <Icon name="check" size={17} color={c.primaryDark} />}
        </Pressable>)}
      </View>
    </AnimatedPopover>}
  </View>;
}
