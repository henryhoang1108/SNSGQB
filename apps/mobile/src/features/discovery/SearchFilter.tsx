import { Pressable, ScrollView, Text, View } from "react-native";
import { SearchField } from "@/components/Chip";
import { Icon } from "@/components/design";
import type { IconName } from "@/components/design";
import { useAppTheme } from "@/theme/useAppTheme";
import { searchLabels, searchType, type SearchType } from "./model";

export const filterIcons: Record<SearchType, IconName> = {
  ALL: "grid", USER: "person", POST: "comment", SUBJECT: "book", QUESTION: "sparkle", SESSION: "exam",
};

/** Search box plus always-visible type chips: one tap to narrow results, no hidden menu. */
export function SearchFilter({ value, onChange, input, onInputChange, onSubmit }: {
  value: SearchType; onChange: (value: SearchType) => void; input: string; onInputChange: (input: string) => void; onSubmit?: () => void;
}) {
  const { colors: c } = useAppTheme();
  return <View style={{ gap: 10 }}>
    <SearchField label="Tìm kiếm toàn hệ thống" placeholder="Tìm người, bài viết, môn học, câu hỏi…" value={input} onChangeText={onInputChange} autoFocus maxLength={200} onSubmit={onSubmit} />
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" accessibilityRole="radiogroup" accessibilityLabel="Loại tìm kiếm" contentContainerStyle={{ gap: 8 }}>
      {searchType.options.map(option => {
        const checked = option === value;
        return <Pressable key={option} accessibilityRole="radio" accessibilityLabel={searchLabels[option]} accessibilityState={{ checked }}
          onPress={() => { if (!checked) onChange(option); }} hitSlop={4}
          style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 6, height: 34, paddingHorizontal: 13, borderRadius: 17,
            backgroundColor: checked ? c.primaryDark : c.surface, borderWidth: checked ? 0 : 1, borderColor: c.divider, opacity: pressed ? 0.75 : 1 })}>
          <Icon name={filterIcons[option]} size={13} color={checked ? c.onPrimaryDark : c.primaryDark} />
          <Text style={{ color: checked ? c.onPrimaryDark : c.textPrimary, fontSize: 13, fontWeight: checked ? "700" : "500" }}>{searchLabels[option]}</Text>
        </Pressable>;
      })}
    </ScrollView>
  </View>;
}
