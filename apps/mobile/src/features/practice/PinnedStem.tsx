import { Pressable, ScrollView, Text, View } from "react-native";
import { Icon } from "@/components/design";
import { useAppTheme } from "@/theme/useAppTheme";

type Card = { top: number; height: number; stemBottom: number };
const BAR = 64;

/**
 * Index of the question whose text has scrolled off the top while its options are still on screen;
 * null while the question text is visible or between cards. Offsets are in scroll-content space.
 */
export function pinnedStemIndex(cards: (Card | undefined)[], scrollY: number) {
  for (const [i, card] of cards.entries()) {
    if (!card) continue;
    if (scrollY > card.top + card.stemBottom - 8 && scrollY < card.top + card.height - BAR - 40) return i;
  }
  return null;
}

/**
 * Keeps a long question in reach while reading long answers: the question text rides along at the
 * top of the screen (two lines), tap to read it in full without losing your place in the options.
 */
export function PinnedStem({ number, content, selected, expanded, onToggle }: { number: number; content: string; selected: string[]; expanded: boolean; onToggle: () => void }) {
  const { colors: c } = useAppTheme();
  return <View style={{ position: "absolute", top: 0, left: 0, right: 0, alignItems: "center", zIndex: 10 }}>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded }} accessibilityLabel={`Đề câu ${number}: ${content}. ${expanded ? "Chạm để thu gọn" : "Chạm để đọc đầy đủ"}`} onPress={onToggle}
      style={{ width: "100%", maxWidth: 640, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 12, gap: 6, backgroundColor: c.surface,
        borderBottomLeftRadius: 20, borderBottomRightRadius: 20, shadowColor: "#000", shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 6 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <View style={{ paddingHorizontal: 8, height: 22, borderRadius: 11, justifyContent: "center", backgroundColor: c.primaryDark }}>
          <Text style={{ color: c.onHero, fontSize: 11, fontWeight: "800" }}>ĐỀ CÂU {number}</Text>
        </View>
        {selected.length > 0 && <Text style={{ color: c.primaryDark, fontSize: 12, fontWeight: "700" }}>Đã chọn {selected.join(", ")}</Text>}
        <View style={{ flex: 1 }} />
        <Text style={{ color: c.textMuted, fontSize: 11, fontWeight: "600" }}>{expanded ? "Thu gọn" : "Xem đủ"}</Text>
        <View style={{ transform: [{ rotate: expanded ? "-90deg" : "90deg" }] }}><Icon name="chevron" size={12} color={c.textMuted} /></View>
      </View>
      {expanded
        ? <ScrollView style={{ maxHeight: 260 }} nestedScrollEnabled showsVerticalScrollIndicator>
          <Text selectable style={{ color: c.textPrimary, fontSize: 16, lineHeight: 25, fontWeight: "600" }}>{content}</Text>
        </ScrollView>
        : <Text numberOfLines={2} style={{ color: c.textPrimary, fontSize: 14, lineHeight: 20, fontWeight: "600" }}>{content}</Text>}
    </Pressable>
  </View>;
}
