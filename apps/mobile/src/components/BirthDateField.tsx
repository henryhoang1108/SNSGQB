import { useState } from "react";
import { Modal, Platform, Pressable, Text, View } from "react-native";
import DateTimePicker, { DateTimePickerAndroid, type DateTimePickerEvent } from "@react-native-community/datetimepicker";
import { useAppTheme } from "@/theme/useAppTheme";
import { AppButton } from "./ui";
import { Icon } from "./design";
import { formatBirthDate, parseBirthDate } from "@/utils/birth-date";
export { formatBirthDate, parseBirthDate };

const MIN = new Date(1900, 0, 1);
/** Opens at 18 years ago when empty: closest to most users, so fewer spins. */
const startDate = () => { const d = new Date(); d.setFullYear(d.getFullYear() - 18); return d; };

/** Birth date chosen with the platform's scrolling date wheel instead of typing, so impossible dates cannot be entered. */
export function BirthDateField({ value, onChange, error, disabled = false }: { value: string; onChange: (value: string) => void; error?: string; disabled?: boolean }) {
  const { colors: c, typography } = useAppTheme();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Date>(() => parseBirthDate(value) ?? startDate());
  const current = parseBirthDate(value);
  const show = () => {
    if (disabled) return;
    const initial = current ?? startDate();
    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({ value: initial, mode: "date", display: "spinner", maximumDate: new Date(), minimumDate: MIN, positiveButton: { label: "Chọn" }, negativeButton: { label: "Hủy" },
        onChange: (event: DateTimePickerEvent, date?: Date) => { if (event.type === "set" && date) onChange(formatBirthDate(date)); } });
      return;
    }
    setDraft(initial); setOpen(true);
  };
  return <View style={{ gap: 6 }}>
    <Text style={{ ...typography.caption, color: c.textPrimary, fontWeight: "600" }}>Ngày sinh</Text>
    <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
      <Pressable accessibilityRole="button" accessibilityLabel={current ? `Ngày sinh ${value}. Chạm để đổi` : "Chọn ngày sinh"} accessibilityState={{ disabled }} disabled={disabled} onPress={show}
        style={({ pressed }) => ({ flex: 1, minHeight: 48, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1,
          borderColor: error ? c.danger : c.border, backgroundColor: pressed ? c.surfaceMuted : c.surface, opacity: disabled ? 0.5 : 1 })}>
        <Icon name="calendar" size={17} color={c.textMuted} />
        <Text style={{ flex: 1, fontSize: 15, color: current ? c.textPrimary : c.textMuted }}>{current ? value : value ? `${value} (chưa hợp lệ)` : "Chọn ngày sinh"}</Text>
        <Icon name="chevronDown" size={14} color={c.textMuted} />
      </Pressable>
      {!!value && !disabled && <AppButton compact iconOnly icon="close" title="Xóa ngày sinh" variant="ghost" onPress={() => onChange("")} />}
    </View>
    {!!error && <Text style={{ color: c.danger, fontSize: 13 }}>{error}</Text>}
    {open && <Modal transparent animationType="slide" onRequestClose={() => setOpen(false)}>
      <Pressable accessibilityLabel="Đóng bộ chọn ngày" style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.35)" }} onPress={() => setOpen(false)} />
      <View style={{ backgroundColor: c.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingBottom: 28, paddingTop: 8 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 12 }}>
          <AppButton compact title="Hủy" variant="ghost" onPress={() => setOpen(false)} />
          <Text style={{ color: c.textPrimary, fontSize: 16, fontWeight: "700" }}>Ngày sinh</Text>
          <AppButton compact title="Xong" variant="ghost" onPress={() => { onChange(formatBirthDate(draft)); setOpen(false); }} />
        </View>
        <DateTimePicker value={draft} mode="date" display="spinner" locale="vi-VN" maximumDate={new Date()} minimumDate={MIN} themeVariant={undefined}
          onChange={(_event: DateTimePickerEvent, date?: Date) => { if (date) setDraft(date); }} style={{ alignSelf: "stretch" }} />
      </View>
    </Modal>}
  </View>;
}
