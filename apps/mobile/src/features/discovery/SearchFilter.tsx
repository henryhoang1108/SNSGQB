import { useState } from "react";
import { Keyboard, Pressable, Text, View } from "react-native";
import { AnimatedPopover, AnimatedSymbol } from "@/components/AnimatedPopover";
import { AppTextInput } from "@/components/ui";
import { Icon } from "@/components/design";
import type { IconName } from "@/components/design";
import { useAppTheme } from "@/theme/useAppTheme";
import { searchLabels, searchType, type SearchType } from "./model";

const filterIcons: Record<SearchType, IconName> = {
  ALL: "filter", USER: "person", POST: "comment", SUBJECT: "book", QUESTION: "sparkle", SESSION: "exam",
};

export function SearchFilter({ value, onChange, input, onInputChange }: {
  value: SearchType; onChange: (value: SearchType) => void; input: string; onInputChange: (input: string) => void;
}) {
  const { colors: c } = useAppTheme();
  const [open, setOpen] = useState(false);
  return <View style={{ gap: 8 }}>
    <AppTextInput label="Tìm kiếm toàn hệ thống" placeholder="Nhập từ khóa…" value={input} onChangeText={onInputChange}
      autoCorrect={false} returnKeyType="search" onFocus={() => setOpen(false)}
      trailing={<Pressable accessibilityRole="button" accessibilityLabel={`Bộ lọc: ${searchLabels[value]}`} accessibilityState={{ expanded: open }}
        onPress={() => { Keyboard.dismiss(); setOpen(current => !current); }}
        style={({ pressed }) => ({ width: 48, minHeight: 48, marginRight: 4, alignItems: "center", justifyContent: "center",
          borderRadius: 8, backgroundColor: pressed || open ? c.primarySoft : "transparent" })}>
        <AnimatedSymbol key={value}><Icon name={filterIcons[value]} color={c.primaryDark} size={21} /></AnimatedSymbol>
      </Pressable>} />
    {open && <AnimatedPopover style={{ backgroundColor: c.surface, borderWidth: 0.5, borderColor: c.border, borderRadius: 12, padding: 6 }}>
      <View accessibilityRole="radiogroup" accessibilityLabel="Loại tìm kiếm">
        {searchType.options.map(option => <Pressable key={option} accessibilityRole="radio" accessibilityLabel={searchLabels[option]} accessibilityState={{ checked: option === value }}
          onPress={() => { if (option !== value) onChange(option); setOpen(false); }}
          style={({ pressed }) => ({ minHeight: 48, paddingHorizontal: 12, paddingVertical: 12, flexDirection: "row", alignItems: "center", gap: 12,
            borderRadius: 8, backgroundColor: option === value ? c.primarySoft : pressed ? c.surfaceMuted : "transparent" })}>
          <Icon name={filterIcons[option]} color={option === value ? c.primaryDark : c.textMuted} size={20} />
          <Text style={{ flex: 1, color: c.textPrimary, fontSize: 14, fontWeight: option === value ? "600" : "400" }}>{searchLabels[option]}</Text>
          {option === value && <Icon name="check" size={17} color={c.primaryDark} />}
        </Pressable>)}
      </View>
    </AnimatedPopover>}
  </View>;
}
