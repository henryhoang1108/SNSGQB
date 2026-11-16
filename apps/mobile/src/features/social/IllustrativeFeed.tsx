import { Text, View } from "react-native";
import { useState } from "react";
import { AppButton } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { PostBody } from "./components";
import { filterIllustrations, illustrationFilters, type IllustrationFilter } from "./illustrations";
export function IllustrativeFeed() {
  const { colors: c } = useAppTheme();
  const [filter, setFilter] = useState<IllustrationFilter>("ALL");
  return <View style={{ gap: 14 }}><View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}><Text accessibilityRole="header" style={{ color: c.textPrimary, fontSize: 20, fontWeight: "700" }}>Bảng tin</Text><View style={{ backgroundColor: c.primarySoft, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 14 }}><Text style={{ color: c.primaryDark, fontSize: 11, fontWeight: "600" }}>Minh họa</Text></View></View>
    <Text style={{ color: c.textMuted, fontSize: 12, lineHeight: 18 }}>Bài hư cấu để xem thử. Không gửi hoặc lưu tương tác.</Text>
    <View accessibilityLabel="Lọc bài minh họa trên thiết bị" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{illustrationFilters.map(item => <AppButton key={item.value} compact selected={filter === item.value} title={item.label} variant={filter === item.value ? "primary" : "secondary"} onPress={() => setFilter(item.value)} />)}</View>
    {filterIllustrations(filter).map((post, index) => <PostBody key={`${filter}:illustration-${index}`} post={post} preview />)}
  </View>;
}
