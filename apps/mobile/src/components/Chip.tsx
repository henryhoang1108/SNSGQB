import { Pressable, Text, TextInput, View } from "react-native";
import { Icon, type IconName } from "@/components/design";
import { useAppTheme } from "@/theme/useAppTheme";
import { haptics } from "@/utils/haptics";

/** Pill-shaped filter used in horizontal filter rows. */
export function Chip({ title, label, selected = false, icon, count, onPress, disabled = false }: {
  title: string; label?: string; selected?: boolean; icon?: IconName; count?: number; onPress: () => void; disabled?: boolean;
}) {
  const { colors: c } = useAppTheme();
  const fg = selected ? c.onPrimaryDark : c.textPrimary;
  return <Pressable accessibilityRole="button" accessibilityLabel={count != null ? `${title}, ${count}` : title} accessibilityState={{ selected, disabled }} disabled={disabled} onPress={() => { if (!selected) haptics.select(); onPress(); }} hitSlop={4}
    style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 6, height: 34, paddingHorizontal: 14, borderRadius: 17,
      backgroundColor: selected ? c.primaryDark : c.surface, borderWidth: selected ? 0 : 1, borderColor: c.divider, opacity: disabled ? 0.5 : pressed ? 0.75 : 1 })}>
    {icon && <Icon name={icon} size={13} color={selected ? c.onPrimaryDark : c.primaryDark} />}
    <Text numberOfLines={1} style={{ color: fg, fontSize: 13, fontWeight: selected ? "700" : "500", maxWidth: 180 }}>{label ?? title}</Text>
    {count != null && <View style={{ minWidth: 20, height: 20, paddingHorizontal: 6, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: selected ? "rgba(255,255,255,0.2)" : c.surfaceMuted }}>
      <Text style={{ color: fg, fontSize: 11, fontWeight: "700" }}>{count}</Text>
    </View>}
  </Pressable>;
}

/** Rounded search field with a leading magnifier and a clear button. */
export function SearchField({ label, value, onChangeText, placeholder, maxLength, autoFocus, onSubmit }: {
  label: string; value: string; onChangeText: (value: string) => void; placeholder?: string; maxLength?: number; autoFocus?: boolean; onSubmit?: () => void;
}) {
  const { colors: c, mode } = useAppTheme();
  return <View style={{ flexDirection: "row", alignItems: "center", height: 46, paddingLeft: 14, paddingRight: 6, borderRadius: 23, backgroundColor: c.surface, borderWidth: 1, borderColor: c.divider, gap: 8 }}>
    <Icon name="search" size={18} color={c.textMuted} />
    <TextInput accessibilityLabel={label} value={value} onChangeText={onChangeText} placeholder={placeholder ?? label} placeholderTextColor={c.textMuted} maxLength={maxLength} autoFocus={autoFocus}
      autoCorrect={false} autoCapitalize="none" returnKeyType="search" onSubmitEditing={onSubmit} keyboardAppearance={mode} selectionColor={c.primary} style={{ flex: 1, height: 46, fontSize: 15, color: c.textPrimary }} />
    {!!value && <Pressable accessibilityRole="button" accessibilityLabel="Xóa nội dung tìm kiếm" hitSlop={10} onPress={() => onChangeText("")}
      style={{ width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: c.surfaceMuted }}><Icon name="close" size={13} color={c.textMuted} /></Pressable>}
  </View>;
}
